// J1 — Rock Balancing creative tools for MCP. A thin adapter over the RB2-F6 agent contract 1.0
// (src/lib/stone-balance/agent): every request goes to the same functions the web page's engine uses, and every
// reply is the contract's own Reply (contractVersion, status, data, diagnostics, meta). Nothing here judges beauty
// or changes physics, friction, the official check or the fixed rules.
//
// One adapter-only convenience: a natural object in a recipe may leave out `vertices` (and `material`/`kind`).
// They are filled in from the asset (naturalStone, the same function the page uses) before the contract reads the
// recipe, which then checks it as usual. Replies give recipes in that compact form unless `full: true` is asked
// for. The fingerprint is always that of the full recipe, so compact and full forms are the same scene.
//
// cymavis_rock_verify also returns the piece's link (the website's own #piece= format). The link carries no grade.

import {
  analyzeRecipe,
  applySuggestion,
  createRecipe,
  editRecipe,
  getAsset,
  getCapabilities,
  LIMITS,
  listAssets,
  META,
  normalizeRecipe,
  suggestLocalPlacement,
  validateRecipeInput,
  verifyRecipe,
  type Reply,
} from '../../src/lib/stone-balance/agent';
import { encodePiece, pieceLink } from '../../src/lib/stone-balance/piece-link';
import { naturalStone, type StoneBalanceRecipe } from '../../src/lib/stone-balance/recipe';

export { LIMITS as ROCK_LIMITS };

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Fill in the outline (and material/kind) of natural objects that left them out. Anything else is passed on as it
 * is: a malformed recipe is refused by the contract with its own diagnostics, never repaired here.
 */
export function expandRecipe(input: unknown): unknown {
  if (!isObj(input) || !Array.isArray(input.stones)) return input;
  return {
    ...input,
    stones: input.stones.map((s) => {
      if (!isObj(s) || s.vertices !== undefined || !isObj(s.asset)) return s;
      const a = s.asset;
      if (typeof a.id !== 'string' || typeof a.version !== 'number' || typeof a.scale !== 'number' || typeof a.mirror !== 'boolean') return s;
      const built = naturalStone(typeof s.id === 'string' ? s.id : 'x', { id: a.id, version: a.version, scale: a.scale, mirror: a.mirror });
      if (!built) return s;
      return { kind: built.kind, material: built.material, ...s, vertices: built.vertices };
    }),
  };
}

/** A recipe without the outlines of natural objects (rebuilt from their asset on the way back in). */
export function compactRecipe(recipe: unknown): unknown {
  if (!isObj(recipe) || !Array.isArray(recipe.stones)) return recipe;
  return {
    ...recipe,
    stones: recipe.stones.map((s) => {
      if (!isObj(s) || !isObj(s.asset)) return s;
      const { vertices: _v, material: _m, ...rest } = s;
      return rest;
    }),
  };
}

/** Compact every recipe in a reply's data (data.recipe), unless full outlines were asked for. */
function shape(r: Reply<unknown>, full: boolean): Reply<unknown> {
  if (full || !isObj(r.data) || !('recipe' in r.data)) return r;
  return { ...r, data: { ...r.data, recipe: compactRecipe((r.data as Json).recipe) } };
}

const withRecipe = (req: Json): Json => ('recipe' in req ? { ...req, recipe: expandRecipe(req.recipe) } : req);

export interface RockRuntime {
  signal?: AbortSignal;
}

// ── The six tools (handlers return the contract Reply) ───────────────────────────────────────────

export type CatalogAction = 'capabilities' | 'assets' | 'asset';

/** cymavis_rock_catalog: capabilities (units, limits, grades), asset summaries, or one asset in detail. */
export async function rockCatalog(a: { action: CatalogAction; assetId?: string; trayKey?: string; scale?: number; mirror?: boolean; variant?: number }) {
  if (a.action === 'capabilities') {
    const r = await getCapabilities({});
    if (r.status !== 'ok' || !isObj(r.data)) return r;
    const d = r.data as Json;
    return {
      ...r,
      data: {
        ...d,
        mcp: {
          tools: ['cymavis_rock_catalog', 'cymavis_rock_create', 'cymavis_rock_edit', 'cymavis_rock_analyze', 'cymavis_rock_verify', 'cymavis_rock_suggest', 'cymavis_rock_preview'],
          compactRecipe: 'Natural objects may omit vertices and material; they are rebuilt from asset {id, version, scale, mirror}. Replies are compact unless full: true. The fingerprint is that of the full recipe.',
          presets: 'Not offered through MCP: build your own pieces from assets.',
          share: 'cymavis_rock_verify returns the link that opens the piece in the workshop (the recipe only, never the grade). Publish it with cymavis_submit after the person agrees, or cymavis_share.',
        },
        unsupported: (d.unsupported as string[]).filter((u) => !u.startsWith('MCP tools')),
      },
    };
  }
  if (a.action === 'assets') return listAssets({});
  const req: Json = {};
  if (a.assetId !== undefined) req.assetId = a.assetId;
  if (a.trayKey !== undefined) req.trayKey = a.trayKey;
  if (a.scale !== undefined) req.scale = a.scale;
  if (a.mirror !== undefined) req.mirror = a.mirror;
  if (a.variant !== undefined) req.variant = a.variant;
  return getAsset(req);
}

