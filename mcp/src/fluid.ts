// Fluid Lab tools: cymavis_fluid_compose (a score of ink strokes → checked recipe and link) and cymavis_fluid_preview
// (the same work played by the website's solver in an installed browser, offline, returned as one picture).
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { hasLink } from '../../src/lib/agent-studio';
import { FLUID_DEFAULTS, fluidSettings } from '../../src/lib/fluid-lab';
import { decodeFluidWork, encodeFluidWork, FLUID_PRESETS, FLUID_WORK_LIMITS as L, fluidWorkLink, type FluidWork } from '../../src/lib/fluid-work';
import { browserPath, dumpDom } from './headless';
import { InputError } from './tools';

const SIZE = 512;
const point = z.array(z.number().min(0).max(1)).length(2);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const work = {
  title: z.string().max(L.title).optional().describe('Shown when the link is opened; no links.'),
  start: z.enum(FLUID_PRESETS).optional().describe('still (default) = clear, motionless water; streams | meeting = two ribbons with steady jets; turn = one rotating ring.'),
  colours: z.array(hex).length(2).optional().describe('The two inks, e.g. ["#51dddf","#eab977"]. The background is near black, so light or saturated inks read best.'),
  strokes: z
    .array(
      z
        .object({
          at: z.number().min(0).max(L.seconds).describe('Start, model seconds'),
          seconds: z.number().min(L.strokeSeconds[0]).max(L.strokeSeconds[1]).describe('How long it takes to travel'),
          from: point,
          to: point,
          via: point.optional().describe('Bends the stroke towards this point (quadratic curve)'),
          ink: z.union([z.literal(0), z.literal(1)]).optional().describe('Which of the two colours (default 0)'),
          width: z.number().min(L.width[0]).max(L.width[1]).optional().describe('Default 0.035'),
          force: z.number().min(L.force[0]).max(L.force[1]).optional().describe('Push along the direction of travel, default 1; 0 = ink only'),
          dye: z.number().min(L.dye[0]).max(L.dye[1]).optional().describe('Ink amount, default 1.6; 0 = push only'),
        })
        .strict(),
    )
    .max(L.strokes)
    .optional(),
  viscosity: z.number().min(0).max(0.003).optional().describe('Default 0.00012; higher calms fine curls'),
  trail: z.number().min(2).max(40).optional().describe('Model seconds the ink takes to fade, default 16'),
  intensity: z.number().min(0.5).max(2.5).optional().describe('Colour intensity, default 1.3'),
  look: z.enum(['glow', 'silk']).optional().describe('glow (default) or silk, a lit relief of the ink'),
  jets: z
    .object({ on: z.boolean().optional(), force: z.number().min(0.2).max(2).optional(), width: z.number().min(0.02).max(0.1).optional(), ink: z.number().min(0.5).max(3).optional() })
    .strict()
    .optional()
    .describe('The steady jets of streams and meeting only.'),
  picture: z.number().min(0).max(L.seconds).optional().describe('Model second of the moment you chose as the picture (default 8)'),
};
const schema = z.object(work).strict();
type Input = z.infer<typeof schema>;

/** The checked work, rounded to the link's grid, so the recipe, the preview and the link are the same work. */
export function fluidWork(a: Input): FluidWork {
  if (a.title && hasLink(a.title)) throw new InputError('title must not carry a link.');
  const start = a.start ?? 'still';
  if (start === 'still' && !a.strokes?.length) throw new InputError('Still water needs at least one stroke (or choose another start).');
  const xy = (p: number[]) => [p[0], p[1]] as [number, number];
  const draft: FluidWork = {
    title: a.title?.trim() ?? '',
    start,
    settings: fluidSettings({
      ...FLUID_DEFAULTS,
      ...(a.colours ? { palette: 'custom' as const, colours: [a.colours[0].toLowerCase(), a.colours[1].toLowerCase()] as [string, string] } : {}),
      ...(a.viscosity !== undefined ? { viscosity: a.viscosity } : {}),
      ...(a.trail !== undefined ? { trail: a.trail } : {}),
      ...(a.intensity !== undefined ? { exposure: a.intensity } : {}),
      ...(a.look ? { look: a.look } : {}),
      ...(a.jets?.on !== undefined ? { supply: a.jets.on } : {}),
      ...(a.jets?.force !== undefined ? { force: a.jets.force } : {}),
      ...(a.jets?.width !== undefined ? { radius: a.jets.width } : {}),
      ...(a.jets?.ink !== undefined ? { ink: a.jets.ink } : {}),
    }),
    strokes: (a.strokes ?? []).map((s) => ({
      at: s.at, seconds: s.seconds, from: xy(s.from), to: xy(s.to), ...(s.via ? { via: xy(s.via) } : {}),
      ink: s.ink ?? 0, width: s.width ?? 0.035, force: s.force ?? 1, dye: s.dye ?? 1.6,
    })),
    picture: a.picture ?? 8,
  };
  const back = decodeFluidWork(encodeFluidWork(draft));
  if (!back) throw new InputError('This work could not be written as a link; check the title and the values.');
  return back;
}

