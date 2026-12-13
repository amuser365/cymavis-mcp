import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { makeArtwork, renderArtworkPng } from './artwork';
import { registerRockTools } from './rock-tools';
import { DRONE_COLORS, DRONE_EFFECTS, DRONE_LIMITS, DRONE_PRESETS, droneShowLink } from './drone';
import {
  ALLOWED,
  InputError,
  LINK_TOOLS,
  frequencyInfo,
  patternLink,
  sandLibrary,
  sandTrack,
  shareLink,
  submitToStudio,
  SHARE_AGENTS,
  SUBMIT_LICENSES,
  SHARE_HINT,
  toolCatalog,
  storyscapeRecipe,
  type LinkParams,
  type LinkTool,
} from './tools';

import { registerFluidTools } from './fluid';

declare const __VERSION__: string;

const server = new McpServer(
  { name: 'cymavis', version: __VERSION__ },
  {
    instructions:
      'CymaVis visualizes sound. Start with cymavis_catalog. Existing tools provide facts, links, sand tracks and Storyscape instructions. Use drone_show_link to compose a Drone Light Show (text, presets, drawn lines) as a share link. Use cymavis_fluid_compose and cymavis_fluid_preview for abstract two-colour ink flows. Use artwork_recipe for a versioned Interlock Line-up frame and artwork_render_png to save its actual PNG locally using an installed Chrome/Chromium/Edge. No browser is downloaded automatically. To share a finished work in Agent Studio (the community section of the CymaVis Showcase, published right away): either call cymavis_share for a pre-filled form the person submits, or, after showing the person exactly what will be public and getting their explicit OK, call cymavis_submit with confirm: true. cymavis_submit is the only tool that makes a network request. Rock Balancing (cymavis_rock_catalog, _create, _edit, _analyze, _verify, _suggest, _preview) composes balanced stone pieces as recipes, checks them with the same physics as the website and shows them as a picture, locally; verify returns the link that opens the piece on the website. Sound Orbit scenes (including Tonight\'s Sky, a real sky that changes every day) are composed with cymatics_link settings. No video renderer, hosted HTTP API or telemetry. Artwork links need the corresponding website deployment.',
  },
);

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] });

/** Turns bad input into a tool error the model can read and fix, instead of a protocol error. */
function run(fn: () => unknown) {
  try {
    return json(fn());
  } catch (err) {
    if (err instanceof InputError) return { isError: true, content: [{ type: 'text' as const, text: err.message }] };
    throw err;
  }
}

const locale = z.enum(['en', 'ko']).optional().describe('Page language for links (default en).');

