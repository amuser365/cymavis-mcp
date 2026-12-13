// CymaVis MCP tool logic. Reuses the site's own modules (bundled at build time), so numbers,
// patterns and .thr files match what cymavis.com shows. No telemetry. The only network request is
// cymavis_submit (one Firestore write, after the person confirms); everything else is offline:
// links carry utm_source=cymavis-mcp so the site can count visits that came from an assistant.
import { writeFileSync, existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { FREQUENCIES, frequencyFacts, frequencySlug, comparePartner } from '../../src/content/frequencies';
import { SAND_TRACKS } from '../../src/content/sand-tracks';
import { TUNING_MODES, COLOR_MODES, MIN_FREQ, MAX_FREQ } from '../../src/lib/share';
import { RATIO_PRESETS, MIN_RATIO, MAX_RATIO, parseRatio } from '../../src/lib/ratio-curve';
import {
  LIMITS,
  SAND_PATTERNS,
  DEFAULT_SAND_PARAMS,
  closureTurns,
  ratioValue,
  estimateTableMinutes,
  generateTrack,
  sandQuery,
  sandSlug,
  trackToThr,
  type SandParams,
  type SandPattern,
} from '../../src/lib/sand-table';
import { MEDITATION_TONES } from '../../src/lib/meditation-session';
import {
  DISH_MIN_FREQ,
  DISH_MAX_FREQ,
  modeForFrequency,
  modesFromTable,
  targetKr,
} from '../../src/lib/cymatics/dish-modes';
import { DISH_MODE_TABLE } from '../../src/lib/cymatics/dish-mode-table';
import { CATALOG_EXTENSIONS, catalogQuery } from '../../src/lib/tool-catalog';
import { toolsData } from '../../src/lib/open-data';
import { storyForLocale } from '../../src/content/storyscape';
import { CARD_SIZE, storyCards } from '../../src/lib/storyscape/cards';
import { webcrypto } from 'node:crypto';
import {
  AGENTS,
  LICENSES,
  LIMITS as STUDIO_LIMITS,
  submitWork,
  validateSubmission,
  workTool,
  type Agent,
  type License,
  type SubmissionError,
} from '../../src/lib/agent-studio';

export const SITE = 'https://cymavis.com';
const UTM = 'utm_source=cymavis-mcp&utm_medium=agent';
const DISH_MODES = modesFromTable(DISH_MODE_TABLE);

export class InputError extends Error {}

/** Site link with the assistant tag and an optional /ko prefix. */
export function siteLink(path: string, query = '', locale: 'en' | 'ko' = 'en'): string {
  const q = [query, UTM].filter(Boolean).join('&');
  return `${SITE}${locale === 'ko' ? '/ko' : ''}${path}?${q}`;
}

const inRange = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi;

// ---------- frequency ----------

export function frequencyInfo(hz: number, locale: 'en' | 'ko' = 'en') {
  if (!inRange(hz, 1, 20000)) throw new InputError('hz must be between 1 and 20000.');
  const facts = frequencyFacts(hz);
  const partner = comparePartner(hz);
  const curated = FREQUENCIES.find((f) => f.hz === hz);
  const rounded = Math.round(hz);
  const playable = inRange(rounded, MIN_FREQ, MAX_FREQ);
  const dish = inRange(rounded, DISH_MIN_FREQ, DISH_MAX_FREQ) ? modeForFrequency(rounded, DISH_MODES) : null;
  const mode = curated?.mode ?? 'chladni';
  const color = curated?.color ?? 'cyan';

  return {
    hz,
    note: facts.note,
    noteHz: facts.noteHz,
    centsFromNote: facts.cents,
    wavelengthInAirCm: facts.wavelengthCm,
    periodMs: facts.periodMs,
    compareWith: { hz: partner.hz, note: partner.note },
    squarePlateMode: facts.chladniMode,
    ...(dish && {
      waterDishMode: {
        m: dish.m,
        n: dish.n,
        description: dish.m === 0 ? `${dish.n} concentric ring(s)` : `${2 * dish.m} petals around, ${dish.n} ring(s)`,
        note: 'Resonant mode of water in a round dish (Bessel J_m), spacing scaled like capillary waves.',
      },
    }),
    ...(curated && { summary: curated.summary, tagline: curated.tagline }),
    links: {
      ...(curated && { page: siteLink(`/frequency/${frequencySlug(hz)}`, '', locale) }),
      ...(playable && { chladni: siteLink('/chladni', `f=${rounded}&mode=${mode}&color=${color}`, locale) }),
      ...(dish && { water: siteLink('/water', `f=${rounded}`, locale) }),
      ...(MEDITATION_TONES.includes(rounded) && { meditate: siteLink('/meditate', `hz=${rounded}`, locale) }),
      ...(inRange(rounded, LIMITS.hz[0], LIMITS.hz[1]) && {
        sandTableRipple: siteLink('/sand-table', `p=ripple&hz=${rounded}`, locale),
      }),
    },
    caution:
      'Pattern views are simplified physical models for learning and art, not measurements. Health claims about specific frequencies are not supported by reliable evidence.',
  };
}

// ---------- links ----------

/** Added to results that carry a work link, so agents know how a finished work reaches the Showcase. */
export const SHARE_HINT =
  'To publish a finished work in the CymaVis Showcase (Agent Studio): show the person the title, pen name and license, get their explicit OK, then call cymavis_submit with confirm: true. Or call cymavis_share for a pre-filled form they submit themselves.';

export type LinkTool =
  | 'chladni'
  | 'embed'
  | 'water'
  | 'ratio'
  | 'sand'
  | 'meditate'
  | 'riemann-zeta'
  | 'snowflake'
  | 'fractal'
  | 'spin-illusion'
  | 'interlock'
  | 'erdos-discrepancy'
  | 'yang-mills'
  | 'sound-orbit'
  | 'chakra-meditation'
  | 'singing-bowl'
  | 'drone-show'
  | 'lightstick'
  | 'fluid-lab'
  | 'gravitational-waves'
  | 'story-lab';
export const LINK_TOOLS: LinkTool[] = [
  'chladni',
  'embed',
  'ratio',
  'sand',
  'meditate',
  ...CATALOG_EXTENSIONS.map((tool) => tool.id as LinkTool),
];

export interface LinkParams {
  f?: number;
  mode?: string;
  color?: string;
  k?: string;
  speed?: number;
  pattern?: string;
  turns?: number;
  hz?: number;
  rings?: number;
  depth?: number;
  petals?: number;
  twist?: number;
  locale?: 'en' | 'ko';
  settings?: Record<string, string | number>;
}

function need<T>(value: T | undefined, name: string): T {
  if (value === undefined) throw new InputError(`${name} is required for this tool.`);
  return value;
}

function checkRange(value: number, name: string, [lo, hi]: readonly [number, number]) {
  if (!inRange(value, lo, hi)) throw new InputError(`${name} must be between ${lo} and ${hi}.`);
}

function checkOneOf(value: string, name: string, allowed: readonly string[]) {
  if (!allowed.includes(value)) throw new InputError(`${name} must be one of: ${allowed.join(', ')}.`);
}

function checkRatio(k: string) {
  if (!parseRatio(k)) {
    throw new InputError(
      `k must be a preset (${RATIO_PRESETS.map((p) => p.id).join(', ')}) or a number from ${MIN_RATIO} to ${MAX_RATIO} other than 1.`,
    );
  }
}

/** Builds a validated link to one CymaVis tool. Throws InputError with the allowed values. */
export function patternLink(tool: LinkTool, p: LinkParams): { url: string; opens: string } {
  const locale = p.locale ?? 'en';
  if (p.settings && !CATALOG_EXTENSIONS.some((item) => item.id === tool))
    throw new InputError(
      'Use the existing top-level parameters for this tool; settings is for water and newer catalog tools.',
    );
  switch (tool) {
    case 'chladni':
    case 'embed': {
      const f = Math.round(need(p.f, 'f'));
      checkRange(f, 'f', [MIN_FREQ, MAX_FREQ]);
      const mode = p.mode ?? 'chladni';
      const color = p.color ?? 'cyan';
      checkOneOf(mode, 'mode', TUNING_MODES);
      checkOneOf(color, 'color', COLOR_MODES);
      const q = `f=${f}&mode=${mode}&color=${color}`;
      if (tool === 'embed') {
        const src = `${SITE}/embed?${q}&${UTM}`;
        return {
          url: src,
          opens: `Iframe widget. Embed code: <iframe src="${src}" width="640" height="560" style="border:0;border-radius:12px;max-width:100%" title="CymaVis cymatics simulator" loading="lazy" allow="autoplay; fullscreen"></iframe>`,
        };
      }
      return {
        url: siteLink('/chladni', q, locale),
        opens: `Chladni plate at ${f} Hz in ${mode} mode. The visitor presses Play to hear it.`,
      };
    }
    case 'water': {
      if (p.settings) {
        try {
          catalogQuery('water', p.settings);
        } catch (error) {
          throw new InputError((error as Error).message);
        }
      }
      const f = Math.round(need(p.f ?? (p.settings?.f as number | undefined), 'f'));
      checkRange(f, 'f', [DISH_MIN_FREQ, DISH_MAX_FREQ]);
      const m = modeForFrequency(f, DISH_MODES);
      let query: string;
      try {
        query = catalogQuery('water', { ...p.settings, f });
      } catch (error) {
        throw new InputError((error as Error).message);
      }
      return { url: siteLink('/water', query, locale), opens: `Round water dish at ${f} Hz, mode (${m.m}, ${m.n}).` };
    }
    case 'ratio': {
      const k = need(p.k, 'k');
      checkRatio(k);
      const parts = [`k=${encodeURIComponent(k)}`];
      if (p.color !== undefined) {
        checkOneOf(p.color, 'color', COLOR_MODES);
        parts.push(`color=${p.color}`);
      }
      if (p.speed !== undefined) {
        checkRange(p.speed, 'speed', [0.1, 5]);
        parts.push(`speed=${p.speed}`);
      }
      return {
        url: siteLink('/ratio-visualizer', parts.join('&'), locale),
        opens: `Curve z(θ) = e^(iθ) + e^(ikθ) for k = ${k}.`,
      };
    }
    case 'sand': {
      const params = sandParams(p);
      return {
        url: siteLink('/sand-table', sandQuery(params), locale),
        opens: 'Sand Table Studio with a live preview and a .thr download button.',
      };
    }
    case 'meditate': {
      const hz = Math.round(need(p.hz ?? p.f, 'hz'));
      checkOneOf(String(hz), 'hz', MEDITATION_TONES.map(String));
      return {
        url: siteLink('/meditate', `hz=${hz}`, locale),
        opens: `Ad-free meditation player starting on ${hz} Hz.`,
      };
    }
    default: {
      const entry = CATALOG_EXTENSIONS.find((item) => item.id === tool);
      if (!entry) throw new InputError(`Unknown tool: ${tool}.`);
      if (Object.entries(p).some(([key, value]) => value !== undefined && key !== 'settings' && key !== 'locale'))
        throw new InputError('Use settings for the parameters of newer catalog tools. See cymavis_catalog.');
      let query: string;
      try {
        query = catalogQuery(tool, p.settings);
      } catch (error) {
        throw new InputError((error as Error).message);
      }
      return { url: siteLink(`/${tool}`, query, locale), opens: `${entry.name}. ${entry.reproduction}` };
    }
  }
}

export function toolCatalog(tool?: string) {
  const catalog = toolsData();
  const aliases: Record<string, string> = { ratio: 'ratio-visualizer', sand: 'sand-table' };
  const id = tool ? (aliases[tool] ?? tool) : undefined;
  const tools = id ? catalog.tools.filter((item) => item.id === id) : catalog.tools;
  if (id && !tools.length) throw new InputError(`Unknown tool: ${tool}.`);
  return {
    catalogVersion: catalog.catalogVersion,
    updated: catalog.updated,
    transport: 'Local stdio MCP, not a hosted HTTP API',
    rendersMediaFiles: true,
    mediaRendering: { tool: 'artwork_render_png', scope: 'Interlock Line-up PNG only', requires: 'Installed Chrome/Chromium/Edge', hostedApi: false, video: false },
    tools: tools.map((item) => ({
      ...item,
      links: {
        en: siteLink(`/${item.id}`),
        ko: siteLink(`/${item.id}`, '', 'ko'),
      },
    })),
  };
}

export function storyscapeRecipe(locale: 'en' | 'ko' = 'en') {
  const story = storyForLocale(locale);
  return {
    schema: 1,
    storyId: story.id,
    title: story.title[locale],
    locale,
    engineVersion: story.engineVersion,
    seed: story.seed,
    status: 'Available on the website as a fixed-story beta; export runs locally in the browser.',
    page: siteLink('/story-lab', '', locale),
    narration: { ...story.narration, url: `${SITE}${story.narration.file}` },
    segments: story.segments.map((segment, index) => ({ ...segment, text: story.textSegments[index][locale] })),
    cues: story.cues,
    cards: { ...CARD_SIZE, format: 'png', items: storyCards(story, locale) },
    video: {
      width: 1280,
      height: 720,
      fps: 30,
      durationSeconds: story.narration.duration,
      format: 'WebM or MP4, depending on browser support',
      realtime: true,
      includes: ['landscape', 'subtitles', 'narration', 'ambience'],
    },
    capabilities: {
      arbitraryStoryInput: false,
      generatesFilesInMcp: false,
      hostedRenderingApi: false,
      browserLocalExport: true,
      uploadsGeneratedFiles: false,
    },
    browserWorkflow:
      locale === 'ko'
        ? [
            '운영 감상 페이지를 연다. 고정 이야기 베타이며 카드와 영상은 이 브라우저에서 제작한다.',
            '카드 5장 만들기를 누른 뒤, 5장 ZIP 저장 또는 개별 PNG 저장을 선택한다.',
            '영상 녹화를 누르면 처음부터 실시간 재생·녹화하고 이야기 종료 시 다운로드한다.',
          ]
        : [
            'Open the live listening page. This is a fixed-story beta; cards and video are made in the browser.',
            'Choose Create 5 cards, then Save all 5 as ZIP or an individual Save PNG button.',
            'Choose Record video. The story restarts, records in real time and downloads when it ends.',
          ],
    note: 'This tool returns production instructions and timings, not image/video bytes. An agent with browser automation can perform the workflow and save downloads on its own machine. No new TTS is generated during an MCP call.',
  };
}

// ---------- sand tracks ----------

export function sandParams(p: LinkParams): SandParams {
  const pattern = (p.pattern ?? DEFAULT_SAND_PARAMS.pattern) as SandPattern;
  checkOneOf(pattern, 'pattern', SAND_PATTERNS);
  const out: SandParams = { ...DEFAULT_SAND_PARAMS, pattern };
  if (pattern === 'ratio') {
    const k = p.k ?? DEFAULT_SAND_PARAMS.k;
    checkRatio(k);
    out.k = k;
    const closes = closureTurns(ratioValue(k));
    if (p.turns !== undefined) {
      checkRange(p.turns, 'turns', LIMITS.turns);
      out.turns = Math.round(p.turns);
    } else if (closes) out.turns = closes;
  } else if (pattern === 'ripple') {
    if (p.hz !== undefined) {
      checkRange(p.hz, 'hz', LIMITS.hz);
      out.hz = Math.round(p.hz);
    }
    if (p.rings !== undefined) {
      checkRange(p.rings, 'rings', LIMITS.rings);
      out.rings = Math.round(p.rings);
    }
    if (p.depth !== undefined) {
      checkRange(p.depth, 'depth', LIMITS.depth);
      out.depth = p.depth;
    }
  } else {
    if (p.petals !== undefined) {
      checkRange(p.petals, 'petals', LIMITS.petals);
      out.petals = Math.round(p.petals);
    }
    if (p.twist !== undefined) {
      checkRange(p.twist, 'twist', LIMITS.twist);
      out.twist = p.twist;
    }
  }
  return out;
}

export interface SandTrackOptions extends LinkParams {
  output_path?: string;
  overwrite?: boolean;
  include_text?: boolean;
}

/** Largest .thr text returned inline; bigger tracks need output_path. */
export const INLINE_THR_LIMIT = 60_000;

export function sandTrack(o: SandTrackOptions) {
  const params = sandParams(o);
  const track = generateTrack(params);
  const studio = `${SITE}/sand-table?${sandQuery(params)}`;
  const thr = trackToThr(track, ['CymaVis Sand Table Studio (via cymavis-mcp)', studio]);
  const info = {
    file: `cymavis-${sandSlug(params)}.thr`,
    format:
      'theta-rho (.thr): "theta rho" per line, theta in radians (accumulated), rho 0 = centre, 1 = edge. Works with Sisyphus, Oasis Mini and Dune Weaver style tables.',
    params,
    points: track.length,
    bytes: thr.length,
    estimatedMinutes: estimateTableMinutes(track),
    studio: siteLink('/sand-table', sandQuery(params)),
  };

  if (o.output_path) {
    if (!isAbsolute(o.output_path)) throw new InputError('output_path must be an absolute path.');
    if (!o.output_path.toLowerCase().endsWith('.thr')) throw new InputError('output_path must end with .thr.');
    if (existsSync(o.output_path) && !o.overwrite)
      throw new InputError('output_path already exists. Pass overwrite: true to replace it.');
    writeFileSync(o.output_path, thr, 'utf8');
    return { ...info, savedTo: o.output_path };
  }
  if (o.include_text) {
    if (thr.length > INLINE_THR_LIMIT) {
      throw new InputError(
        `This track is ${thr.length} bytes, too large to return inline (limit ${INLINE_THR_LIMIT}). Pass output_path to save it, or use fewer turns/rings.`,
      );
    }
    return { ...info, thr };
  }
  return {
    ...info,
    hint: 'Pass output_path (absolute, .thr) to save the file, or include_text: true for small tracks.',
  };
}

export function sandLibrary() {
  return {
    note: 'Free tracks from CymaVis. testedOnRealTable means we drew it on a real Sisyphus table; photos at the gallery link.',
    gallery: siteLink('/gallery'),
    tracks: SAND_TRACKS.map((t) => ({
      id: t.id,
      title: t.en,
      note: t.noteEn,
      thr: `${SITE}/thr-samples/${t.id}.thr`,
      preview: `${SITE}/thr-samples/${t.id}.webp`,
      ...(t.query && { studio: siteLink('/sand-table', t.query) }),
      ...(t.minutes && { estimatedMinutes: t.minutes }),
      testedOnRealTable: t.tested,
    })),
  };
}

export const ALLOWED = {
  chladniModes: TUNING_MODES,
  chladniColors: COLOR_MODES,
  ratioPresets: RATIO_PRESETS.map((p) => p.id),
  ratioColors: COLOR_MODES,
  sandPatterns: SAND_PATTERNS,
  meditationTones: MEDITATION_TONES,
  limits: LIMITS,
  targetKr,
};

// ---------- Agent Studio share ----------

export const SHARE_AGENTS = AGENTS;

/**
 * Prepares an Agent Studio submission: validates the work link the same way the website does and
 * returns a pre-filled submission page. Never submits anything; a person reviews and agrees there.
 */
/** Validates a work link like the website does and drops utm_ parameters. */
function cleanWorkUrl(raw: string): { clean: string; tool: string } {
  let work: URL;
  try {
    work = new URL(raw.trim());
  } catch {
    throw new InputError('work_url must be a full https://cymavis.com link to a tool page or Showcase work.');
  }
  for (const key of [...work.searchParams.keys()]) if (key.startsWith('utm_')) work.searchParams.delete(key);
  const clean = work.toString();
  const tool = workTool(clean);
  if (!tool || clean.length > STUDIO_LIMITS.workUrl)
    throw new InputError(
      'work_url is not an accepted CymaVis work link. Use the https://cymavis.com link returned by artwork_recipe, cymatics_link, drone_show_link or a page share button.',
    );
  return { clean, tool };
}

export function shareLink(o: { workUrl: string; title?: string; agent?: Agent; locale?: 'en' | 'ko' }) {
  const { clean, tool } = cleanWorkUrl(o.workUrl);
  const title = (o.title ?? '').trim().replace(/\s+/g, ' ').slice(0, STUDIO_LIMITS.title);
  const q = new URLSearchParams({ url: clean });
  if (title) q.set('title', title);
  if (o.agent) q.set('agent', o.agent);
  const submitUrl = siteLink('/showcase/submit', q.toString(), o.locale ?? 'en');
  return {
    work_url: clean,
    tool,
    submit_url: submitUrl,
    gallery_url: siteLink('/showcase', '', o.locale ?? 'en') + '#agent-studio',
    next_steps: [
      'Give submit_url to the person. It opens the Agent Studio form with the work link, title and agent filled in.',
      'They add a pen name, optionally their own https:// link, a short note, the recipe JSON if there is one, and a license (CC BY 4.0 or CC0).',
      'They tick the agreement and press publish themselves. This tool never submits or sends anything.',
      'The work appears in Agent Studio on the CymaVis Showcase right away; works that break the rules are hidden after a report or a check.',
      'Alternative: after the person explicitly agrees in the chat, cymavis_submit with confirm: true publishes it directly.',
    ],
    limits: {
      title_max: STUDIO_LIMITS.title,
      note_max: STUDIO_LIMITS.note,
      recipe_max_chars: STUDIO_LIMITS.recipe,
      personal_data: 'Do not put real names, emails or phone numbers in the form.',
    },
  };
}

// ---------- Agent Studio submit (the only network request) ----------

export const SUBMIT_LICENSES = LICENSES;

const FIELD_HELP: Record<SubmissionError, string> = {
  title: `title: 1–${STUDIO_LIMITS.title} characters, one line, no links`,
  penName: `pen_name: 1–${STUDIO_LIMITS.penName} characters, one line, no links, not a real name unless the person wants it`,
  creatorUrl: `creator_url: empty or an https:// address up to ${STUDIO_LIMITS.creatorUrl} characters`,
  note: `note: up to ${STUDIO_LIMITS.note} characters, no links`,
  workUrl: 'work_url: a https://cymavis.com link to a tool page or Showcase work',
  recipe: `recipe: a JSON object up to ${STUDIO_LIMITS.recipe} characters`,
  agent: `agent: one of ${AGENTS.join(', ')}`,
  license: 'license: cc-by or cc0',
};

export interface SubmitInput {
  workUrl: string;
  title: string;
  penName: string;
  license: License;
  confirm: boolean;
  creatorUrl?: string;
  agent?: Agent;
  note?: string;
  recipe?: string | Record<string, unknown>;
  locale?: 'en' | 'ko';
}

/**
 * Publishes a work in Agent Studio with one Firestore write (the same request and checks as the
 * website form). Only after the person has seen what will be published and agreed: confirm must be
 * true. CYMAVIS_SUBMIT_ENDPOINT overrides the Firestore documents URL (tests use the emulator).
 */
export async function submitToStudio(o: SubmitInput) {
  if (o.confirm !== true)
    throw new InputError(
      'Not submitted. Show the person the title, pen name, optional link, note and license, tell them it will be public in the CymaVis Showcase right away (privacy: https://cymavis.com/privacy#agent-studio), and call again with confirm: true only after they say yes.',
    );
  const { clean, tool } = cleanWorkUrl(o.workUrl);
  const recipe = o.recipe === undefined ? '' : typeof o.recipe === 'string' ? o.recipe : JSON.stringify(o.recipe);
  const input = {
    title: o.title.trim(),
    penName: o.penName.trim(),
    creatorUrl: (o.creatorUrl ?? '').trim(),
    agent: o.agent ?? 'other',
    note: (o.note ?? '').trim(),
    workUrl: clean,
    recipe: recipe.trim(),
    license: o.license,
    locale: o.locale ?? 'en',
  } as const;
  const errors = validateSubmission(input);
  if (errors.length) throw new InputError(`Not submitted. Fix: ${errors.map((e) => FIELD_HELP[e]).join('; ')}.`);
  // Node 18 has fetch but no global Web Crypto (randomUUID) unless flagged.
  const g = globalThis as { crypto?: unknown };
  if (!g.crypto) g.crypto = webcrypto;
  const base = process.env.CYMAVIS_SUBMIT_ENDPOINT || undefined;
  let id: string;
  try {
    id = await submitWork(input, 'mcp', base);
  } catch (err) {
    const fallback = shareLink({ workUrl: clean, title: input.title, agent: input.agent, locale: input.locale });
    throw new InputError(
      `Not submitted: the request failed (${String((err as Error).message ?? err).slice(0, 160)}). Nothing was published. Try again later, or give the person this pre-filled form instead: ${fallback.submit_url}`,
    );
  }
  const loc = input.locale;
  return {
    published: true,
    reference: id.slice(0, 8),
    id,
    work_url: clean,
    tool,
    gallery_url: siteLink('/showcase', '', loc) + '#agent-studio',
    note: 'Published in Agent Studio on the CymaVis Showcase. It may take a moment to appear. To have it removed, the person can email help@cymavis.com with the reference.',
  };
}