export function fluidCompose(a: Input) {
  const w = fluidWork(a);
  const link = { en: fluidWorkLink(w, 'en'), ko: fluidWorkLink(w, 'ko') };
  return {
    work: w,
    link,
    fitsAgentStudio: link.ko.length <= 2000,
    note: 'The page opens silent and paused; Start flow draws the strokes on this timeline. It is an approximate 2D flow: fine detail differs a little between devices and grid sizes. Look at it with cymavis_fluid_preview before you describe or share it.',
  };
}

let busy = false;
let runner: string | undefined;

export async function fluidPreview(a: Input & { times?: number[] }, signal?: AbortSignal) {
  const { times: asked, ...rest } = a;
  const w = fluidWork(rest);
  const times = [...new Set(asked?.length ? asked : [w.picture])].sort((x, y) => x - y);
  if (busy) throw new InputError('One fluid preview at a time; try again when it ends.');
  busy = true;
  const t0 = performance.now();
  try {
    runner ??= readFileSync(new URL('../dist/fluid-runner.js', import.meta.url), 'utf8').replace(/<\/script/gi, '<\\/script');
    const job = JSON.stringify({ work: w, times, size: SIZE, grid: 64, dye: 256 }).replace(/</g, '\\u003c');
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; img-src data:"></head><body><script>${runner}</script><script>renderFluidPreview(${job})</script></body></html>`;
    const dom = await dumpDom(browserPath(), html, signal, { webgl: true });
    const found = dom.match(/<output id="cymavis-fluid">(.*?)<\/output>/)?.[1];
    if (!found?.startsWith('{')) throw new InputError(`The browser could not run the flow (it needs WebGL2 with float textures). ${found ?? ''}`.trim());
    const { jpeg, width, height } = JSON.parse(found) as { jpeg: string; width: number; height: number };
    return { jpeg, info: { times, order: 'left to right, then down', image: { width, height, mimeType: 'image/jpeg' }, grid: 64, link: { en: fluidWorkLink(w, 'en'), ko: fluidWorkLink(w, 'ko') }, ms: Math.round(performance.now() - t0) } };
  } finally {
    busy = false;
  }
}

const COMMON =
  'Fluid Lab (CymaVis): abstract ink pictures from a computed 2D flow (velocity, viscosity, pressure) in a unit square whose edges wrap around. x goes right, y goes UP, both 0–1. ' +
  'You write a score: up to 24 strokes that push one of two inks along a line or curve at set model times; the flow then stretches and folds them.';

export function registerFluidTools(server: McpServer) {
  const fail = (err: unknown) => {
    if (err instanceof InputError) return { isError: true, content: [{ type: 'text' as const, text: err.message }] };
    throw err;
  };
  server.registerTool(
    'cymavis_fluid_compose',
    {
      title: 'Fluid Lab: compose a flow',
      description: `${COMMON} Returns the checked work and its cymavis.com/fluid-lab#flow= link, which anyone can open, replay and remix. No picture is made. Leave empty space; pauses between strokes and opposite directions give ribbons that wind around each other.`,
      inputSchema: schema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) => {
      try {
        return { content: [{ type: 'text' as const, text: JSON.stringify(fluidCompose(a), null, 2) }] };
      } catch (err) {
        return fail(err);
      }
    },
  );
  server.registerTool(
    'cymavis_fluid_preview',
    {
      title: 'Fluid Lab: see the flow',
      description: `${COMMON} Takes the same fields as cymavis_fluid_compose plus times: plays the work with the website's own solver and returns one picture, 512 px per moment (up to 4 moments in a 2-column sheet). Use it to choose the best moment, then set picture. Local and offline, nothing is saved; needs an installed Chrome/Chromium/Edge (CYMAVIS_CHROME overrides discovery) and can take several seconds. The page can save a 1600 px PNG.`,
      inputSchema: schema.extend({ times: z.array(z.number().min(0).max(L.seconds)).min(1).max(4).optional().describe('Model seconds to show; default: picture') }).strict(),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a, extra) => {
      try {
        const { jpeg, info } = await fluidPreview(a, extra.signal);
        return { content: [{ type: 'text' as const, text: JSON.stringify(info) }, { type: 'image' as const, data: jpeg, mimeType: 'image/jpeg' }] };
      } catch (err) {
        return fail(err);
      }
    },
  );
}
