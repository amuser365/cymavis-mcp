// Agent Studio: works made with AI agents (cymavis-mcp and others). A submission that passes the
// checks below is published at once (post-moderation): the Showcase reads published documents from
// the browser, visitors can report a work (status -> reported, hidden), and the operator hides or
// deletes it in the Firebase console. Everything goes through Firestore's REST API (no SDK);
// firestore.rules repeats every limit below, so keep the two in step. The MCP server's
// cymavis_submit reuses validateSubmission and submitWork from this file.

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
export const SOURCES = ['web', 'mcp'] as const;
export type Source = (typeof SOURCES)[number];
export type Agent = (typeof AGENTS)[number];
export type License = (typeof LICENSES)[number];

export const LIMITS = { title: 60, penName: 40, creatorUrl: 200, note: 280, workUrl: 2000, recipe: 20000 } as const;

// Tool pages a submitted link may open (English path; /ko/ twins are accepted too).
export const WORK_PATHS = [
  'chladni', 'water', 'patterns', 'frequency', 'ratio-visualizer', 'sand-table', 'interlock', 'lightstick',
  'drone-show', 'gravitational-waves', 'riemann-zeta', 'snowflake', 'fractal', 'spin-illusion', 'data-score',
  'erdos-discrepancy', 'yang-mills', 'sound-orbit', 'chakra-meditation', 'singing-bowl', 'meditate', 'cochlea',
  'free-pendulum', 'sync-lab', 'embed', 'works', 'story-lab', 'rock-balancing', 'fluid-lab',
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
// Links belong in creatorUrl only; title, pen name and note must not carry one (spam). Same
// pattern as firestore.rules.
const LINK = /https?:|www\./i;
export const hasLink = (v: string) => LINK.test(v);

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
  if (!cleanText(s.title, LIMITS.title, true) || s.title.includes('\n') || hasLink(s.title)) errors.push('title');
  if (!cleanText(s.penName, LIMITS.penName, true) || s.penName.includes('\n') || hasLink(s.penName))
    errors.push('penName');
  const link = s.creatorUrl.trim();
  if (link && (link.length > LIMITS.creatorUrl || !/^https:\/\/[^\s/$.?#][^\s]*$/i.test(link))) errors.push('creatorUrl');
  if (!cleanText(s.note, LIMITS.note, false) || hasLink(s.note)) errors.push('note');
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

/** Creates one published submission. Resolves with its id; throws on network or rule rejection. */
export async function submitWork(s: SubmissionInput, source: Source = 'web', base = FIRESTORE): Promise<string> {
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
    source: str(source),
    status: str('published'),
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

// ---------- reading and reporting published works ----------

/** A submission as the Showcase shows it (public fields only). */
export interface PublishedWork {
  id: string;
  title: string;
  penName: string;
  creatorUrl: string;
  agent: Agent;
  note: string;
  workUrl: string;
  tool: string;
  license: License;
  createdAt: string;
}

type FsValue = { stringValue?: string; timestampValue?: string };
type FsDoc = { name: string; fields?: Record<string, FsValue> };

function fromDoc(doc: FsDoc): PublishedWork | null {
  const f = doc.fields ?? {};
  const s = (k: string) => f[k]?.stringValue ?? '';
  const w: PublishedWork = {
    id: doc.name.split('/').pop() ?? '',
    title: s('title'),
    penName: s('penName'),
    creatorUrl: s('creatorUrl'),
    agent: s('agent') as Agent,
    note: s('note'),
    workUrl: s('workUrl'),
    tool: s('tool'),
    license: s('license') as License,
    createdAt: f.createdAt?.timestampValue ?? '',
  };
  // Stored data is shown only if it still passes today's checks.
  const ok =
    !!w.id &&
    !!w.createdAt &&
    validateSubmission({ ...w, recipe: '', locale: 'en' }).length === 0 &&
    workTool(w.workUrl) === w.tool;
  return ok ? w : null;
}

/**
 * Published works, newest first. `cursor` is the createdAt to pass back for the next page, or
 * undefined when there are no more.
 */
export async function listPublished(
  limit = 12,
  after?: string,
  base = FIRESTORE,
): Promise<{ works: PublishedWork[]; cursor?: string }> {
  const database = base.replace(/\/documents$/, '');
  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: SUBMISSION_COLLECTION }],
    where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'published' } } },
    orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
    limit: limit + 1,
  };
  if (after) structuredQuery.startAt = { values: [{ timestampValue: after }], before: false };
  const res = await fetch(`${database}/documents:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery }),
  });
  if (!res.ok) throw new Error(`list ${res.status}`);
  const rows = (await res.json()) as { document?: FsDoc }[];
  const docs = rows.map((r) => r.document).filter((d): d is FsDoc => !!d);
  const page = docs.slice(0, limit);
  const works = page.map(fromDoc).filter((w): w is PublishedWork => !!w);
  const cursor = docs.length > limit ? page[page.length - 1].fields?.createdAt?.timestampValue : undefined;
  return { works, cursor };
}

/** Marks a published work as reported, which hides it until the operator looks at it. */
export async function reportWork(id: string, base = FIRESTORE): Promise<void> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('bad id');
  const database = base.replace(/\/documents$/, '');
  const res = await fetch(
    `${database}/documents/${SUBMISSION_COLLECTION}/${id}?updateMask.fieldPaths=status&currentDocument.exists=true`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { status: { stringValue: 'reported' } } }),
    },
  );
  if (!res.ok) throw new Error(`report ${res.status}`);
}

/** A hand-picked Agent Studio work (editor's pick) with its own still image. Added by hand in src/content/agent-studio-works.ts. */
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
