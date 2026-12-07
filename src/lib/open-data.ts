// Open data for AI assistants and developers, served as static JSON under /data/.
// Built from the same constants the tools read, so a link made from these specs always opens.
import { FREQUENCIES, frequencyFacts, frequencySlug, comparePartner } from '@/content/frequencies';
import { SAND_TRACKS } from '@/content/sand-tracks';
import { SITE_URL } from '@/lib/site-url';
import { TUNING_MODES, COLOR_MODES, MIN_FREQ, MAX_FREQ, patternQuery } from '@/lib/share';
import { RATIO_PRESETS, MIN_RATIO, MAX_RATIO } from '@/lib/ratio-curve';
import { SIGMA_MAX, SIGMA_MIN, ZETA_T_MAX } from '@/lib/zeta';
import {
  LIMITS,
  SAND_PATTERNS,
  DEFAULT_SAND_PARAMS,
  estimateTableMinutes,
  generateTrack,
  parseSandParams,
} from '@/lib/sand-table';
import { MEDITATION_TONES } from '@/lib/meditation-session';
import { DISH_MIN_FREQ, DISH_MAX_FREQ } from '@/lib/cymatics/dish-modes';
import { CATALOG_EXTENSIONS, CATALOG_VERSION } from '@/lib/tool-catalog';

export const DATA_SCHEMA_VERSION = 1;
// Bump by hand when the content changes; a build-time clock would change on every deploy.
export const DATA_UPDATED = '2026-12-07';

const ATTRIBUTION = {
  license: 'Free to read, quote and link. Please credit "CymaVis (cymavis.com)" and link to the page you used.',
  attribution: 'CymaVis — https://cymavis.com',
};

const meta = (title: string, description: string) => ({
  schema: DATA_SCHEMA_VERSION,
  title,
  description,
  updated: DATA_UPDATED,
  ...ATTRIBUTION,
  docs: `${SITE_URL}/llms.txt`,
});

const inRange = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi;

export function frequenciesData() {
  return {
    ...meta(
      'CymaVis frequency notes',
      'Popular cymatics frequencies with their musical note, wavelength, simulated plate mode, an evidence-aware summary and ready-to-open links.',
    ),
    items: FREQUENCIES.map((f) => {
      const facts = frequencyFacts(f.hz);
      const partner = comparePartner(f.hz);
      const slug = frequencySlug(f.hz);
      return {
        hz: f.hz,
        tagline: f.tagline,
        summary: f.summary,
        note: facts.note,
        noteHz: facts.noteHz,
        centsFromNote: facts.cents,
        wavelengthCm: facts.wavelengthCm,
        periodMs: facts.periodMs,
        squarePlateMode: facts.chladniMode,
        compareWith: { hz: partner.hz, note: partner.note },
        suggested: { mode: f.mode, color: f.color },
        links: {
          page: `${SITE_URL}/frequency/${slug}`,
          pageKo: `${SITE_URL}/ko/frequency/${slug}`,
          chladni: `${SITE_URL}/chladni?${patternQuery({ frequency: f.hz, mode: f.mode, color: f.color })}`,
          embed: `${SITE_URL}/embed?${patternQuery({ frequency: f.hz, mode: f.mode, color: f.color })}`,
          water: `${SITE_URL}/water?f=${f.hz}`,
          ...(MEDITATION_TONES.includes(f.hz) && { meditate: `${SITE_URL}/meditate?hz=${f.hz}` }),
          ...(inRange(f.hz, LIMITS.hz) && { sandTableRipple: `${SITE_URL}/sand-table?p=ripple&hz=${f.hz}` }),
        },
      };
    }),
  };
}

