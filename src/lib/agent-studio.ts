// Agent Studio: works made with AI agents (cymavis-mcp and others), submitted by visitors and
// published in the Showcase after manual review. Submissions go straight to Firestore through its
// REST API (no SDK); firestore.rules repeats every limit below, so keep the two in step.

export const SUBMISSION_COLLECTION = 'agentStudioSubmissions';
const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/cymavis/databases/(default)/documents';

export const AGENTS = ['claude-code', 'codex', 'cursor', 'vscode', 'claude-desktop', 'other'] as const;
export const AGENT_NAMES: Record<Agent, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex CLI',
  cursor: 'Cursor',
  vscode: 'VS Code',
  'claude-desktop': 'Claude Desktop',
  other: 'Other',
};
export const LICENSES = ['cc-by', 'cc0'] as const;
export type Agent = (typeof AGENTS)[number];
export type License = (typeof LICENSES)[number];

export const LIMITS = { title: 60, penName: 40, creatorUrl: 200, note: 280, workUrl: 2000, recipe: 20000 } as const;

// Tool pages a submitted link may open (English path; /ko/ twins are accepted too).
export const WORK_PATHS = [
  'chladni', 'water', 'patterns', 'frequency', 'ratio-visualizer', 'sand-table', 'interlock', 'lightstick',
  'drone-show', 'gravitational-waves', 'riemann-zeta', 'snowflake', 'fractal', 'spin-illusion', 'data-score',
  'erdos-discrepancy', 'yang-mills', 'sound-orbit', 'chakra-meditation', 'singing-bowl', 'meditate', 'cochlea',
  'free-pendulum', 'sync-lab', 'embed', 'works', 'story-lab',
] as const;

export interface SubmissionInput {
  title: string;
  penName: string;
  creatorUrl: string;
  agent: Agent;
  note: string;
  workUrl: string;
  recipe: string;
  license: License;
  locale: 'en' | 'ko';
}

export type SubmissionError =
  | 'title'
  | 'penName'
  | 'creatorUrl'
  | 'note'
  | 'workUrl'
  | 'recipe'
  | 'agent'
  | 'license';

const CONTROL = /[\u0000-\u001f\u007f]/;

/** The tool id a CymaVis work link opens, or null when it is not a link we accept. */
export function workTool(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || (u.hostname !== 'cymavis.com' && u.hostname !== 'www.cymavis.com')) return null;
  if (u.username || u.password || u.port) return null;
  const parts = u.pathname.replace(/^\/ko(?=\/)/, '').split('/').filter(Boolean);
  const tool = parts[0];
  return tool && (WORK_PATHS as readonly string[]).includes(tool) ? tool : null;
}

function cleanText(value: string, max: number, required: boolean): boolean {
  const v = value.trim();
  if (required && !v) return false;
  return v.length <= max && !CONTROL.test(v.replace(/\n/g, ''));
}

export function validateSubmission(s: SubmissionInput): SubmissionError[] {
  const errors: SubmissionError[] = [];
  if (!cleanText(s.title, LIMITS.title, true) || s.title.includes('\n')) errors.push('title');
  if (!cleanText(s.penName, LIMITS.penName, true) || s.penName.includes('\n')) errors.push('penName');
  const link = s.creatorUrl.trim();
  if (link && (link.length > LIMITS.creatorUrl || !/^https:\/\/[^\s/$.?#][^\s]*$/i.test(link))) errors.push('creatorUrl');
  if (!cleanText(s.note, LIMITS.note, false)) errors.push('note');
  if (s.workUrl.trim().length > LIMITS.workUrl || !workTool(s.workUrl)) errors.push('workUrl');
  const recipe = s.recipe.trim();
  if (recipe) {
    let ok = recipe.length <= LIMITS.recipe;
    if (ok) {
      try {
        const parsed: unknown = JSON.parse(recipe);
        ok = typeof parsed === 'object' && parsed !== null;
      } catch {
        ok = false;
      }
    }
    if (!ok) errors.push('recipe');
  }
  if (!(AGENTS as readonly string[]).includes(s.agent)) errors.push('agent');
  if (!(LICENSES as readonly string[]).includes(s.license)) errors.push('license');
  return errors;
}

const str = (stringValue: string) => ({ stringValue });

/** Creates one pending submission. Resolves with its id; throws on network or rule rejection. */
export async function submitWork(s: SubmissionInput, base = FIRESTORE): Promise<string> {
  const id = crypto.randomUUID();
  const fields = {
    title: str(s.title.trim()),
    penName: str(s.penName.trim()),
    creatorUrl: str(s.creatorUrl.trim()),
    agent: str(s.agent),
    note: str(s.note.trim()),
    workUrl: str(s.workUrl.trim()),
    tool: str(workTool(s.workUrl) ?? ''),
    recipe: str(s.recipe.trim()),
    license: str(s.license),
    locale: str(s.locale),
    consent: { booleanValue: true },
    status: str('pending'),
  };
  const database = base.replace(/\/documents$/, '');
  const name = `${database.replace(/^https?:\/\/[^/]+\/v1\//, '')}/documents/${SUBMISSION_COLLECTION}/${id}`;
  const res = await fetch(`${database}/documents:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [
        {
          update: { name, fields },
          currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`submit ${res.status} ${(await res.text()).slice(0, 300)}`);
  return id;
}

/** A reviewed, published Agent Studio work. Added by hand in src/content/agent-studio-works.ts. */
export interface AgentStudioWork {
  id: string;
  title: string;
  penName: string;
  creatorUrl?: string;
  agent: Agent;
  note: { en: string; ko: string };
  workUrl: string;
  tool: string;
  license: License;
  image: string;
  width: number;
  height: number;
  published: string;
}