/** cymavis_rock_create: an empty draft, or objects placed exactly at their poses. Presets are not offered here. */
export async function rockCreate(a: { from: 'empty' | 'stones'; title?: string; stones?: unknown[]; full?: boolean }) {
  const req: Json = { from: a.from };
  if (a.title !== undefined) req.title = a.title;
  if (a.stones !== undefined) req.stones = a.stones;
  return shape(await createRecipe(req), !!a.full);
}

/** cymavis_rock_edit: atomic operations on stone ids (add, remove, setPose, swapAsset, setScale, setMirror, setFixed). */
export async function rockEdit(a: { recipe: unknown; ops: unknown[]; fingerprint?: string; full?: boolean }) {
  // ops: [] reads the recipe back as a normalized v3 draft (normalizeRecipe), e.g. to get the full form.
  if (Array.isArray(a.ops) && a.ops.length === 0) {
    const n = await normalizeRecipe({ recipe: expandRecipe(a.recipe) });
    const fp = isObj(n.data) ? (n.data as Json).fingerprint : undefined;
    if (n.status === 'ok' && a.fingerprint !== undefined && a.fingerprint !== fp) return { ...n, status: 'conflict' as const, data: undefined, diagnostics: [{ code: 'stale-fingerprint', detail: `recipe is ${String(fp)}` }] };
    return shape(n, !!a.full);
  }
  const req: Json = { recipe: expandRecipe(a.recipe), ops: a.ops };
  if (a.fingerprint !== undefined) req.fingerprint = a.fingerprint;
  return shape(await editRecipe(req), !!a.full);
}

/** cymavis_rock_analyze: draft validation plus contact estimates (geometry, never a verdict). */
export async function rockAnalyze(a: { recipe: unknown; stoneIds?: string[] }) {
  const recipe = expandRecipe(a.recipe);
  const validation = await validateRecipeInput({ recipe });
  if (validation.status !== 'ok') return validation;
  const v = validation.data as Json;
  const editable = isObj(v.editable) && v.editable.ok === true;
  if (!editable) return validation;
  const req: Json = { recipe };
  if (a.stoneIds !== undefined) req.stoneIds = a.stoneIds;
  const analysis = await analyzeRecipe(req);
  if (analysis.status !== 'ok') return analysis;
  return { ...analysis, data: { validation: v, ...(analysis.data as Json) } };
}

/** cymavis_rock_verify: the official check (the same as the page's "Try it"), once. */
export async function rockVerify(a: { recipe: unknown; fingerprint?: string; timeoutMs?: number }, rt: RockRuntime = {}) {
  const req: Json = withRecipe({ recipe: a.recipe });
  if (a.fingerprint !== undefined) req.fingerprint = a.fingerprint;
  if (a.timeoutMs !== undefined) req.timeoutMs = a.timeoutMs;
  const r = await verifyRecipe(req, { signal: rt.signal });
  if (r.status !== 'ok' || !r.data) return r;
  const n = await normalizeRecipe({ recipe: req.recipe });
  const recipe = (n.data as { recipe?: StoneBalanceRecipe } | undefined)?.recipe;
  const code = recipe && encodePiece(recipe.stones, recipe.title);
  return code ? { ...r, data: { ...r.data, link: { en: pieceLink(code, 'en'), ko: pieceLink(code, 'ko') } } } : r;
}

/**
 * cymavis_rock_suggest: mode 'search' (default) runs the bounded local search for one loose object; mode 'apply'
 * puts a pose on it (re-read, fingerprint matched, official check unless policy 'unverified').
 */
export async function rockSuggest(
  a: { mode?: 'search' | 'apply'; recipe: unknown; fingerprint: string; stoneId: string; budget?: Json; pose?: Json; policy?: 'verify' | 'unverified'; timeoutMs?: number; full?: boolean },
  rt: RockRuntime = {},
) {
  const base: Json = { recipe: expandRecipe(a.recipe), fingerprint: a.fingerprint, stoneId: a.stoneId };
  if ((a.mode ?? 'search') === 'search') {
    if (a.pose !== undefined || a.policy !== undefined) return badMode('pose and policy belong to mode "apply"');
    const req = { ...base, ...(a.budget !== undefined ? { budget: a.budget } : {}) };
    return suggestLocalPlacement(req, { signal: rt.signal });
  }
  if (a.budget !== undefined) return badMode('budget belongs to mode "search"');
  const req: Json = { ...base, pose: a.pose };
  if (a.policy !== undefined) req.policy = a.policy;
  if (a.timeoutMs !== undefined) req.timeoutMs = a.timeoutMs;
  return shape(await applySuggestion(req, { signal: rt.signal }), !!a.full);
}

function badMode(detail: string): Reply<never> {
  return { contractVersion: '1.0', status: 'invalid-input', diagnostics: [{ code: 'unknown-field', detail }], meta: { ...META } };
}

/** Statuses that are not a completed call: shown to the model as a tool error (the Reply is still the full text). */
export const isRockError = (r: Reply<unknown>) => r.status !== 'ok';
