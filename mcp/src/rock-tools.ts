// Registers the Rock Balancing tools (cymavis_rock_*) on the MCP server. Handlers live in rock.ts and rock-preview.ts.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { appendFileSync } from 'node:fs';
import { isRockError, rockAnalyze, rockCatalog, rockCreate, rockEdit, rockSuggest, rockVerify } from './rock';
import { rockPreview } from './rock-preview';

/**
 * Opt-in call log for creative experiments (J1): with CYMAVIS_ROCK_LOG set to a file path, every cymavis_rock_* call
 * appends one JSON line (time, tool, ms, status, codes, grade, fingerprint, the request and the reply). Local file
 * only; nothing is written without the variable and nothing is sent anywhere.
 */
const LOG = process.env.CYMAVIS_ROCK_LOG;
function logCall(tool: string, args: unknown, r: unknown, ms: number) {
  if (!LOG) return;
  try {
    const rr = r as { status?: string; diagnostics?: { code: string }[]; data?: Record<string, unknown> };
    const d = rr.data ?? {};
    const official = d.official as { grade?: string; failed?: unknown } | null | undefined;
    appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), tool, ms, status: rr.status, codes: (rr.diagnostics ?? []).map((x) => x.code), grade: official?.grade ?? null, failed: official?.failed ?? null, result: d.result ?? null, fingerprint: d.fingerprint ?? null, request: args, reply: r }) + '\n');
  } catch { /* logging never breaks a call */ }
}

const text = (r: { status: string }) => ({
  ...(isRockError(r as never) ? { isError: true } : {}),
  content: [{ type: 'text' as const, text: JSON.stringify(r) }],
});

/** Run a handler, log it (if enabled), return the tool result. */
async function logged(tool: string, args: unknown, fn: () => Promise<unknown>) {
  const t0 = performance.now();
  const r = await fn();
  logCall(tool, args, r, Math.round(performance.now() - t0));
  return text(r as { status: string });
}

/** A recipe: { kind: 'cymavis.stone-balance', version: 3, shapeVersion: 'sb-shape-1', stones: [...] } (compact or full). */
const recipe = z.record(z.string(), z.unknown()).describe('Recipe object as returned by another cymavis_rock_* tool (compact or full). Pass it back unchanged apart from your edits.');
const full = z.boolean().optional().describe('Return natural objects with their full outlines (default false: compact).');

const COMMON =
  'Rock Balancing (CymaVis): a 2D physics workshop where stones, slabs and driftwood are balanced. Units m and rad; x right, y up, floor y = 0, work area |x| ≤ 0.6 m. ' +
  'Replies are the RB2-F6 agent contract 1.0: {contractVersion, status, data, diagnostics, meta}. status "ok" means the call worked, not that a piece stands; only cymavis_rock_verify gives the official grade.';