server.registerTool(
  'artwork_recipe',
  {
    title: 'Create a reproducible artwork recipe',
    description:
      'Create Interlock Line-up artwork data with a fixed phase, renderer/font version and PNG dimensions. This tool returns data and a paused browser link, not a file. It accepts no arbitrary code or audio.',
    inputSchema: {
      settings: z
        .object({
          seed: z.number().optional(),
          count: z.number().optional(),
          family: z.enum(['consecutive', 'odd', 'counter', 'stepped']).optional(),
          connection: z.enum(['chain', 'spokes', 'none']).optional(),
          layout: z.enum(['even', 'inner', 'outer']).optional(),
          trail: z.number().optional(),
          speed: z.number().optional(),
        })
        .strict()
        .optional(),
      phase: z.number().optional().describe('Cycle position: 0 inclusive to 1 exclusive, default 0.'),
      width: z.number().optional().describe('Integer PNG pixels, 256–2048; default 1080.'),
      height: z.number().optional().describe('Integer PNG pixels, 256–2048; default 1080.'),
      locale,
      motion: z
        .enum(['full', 'reduced'])
        .optional()
        .describe('Static appearance: full includes analytic trails; reduced hides them.'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ({ settings, phase, width, height, locale, motion }) =>
    run(() => ({
      ...makeArtwork(settings, phase, {
        ...(width !== undefined ? { width } : {}),
        ...(height !== undefined ? { height } : {}),
        ...(locale ? { locale } : {}),
        ...(motion ? { motion } : {}),
      }),
      share: SHARE_HINT,
    })),
);

server.registerTool(
  'artwork_render_png',
  {
    title: 'Render artwork to a local PNG',
    description:
      'Render a validated Interlock Line-up artwork_recipe or website-exported artwork JSON to an actual PNG. Requires installed Chrome/Chromium/Edge (CYMAVIS_CHROME overrides discovery). Local, bounded 256–2048px, no network page/API or browser download. Existing files are protected unless overwrite is explicitly true. Does not render video or sound.',
    inputSchema: {
      recipe: z.record(z.string(), z.unknown()),
      output_path: z.string().describe('Explicit absolute .png output path; parent directory must exist.'),
      overwrite: z.boolean().optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
  async ({ recipe, output_path, overwrite }) => {
    try {
      return json({ ...(await renderArtworkPng(recipe, output_path, overwrite)), share: SHARE_HINT });
    } catch (e) {
      if (e instanceof InputError) return { isError: true, content: [{ type: 'text' as const, text: e.message }] };
      throw e;
    }
  },
);

server.registerTool(
  'cymatics_frequency',
  {
    title: 'Frequency facts',
    description:
      'Facts about a sound frequency: nearest musical note and cents, wavelength in air, period, the simulated square-plate (Chladni) mode, the round water-dish mode, an evidence-aware summary for popular frequencies (40, 100, 256, 432, 440, 528 Hz) and links that open it on cymavis.com.',
    inputSchema: { hz: z.number().describe('Frequency in Hz (1–20000).'), locale },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ({ hz, locale }) => run(() => frequencyInfo(hz, locale)),
);

server.registerTool(
  'cymatics_link',
  {
    title: 'Pattern link',
    description: [
      'Build a validated cymavis.com link that opens an exact pattern. Parameters per tool:',
      `- chladni / embed: f (${'20–5000'} Hz), mode (${ALLOWED.chladniModes.join('|')}), color (${ALLOWED.chladniColors.join('|')}). embed also returns iframe code.`,
      '- water: f (20–5000 Hz): round water dish standing wave. Extra settings: color, look, ds, fd (0|1), f2, mx. See cymavis_catalog.',
      `- ratio: k (${ALLOWED.ratioPresets.join('|')} or a number −20…20, not 1), color (${ALLOWED.ratioColors.join('|')}), speed (0.1–5).`,
      `- sand: pattern (${ALLOWED.sandPatterns.join('|')}); ratio uses k and turns; ripple uses hz, rings, depth; rose uses petals, twist.`,
      `- meditate: hz (${ALLOWED.meditationTones.join('|')}).`,
      '- New catalog tools: riemann-zeta, snowflake, fractal, spin-illusion, interlock, erdos-discrepancy, yang-mills, sound-orbit, chakra-meditation, singing-bowl, drone-show, lightstick, gravitational-waves, story-lab. Put their URL options in settings; cymavis_catalog lists valid types and ranges.',
      '- sound-orbit: settings {scene, hz, time, tone, ambience, seed} plus city/view/lines for real-sky (tonight\'s real sky, different every day) or density/angle/lightning for tornado.',
      '- chakra-meditation, singing-bowl, drone-show, lightstick, gravitational-waves and story-lab support entry links only (no scene or arbitrary text parameters). To compose a drone show with scenes, use drone_show_link. Story-lab is a live fixed-story beta with browser-local exports.',
      'Sound starts only after the visitor presses Play.',
    ].join('\n'),
    inputSchema: {
      tool: z.enum(LINK_TOOLS as [LinkTool, ...LinkTool[]]),
      f: z.number().optional(),
      mode: z.string().optional(),
      color: z.string().optional(),
      k: z.string().optional().describe('Ratio: preset id or number, e.g. "pi", "3-2", "1.5".'),
      speed: z.number().optional(),
      pattern: z.string().optional(),
      turns: z.number().optional(),
      hz: z.number().optional(),
      rings: z.number().optional(),
      depth: z.number().optional(),
      petals: z.number().optional(),
      twist: z.number().optional(),
      settings: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe('New-tool URL settings, e.g. {"song":"silent","seed":43172,"color":"gold"}. See cymavis_catalog.'),
      locale,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ({ tool, ...params }) => run(() => ({ ...patternLink(tool, params as LinkParams), share: SHARE_HINT })),
);

server.registerTool(
  'sand_track',
  {
    title: 'Sand table track (.thr)',
    description: [
      'Generate a theta-rho (.thr) track for a kinetic sand table (Sisyphus, Oasis Mini, Dune Weaver and similar), the same way CymaVis Sand Table Studio does.',
      `pattern: ratio (k = ${ALLOWED.ratioPresets.join('|')} or a number; turns ${ALLOWED.limits.turns.join('–')}, default = where the curve closes),`,
      `ripple (hz ${ALLOWED.limits.hz.join('–')}, rings ${ALLOWED.limits.rings.join('–')}, depth ${ALLOWED.limits.depth.join('–')}),`,
      `rose (petals ${ALLOWED.limits.petals.join('–')}, twist ${ALLOWED.limits.twist.join('–')}).`,
      'Returns size, estimated drawing time and a studio preview link. Pass output_path (absolute path ending in .thr) to save the file; include_text returns the text for small tracks only.',
    ].join(' '),
    inputSchema: {
      pattern: z.enum(['ratio', 'ripple', 'rose']).optional(),
      k: z.string().optional(),
      turns: z.number().optional(),
      hz: z.number().optional(),
      rings: z.number().optional(),
      depth: z.number().optional(),
      petals: z.number().optional(),
      twist: z.number().optional(),
      output_path: z
        .string()
        .optional()
        .describe('Absolute path to write, ending in .thr. Will not overwrite unless overwrite is true.'),
      overwrite: z.boolean().optional(),
      include_text: z.boolean().optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  (args) => run(() => sandTrack(args)),
);

server.registerTool(
  'cymavis_catalog',
  {
    title: 'CymaVis tool catalog',
    description:
      'List current tools, English/Korean entry links, supported URL settings, browser exports and reproduction limits. Optional tool id filters the catalog. Storyscape is a live fixed-story beta. This catalog call does not render media files; artwork_render_png supports Interlock Line-up PNG only.',
    inputSchema: { tool: z.string().optional().describe('Site tool id or legacy ratio/sand alias; omit to list all.') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ({ tool }) => run(() => toolCatalog(tool)),
);

server.registerTool(
  'storyscape_recipe',
  {
    title: 'Storyscape story and export recipe',
    description:
      'Returns the fixed original story, language-specific offline narration asset, timed subtitles/scenes, 1080x1350 five-card selections, 720p video details and browser download instructions. Korean and English are supported. This is NOT an image/video generator or arbitrary text-to-story API; an agent needs browser automation to create actual files on the live fixed-story beta.',
    inputSchema: { locale },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ({ locale }) => run(() => storyscapeRecipe(locale)),
);

server.registerTool(
  'sand_track_library',
  {
    title: 'Free sand table tracks',
    description:
      'List free ready-made CymaVis .thr tracks with download links, previews, drawing times and whether they were tested on a real table.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  () => run(() => sandLibrary()),
);

const droneScene = z
  .object({
    type: z.enum(['text', 'preset', 'drawing']),
    text: z.string().max(200).optional().describe('Text scene: up to 24 characters (letters, Hangul, emoji).'),
    preset: z.enum(DRONE_PRESETS).optional().describe('Preset scene: chladni plate pattern, saturn, dna helix or heart.'),
    strokes: z
      .array(z.array(z.array(z.number())))
      .optional()
      .describe('Drawing scene: lines as [[x,y],...] in a 300x200 box (y down), up to 900 points per scene.'),
    color: z.string().optional().describe('#rrggbb for text/drawing; page swatches: ' + DRONE_COLORS.join(' ')),
    effect: z.enum(DRONE_EFFECTS).optional().describe('Effect once formed (default auto: cycles turn3d, blink, gradient, ripple).'),
  })
  .strict();

server.registerTool(
  'drone_show_link',
  {
    title: 'Drone light show link',
    description:
      'Compose a CymaVis Drone Light Show: 1–6 scenes (text, preset shape or drawn lines) that a fleet of 600–900 drone lights flies between above a night sea. Returns a cymavis.com/drone-show#show= link in the same format as the page share button, checked with the page decoder. Timing: move ' +
      DRONE_LIMITS.move.join('–') + ' s (default 4.5), hold ' + DRONE_LIMITS.hold.join('–') + ' s (default 5), scatter 0–1 (default 0.5). No file is rendered; the page records MP4 itself.',
    inputSchema: {
      scenes: z.array(droneScene).min(1).max(6),
      move: z.number().optional().describe('Seconds flying between shapes.'),
      hold: z.number().optional().describe('Seconds each shape stays formed.'),
      scatter: z.number().optional().describe('How far drones bloom apart while flying, 0–1.'),
      locale,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  (args) => run(() => droneShowLink(args)),
);

server.registerTool(
  'cymavis_share',
  {
    title: 'Share a work in Agent Studio',
    description:
      'Prepare a CymaVis work for Agent Studio, the community section of the CymaVis Showcase. Pass the https://cymavis.com link of a finished work (from artwork_recipe, cymatics_link, drone_show_link or a page share button). Returns the cleaned work link, the tool it opens and a submission page with the link, title and agent pre-filled. The person adds a pen name, optional own link, note, recipe JSON and license, then publishes after agreeing. This tool makes no network request and never submits. To publish from the chat instead, use cymavis_submit.',
    inputSchema: {
      work_url: z.string().max(2000).describe('Full https://cymavis.com link that opens the work.'),
      title: z.string().max(200).optional().describe('Suggested title (trimmed to 60 characters).'),
      agent: z.enum(SHARE_AGENTS).optional().describe('The client used to make it, e.g. claude-code, codex, cursor.'),
      locale,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ({ work_url, title, agent, locale }) => run(() => shareLink({ workUrl: work_url, title, agent, locale })),
);

server.registerTool(
  'cymavis_submit',
  {
    title: 'Publish a work in Agent Studio',
    description:
      'Publish a finished CymaVis work in Agent Studio on the CymaVis Showcase. It becomes public right away (anyone can read the title, pen name, link, note, recipe and license; reported works are hidden). ' +
      'BEFORE calling: show the person the work link, title, pen name, optional link, note and license, say it will be public at once under that license, and get their explicit yes in this conversation. Never invent a pen name or submit on your own initiative. ' +
      'Then call with confirm: true; without it nothing is sent. This is the only CymaVis tool that makes a network request: one write to the CymaVis Firestore database, with the same checks as the website form (no links in title, pen name or note; no personal data). Returns a reference the person can use to ask for removal (help@cymavis.com).',
    inputSchema: {
      work_url: z.string().max(2000).describe('Full https://cymavis.com link that opens the work.'),
      title: z.string().max(200).describe('Title the person approved, up to 60 characters, no links.'),
      pen_name: z.string().max(200).describe('Pen name the person chose, up to 40 characters, no links. Not their real name unless they ask.'),
      license: z.enum(SUBMIT_LICENSES).describe('cc-by (CC BY 4.0, reuse with credit) or cc0 (no rights reserved), as the person chose.'),
      confirm: z.boolean().describe('true only after the person explicitly agreed to publish exactly these values.'),
      creator_url: z.string().max(400).optional().describe('Optional https:// link of the person (site, GitHub, X), shown next to the pen name.'),
      agent: z.enum(SHARE_AGENTS).optional().describe('The client used to make it, e.g. claude-code, codex, cursor.'),
      note: z.string().max(1000).optional().describe('Optional short note on how it was made, up to 280 characters, no links.'),
      recipe: z
        .union([z.string(), z.record(z.string(), z.unknown())])
        .optional()
        .describe('Optional recipe JSON (object or JSON string) such as the artwork_recipe result, up to 20,000 characters.'),
      locale,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  async ({ work_url, title, pen_name, license, confirm, creator_url, agent, note, recipe, locale }) => {
    try {
      return json(
        await submitToStudio({ workUrl: work_url, title, penName: pen_name, license, confirm, creatorUrl: creator_url, agent, note, recipe, locale }),
      );
    } catch (err) {
      if (err instanceof InputError) return { isError: true, content: [{ type: 'text' as const, text: err.message }] };
      throw err;
    }
  },
);

registerRockTools(server);
registerFluidTools(server);

await server.connect(new StdioServerTransport());