export function toolsData() {
  return {
    ...meta(
      'CymaVis link recipes',
      'Supported URL settings and browser exports. Reproduction notes distinguish restored settings from a saved performance. Storyscape offers a fixed story with browser-local card and video exports.',
    ),
    localePrefix: 'Add /ko before any path for the Korean page, e.g. /ko/chladni?f=528.',
    catalogVersion: CATALOG_VERSION,
    tools: withCatalogEntries([
      {
        id: 'chladni',
        name: 'Chladni Plate Simulator',
        url: `${SITE_URL}/chladni`,
        params: [
          { name: 'f', type: 'integer', min: MIN_FREQ, max: MAX_FREQ, description: 'Tone frequency in Hz' },
          { name: 'mode', type: 'enum', values: TUNING_MODES, description: 'Pattern mode' },
          { name: 'color', type: 'enum', values: COLOR_MODES, description: 'Color theme' },
        ],
        example: `${SITE_URL}/chladni?f=432&mode=polar&color=cyan`,
        note: 'The tone starts after the visitor presses play (browsers block autoplay).',
      },
      {
        id: 'embed',
        name: 'Embeddable Chladni widget (iframe)',
        url: `${SITE_URL}/embed`,
        params: 'Same as chladni',
        example: `<iframe src="${SITE_URL}/embed?f=528&mode=lissajous&color=fire" width="640" height="560" style="border:0" title="CymaVis cymatics simulator" loading="lazy"></iframe>`,
      },
      {
        id: 'ratio-visualizer',
        name: 'Ratio Visualizer (z(θ) = e^(iθ) + e^(ikθ))',
        url: `${SITE_URL}/ratio-visualizer`,
        params: [
          {
            name: 'k',
            type: 'preset id or number',
            values: RATIO_PRESETS.map((p) => p.id),
            min: MIN_RATIO,
            max: MAX_RATIO,
            description: 'Ratio: a preset id, or any number in range except 1',
          },
          { name: 'color', type: 'enum', values: COLOR_MODES, description: 'Color theme' },
          { name: 'speed', type: 'number', min: 0.1, max: 5, description: 'Drawing speed' },
        ],
        presets: RATIO_PRESETS.map((p) => ({ id: p.id, label: p.label, note: p.note })),
        example: `${SITE_URL}/ratio-visualizer?k=355-113&color=gold`,
      },
      {
        id: 'riemann-zeta',
        name: 'Riemann Zeta Visualizer (path of ζ(σ + it))',
        url: `${SITE_URL}/riemann-zeta`,
        params: [
          {
            name: 'scene',
            type: 'enum',
            values: ['curve', 'primes', 'spiral'],
            default: 'curve',
            description:
              'curve: path of zeta; primes: the prime staircase built from waves; spiral: the sieve wound into the polar prime spiral',
          },
          {
            name: 'u',
            type: 'number',
            min: 0,
            max: 60,
            description: 'scene=spiral only: second of the animation to show (38: 20 arms, 60: 280 rays)',
          },
          { name: 'n', type: 'integer', min: 0, max: 100, description: 'scene=primes: number of waves (zeros) added' },
          {
            name: 't',
            type: 'number',
            min: 0,
            max: ZETA_T_MAX,
            description: 'Draw the curve from 0 up to this t and pause there',
          },
          {
            name: 'sigma',
            type: 'number',
            min: SIGMA_MIN,
            max: SIGMA_MAX,
            default: 0.5,
            description: 'Real part; 0.5 is the critical line',
          },
          { name: 'color', type: 'enum', values: COLOR_MODES, description: 'Color theme' },
        ],
        example: `${SITE_URL}/riemann-zeta?t=35&color=gold`,
      },
      {
        id: 'sand-table',
        name: 'Sand Table Studio (.thr track generator)',
        url: `${SITE_URL}/sand-table`,
        params: [
          {
            name: 'p',
            type: 'enum',
            values: SAND_PATTERNS,
            default: DEFAULT_SAND_PARAMS.pattern,
            description: 'Pattern family',
          },
          {
            name: 'k',
            type: 'ratio preset id or number',
            default: DEFAULT_SAND_PARAMS.k,
            description: 'p=ratio: the ratio, as in ratio-visualizer',
          },
          {
            name: 'turns',
            type: 'integer',
            min: LIMITS.turns[0],
            max: LIMITS.turns[1],
            description: 'p=ratio: number of turns (defaults to where the curve closes)',
          },
          {
            name: 'hz',
            type: 'number',
            min: LIMITS.hz[0],
            max: LIMITS.hz[1],
            description: 'p=ripple: tone that sets the wave count',
          },
          {
            name: 'rings',
            type: 'integer',
            min: LIMITS.rings[0],
            max: LIMITS.rings[1],
            description: 'p=ripple: spiral rings',
          },
          {
            name: 'depth',
            type: 'number',
            min: LIMITS.depth[0],
            max: LIMITS.depth[1],
            description: 'p=ripple: wave depth',
          },
          {
            name: 'petals',
            type: 'integer',
            min: LIMITS.petals[0],
            max: LIMITS.petals[1],
            description: 'p=rose: petals',
          },
          {
            name: 'twist',
            type: 'number',
            min: LIMITS.twist[0],
            max: LIMITS.twist[1],
            description: 'p=rose: twist per lap',
          },
        ],
        example: `${SITE_URL}/sand-table?p=ripple&hz=528&rings=24&depth=0.35`,
        note: 'The page previews the track and downloads it as a theta-rho .thr file for Sisyphus, Oasis and DIY tables.',
      },
      {
        id: 'meditate',
        name: 'Meditation player',
        url: `${SITE_URL}/meditate`,
        params: [{ name: 'hz', type: 'enum', values: MEDITATION_TONES, description: 'Tone to start with' }],
        example: `${SITE_URL}/meditate?hz=528`,
      },
      {
        id: 'water',
        name: '3D Water Surface (round-dish resonance modes)',
        url: `${SITE_URL}/water`,
        params: [
          {
            name: 'f',
            type: 'integer',
            min: DISH_MIN_FREQ,
            max: DISH_MAX_FREQ,
            description: 'Tone frequency in Hz; picks the dish mode',
          },
        ],
        example: `${SITE_URL}/water?f=528`,
        note: 'Shows the standing-wave mode (m, n) of water in a round dish for the tone.',
      },
    ]),
    data: [`${SITE_URL}/data/frequencies.json`, `${SITE_URL}/data/sand-tracks.json`],
    mcp: {
      package: 'cymavis-mcp',
      npm: 'https://www.npmjs.com/package/cymavis-mcp',
      tools: [
        'cymatics_frequency',
        'cymatics_link',
        'sand_track',
        'sand_track_library',
        'cymavis_catalog',
        'storyscape_recipe',
      ],
      install: {
        claudeCode: 'claude mcp add cymavis -- npx -y cymavis-mcp',
        config: { mcpServers: { cymavis: { command: 'npx', args: ['-y', 'cymavis-mcp'] } } },
      },
      note: 'Runs offline; makes no network requests and collects nothing.',
    },
  };
}