export function registerRockTools(server: McpServer) {
  server.registerTool(
    'cymavis_rock_catalog',
    {
      title: 'Rock Balancing: catalog',
      description: [
        COMMON,
        'action "capabilities": units, limits, grades and what is not supported. action "assets": every object you can place (32 natural objects, 9 shaped stones) as summaries.',
        'action "asset": one object in detail (outline, collision parts, mass, size range): give assetId (natural; scale, mirror optional) or trayKey (shaped; variant, scale optional).',
        'Preset pieces are not offered here: compose your own.',
      ].join(' '),
      inputSchema: {
        action: z.enum(['capabilities', 'assets', 'asset']),
        assetId: z.string().optional(),
        trayKey: z.string().optional(),
        scale: z.number().optional(),
        mirror: z.boolean().optional(),
        variant: z.number().optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) => logged('cymavis_rock_catalog', a, () => rockCatalog(a)),
  );

  server.registerTool(
    'cymavis_rock_create',
    {
      title: 'Rock Balancing: new recipe',
      description: [
        COMMON,
        'from "empty": an empty workshop to build up with cymavis_rock_edit (recommended). from "stones": objects placed exactly at their poses:',
        'stones: [{ stoneId (lowercase a-z, 0-9, -; ≤ 16), source: { type: "natural", assetId, scale, mirror? } | { type: "shaped", trayKey, variant?, scale? }, pose: { x, y, angle }, fixed? }].',
        'Returns { recipe, fingerprint, changes, validation }. Nothing is checked for balance here.',
      ].join(' '),
      inputSchema: {
        from: z.enum(['empty', 'stones']),
        title: z.string().optional(),
        stones: z.array(z.record(z.string(), z.unknown())).optional(),
        full,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) => logged('cymavis_rock_create', a, () => rockCreate(a)),
  );

  server.registerTool(
    'cymavis_rock_edit',
    {
      title: 'Rock Balancing: edit',
      description: [
        COMMON,
        'Apply operations atomically (all or none) and get a new recipe and fingerprint; the input is never changed. ops (≤ 16):',
        '{op:"add", stoneId, source, placement} with placement {mode:"floor"} (on the floor by the editor rule) | {mode:"on", stoneId} (centred over that object, turned to lie flush on its top face, lowered onto it) | {mode:"drop", pose} (lowered straight down from pose, x and angle kept) | {mode:"exact", pose};',
        '{op:"setPose", stoneId, pose, mode?:"exact"|"drop"}; {op:"remove", stoneId}; {op:"swapAsset", stoneId, source}; {op:"setScale", stoneId, scale}; {op:"setMirror", stoneId, mirror}; {op:"setFixed", stoneId, fixed} (only objects on the floor).',
        'ops: [] only reads the recipe back (normalized; with full: true, with every outline). Poses are rounded to 0.1 mm / 0.1 mrad. Overlaps and objects below the floor are refused. Pass fingerprint to refuse a stale recipe.',
      ].join(' '),
      inputSchema: {
        recipe,
        ops: z.array(z.record(z.string(), z.unknown())),
        fingerprint: z.string().optional(),
        full,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) => logged('cymavis_rock_edit', a, () => rockEdit(a)),
  );

  server.registerTool(
    'cymavis_rock_analyze',
    {
      title: 'Rock Balancing: analyze (estimate)',
      description: [
        COMMON,
        'Draft validation (format, editable, verifiable) plus, per object, a geometry estimate: contacts, which objects hold it up, the supporting span and whether its centre of mass lies over it.',
        'An explanation only, never a verdict (one object at a time; the whole stack is decided by cymavis_rock_verify). Fast, no physics.',
      ].join(' '),
      inputSchema: { recipe, stoneIds: z.array(z.string()).optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) => logged('cymavis_rock_analyze', a, () => rockAnalyze(a)),
  );

  server.registerTool(
    'cymavis_rock_verify',
    {
      title: 'Rock Balancing: official check',
      description: [
        COMMON,
        'The official check, the same as "Try it" on the website: 20 model seconds untouched, then a small push left and right to the highest loose objects.',
        'Grades: holds-nudge (stands and survives the push), holds (stands, a push knocks it over), retune (moved past the limits; failed: {stoneId, reason: floating | tipped | slid, atSeconds}).',
        'Needs 2+ objects, at least one loose. One check at a time per server (a second one gets status conflict, engine-busy). timeoutMs ≤ 5000. Typically 5–300 ms; the first call also loads the engine.',
        'link {en, ko} opens the piece in the workshop for anyone to look at and remix; it carries the recipe only, so do not claim a grade the check did not give.',
      ].join(' '),
      inputSchema: { recipe, fingerprint: z.string().optional(), timeoutMs: z.number().optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a, extra) => logged('cymavis_rock_verify', a, () => rockVerify(a, { signal: extra.signal })),
  );

  server.registerTool(
    'cymavis_rock_suggest',
    {
      title: 'Rock Balancing: local suggestion',
      description: [
        COMMON,
        'mode "search" (default): a bounded search near where one loose object is (x ±20 mm, turn ±10°, from 1 cm above down), passed by the official check. result: found | already-holds | none | timeout | cancelled.',
        '"none" is not proof that no place exists. budget (optional, each ≤ default): {maxCandidates, maxPhysicsRuns, maxOfficialChecks, timeoutMs}.',
        'mode "apply": put pose on stoneId; with policy "verify" (default) it is applied only if the official check passes (else status conflict and your recipe stays as it was); "unverified" applies it unchecked.',
        'Both modes need the current fingerprint.',
      ].join(' '),
      inputSchema: {
        mode: z.enum(['search', 'apply']).optional(),
        recipe,
        fingerprint: z.string(),
        stoneId: z.string(),
        budget: z.record(z.string(), z.unknown()).optional(),
        pose: z.record(z.string(), z.unknown()).optional(),
        policy: z.enum(['verify', 'unverified']).optional(),
        timeoutMs: z.number().optional(),
        full,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a, extra) => logged('cymavis_rock_suggest', a, () => rockSuggest(a, { signal: extra.signal })),
  );

  server.registerTool(
    'cymavis_rock_preview',
    {
      title: 'Rock Balancing: see the piece',
      description: [
        COMMON,
        'Returns a 512 × 512 picture of the recipe as placed, drawn by the website\'s own renderer, plus where each stoneId is in it (centrePx). Use it to judge composition, silhouette and spacing, then edit and look again.',
        'It is only a picture: no physics runs and it never tells whether the piece stands. Fixed objects carry a blue mark on the floor.',
        'Needs an installed Chrome/Chromium/Edge (CYMAVIS_CHROME overrides discovery); local, nothing is downloaded or saved. Takes about a second. One at a time (else status conflict, renderer-busy).',
      ].join(' '),
      inputSchema: { recipe, fingerprint: z.string().optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a, extra) => {
      const t0 = performance.now();
      const { reply, jpeg } = await rockPreview(a, { signal: extra.signal });
      logCall('cymavis_rock_preview', a, reply, Math.round(performance.now() - t0));
      const out = text(reply);
      return jpeg ? { ...out, content: [...out.content, { type: 'image' as const, data: jpeg, mimeType: 'image/jpeg' }] } : out;
    },
  );
}