function withCatalogEntries(base: { id: string; [key: string]: unknown }[]) {
  const entry = (tool: (typeof CATALOG_EXTENSIONS)[number]) => ({
    ...tool,
    url: `${SITE_URL}/${tool.id}`,
    example: `${SITE_URL}/${tool.id}${tool.exampleQuery ? `?${tool.exampleQuery}` : ''}`,
    execution: 'Browser interaction and local downloads; not an HTTP rendering API.',
  });
  return [
    ...base.map((tool) => {
      const extension = CATALOG_EXTENSIONS.find((item) => item.id === tool.id);
      return extension ? { ...tool, ...entry(extension) } : tool;
    }),
    ...CATALOG_EXTENSIONS.filter((tool) => !base.some((item) => item.id === tool.id)).map(entry),
  ];
}

export function sandTracksData() {
  return {
    ...meta(
      'CymaVis free sand table tracks',
      'Free theta-rho (.thr) tracks for kinetic sand tables, with previews, estimated run times and whether we have drawn them on a real table.',
    ),
    format:
      'theta-rho (.thr): one "theta rho" pair per line; theta in radians (accumulated), rho 0 = center, 1 = edge.',
    items: SAND_TRACKS.map((t) => ({
      id: t.id,
      title: t.en,
      note: t.noteEn,
      thr: `${SITE_URL}/thr-samples/${t.id}.thr`,
      preview: `${SITE_URL}/thr-samples/${t.id}.webp`,
      ...(t.query && { studio: `${SITE_URL}/sand-table?${t.query}` }),
      estimatedMinutes: t.minutes ?? estimateTableMinutes(generateTrack(parseSandParams(`?${t.query ?? ''}`))),
      testedOnRealTable: t.tested,
    })),
    gallery: `${SITE_URL}/gallery`,
  };
}
