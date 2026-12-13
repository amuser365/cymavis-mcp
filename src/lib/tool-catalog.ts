// Shared by the static JSON catalog and the offline npm MCP. No browser or network calls.
import { COLOR_MODES } from './share';
import { CAROL_IDS } from './carols';
import { CLASSIC_IDS } from './classics';
import { DIVE_COUNT, FRACTAL_PALETTES } from './fractal';
import { SPIN_COLORS, SPIN_SHAPES } from './spin-illusion';
import { INTERLOCK_SETS } from './interlock';
import { LINEUP_CONNECTIONS, LINEUP_FAMILIES, LINEUP_LAYOUTS } from './interlock-lineup';
import { artworkFromQuery } from './artwork-recipe';
import { SIGMA_MIN, SIGMA_MAX, ZETA_T_MAX } from './zeta';
import { ORBIT_LINK_PARAMS } from './sound-orbit-link';
import { DISH_SCALE_MIN, DISH_SCALE_MAX } from './cymatics/dish-modes';

export const CATALOG_VERSION = '2026-12-12.2';
export interface CatalogParam {
  name: string;
  type: 'number' | 'integer' | 'enum';
  min?: number;
  max?: number;
  values?: readonly (string | number)[];
  description: string;
}
export interface CatalogEntry {
  id: string;
  name: string;
  params: readonly CatalogParam[];
  exports: readonly string[];
  reproduction: string;
  exampleQuery?: string;
  experimental?: boolean;
}
const num = (name: string, min: number, max: number, description: string, integer = false): CatalogParam => ({
  name,
  type: integer ? 'integer' : 'number',
  min,
  max,
  description,
});
const choice = (name: string, values: readonly (string | number)[], description: string): CatalogParam => ({
  name,
  type: 'enum',
  values,
  description,
});
const color = choice('color', COLOR_MODES, 'Color theme');
export const CATALOG_EXTENSIONS: readonly CatalogEntry[] = [
  {
    id: 'water',
    name: '3D Water Surface',
    params: [
      num('f', 20, 5000, 'Tone frequency in Hz', true),
      color,
      choice('look', ['dark', 'light'], 'Lighting'),
      num('ds', DISH_SCALE_MIN, DISH_SCALE_MAX, 'Dish size scale'),
      choice('fd', [0, 1], 'Faraday mode on/off'),
      num('f2', 20, 5000, 'Second tone frequency in Hz', true),
      num('mx', 0, 100, 'Second tone mix percent', true),
    ],
    exports: ['png'],
    reproduction: 'Restores tone and view settings, not an identical recorded performance.',
    exampleQuery: 'f=528&color=gold&look=light&ds=1.2&fd=1&f2=440&mx=35',
  },
  {
    id: 'riemann-zeta',
    name: 'Riemann Zeta Visualizer',
    params: [
      choice('scene', ['curve', 'primes', 'spiral'], 'Visualization scene'),
      num('t', 0, ZETA_T_MAX, 'curve: t position'),
      num('sigma', SIGMA_MIN, SIGMA_MAX, 'curve: real part'),
      num('n', 0, 100, 'primes: wave count', true),
      num('u', 0, 60, 'spiral: animation second'),
      color,
    ],
    exports: ['png', 'browser-video'],
    reproduction: 'Restores the selected scene and its supported position parameters.',
    exampleQuery: 'scene=curve&t=35&sigma=0.6&color=gold',
  },
  {
    id: 'snowflake',
    name: 'Snowflake Music Box',
    params: [
      choice('song', CAROL_IDS, 'Built-in song (uploaded audio and microphone are not URL inputs)'),
      num('seed', 1, 999999999, 'Snow crystal seed', true),
      color,
    ],
    exports: ['png', 'browser-video'],
    reproduction: 'Restores the song and seed; growing the crystal still takes time.',
    exampleQuery: 'song=silent&seed=43172&color=gold',
  },
  {
    id: 'fractal',
    name: 'Infinite Fractal',
    params: [
      num('dive', 0, DIVE_COUNT - 1, 'Journey index', true),
      choice('color', FRACTAL_PALETTES, 'Fractal palette'),
      choice('music', CLASSIC_IDS, 'Built-in music'),
    ],
    exports: ['png', 'browser-video'],
    reproduction: 'Restores journey and music choices, not an arbitrary zoom timestamp.',
    exampleQuery: 'dive=2&color=ember&music=canon',
  },
  {
    id: 'spin-illusion',
    name: 'Spin Illusion',
    params: [
      num('shape', 0, SPIN_SHAPES.length - 1, 'Sphere pattern index', true),
      choice('color', SPIN_COLORS, 'Grain color'),
      num('speed', 0.05, 0.6, 'Rotation speed'),
    ],
    exports: ['png', 'browser-video'],
    reproduction: 'Restores settings; grain positions are not a saved state.',
    exampleQuery: 'shape=2&color=rose&speed=0.12',
  },
  {
    id: 'interlock',
    name: 'Interlock',
    params: [
      choice(
        'scene',
        ['rings', 'lineup'],
        'Rotating-dot Line-up (default), or Rings; legacy set/speed links open Rings',
      ),
      choice(
        'set',
        INTERLOCK_SETS.map((item) => item.id),
        'Integer ratio set',
      ),
      num('speed', -2, 4, 'log2 speed exponent: 0 = 1x, 1 = 2x, -1 = 0.5x; Line-up clamps to -2..2'),
      choice('v', [1], 'Line-up recipe algorithm version'),
      num('seed', 1, 4294967295, 'Line-up starting phase, target ray and palette seed', true),
      num('count', 4, 24, 'Line-up dot count', true),
      choice('family', LINEUP_FAMILIES, 'Line-up integer rotation structure'),
      choice('connection', LINEUP_CONNECTIONS, 'Line-up connecting lines'),
      choice('layout', LINEUP_LAYOUTS, 'Line-up radius spacing'),
      num('trail', 0, 1, 'Line-up trail length'),
      choice('av', [1], 'Artwork link version; requires all Line-up and artwork fields'),
      num('phase', 0, 1, 'Artwork cycle position, strictly less than 1'),
      num('width', 256, 2048, 'Artwork pixel width', true),
      num('height', 256, 2048, 'Artwork pixel height', true),
      choice('lang', ['en', 'ko'], 'Artwork caption language'),
      choice('motion', ['full', 'reduced'], 'Artwork trail appearance'),
    ],
    exports: ['png', 'browser-video'],
    reproduction:
      'Rings restores set and speed. Legacy Line-up links restore settings at the start. Complete av=1 artwork links restore a fixed phase, dimensions, captions and trails, paused and silent. Browser versions can differ in rasterization.',
  },
  {
    id: 'erdos-discrepancy',
    name: 'Erdos Discrepancy',
    params: [choice('mode', ['play', 'mult', 'base3'], 'Interaction mode'), choice('c', [1, 2], 'Discrepancy bound')],
    exports: ['png', 'browser-video'],
    reproduction: 'Restores mode and bound, not the user-created sequence.',
    exampleQuery: 'mode=base3&c=2',
  },
  {
    id: 'yang-mills',
    name: 'Yang-Mills Lattice',
    params: [num('beta', 2, 4.5, 'Lattice coupling')],
    exports: ['png'],
    reproduction: 'Starts a new stochastic lattice; beta does not restore a final field.',
    exampleQuery: 'beta=3.2',
  },
  {
    id: 'sound-orbit',
    name: 'Sound Orbit',
    params: ORBIT_LINK_PARAMS.map((p) => ('values' in p ? choice(p.name, p.values, p.about) : num(p.name, p.min, p.max, p.about, 'integer' in p))),
    exports: ['png'],
    reproduction:
      "Opens the scene, tone, mix and seed paused and silent; the visitor presses play and the finished long-exposure picture differs a little each time. scene real-sky (Tonight's Sky) shows the real sky of the day it is opened. Overall volume is not a link setting. settings needs scene.",
    exampleQuery: 'scene=tornado&hz=174&angle=front&lightning=1',
  },
  {
    id: 'chakra-meditation',
    name: 'Chakra Meditation',
    params: [],
    exports: [],
    reproduction: 'Entry link only. Select the session in the browser; not a health treatment.',
  },
  {
    id: 'singing-bowl',
    name: 'Singing Bowl',
    params: [],
    exports: [],
    reproduction: 'Entry link only. Interact with the bowl in the browser.',
  },
  {
    id: 'drone-show',
    name: 'Drone Light Show Maker',
    params: [],
    exports: ['browser-video'],
    reproduction:
      'Entry link only. Words, emoji, drawings and preset shapes are arranged in the browser; its share button makes a #show= link that reopens the same show (photos are never included). The MCP tool drone_show_link builds the same link from text, presets and drawn lines; cymavis_share accepts it.',
  },
  {
    id: 'fluid-lab',
    name: 'Fluid Lab',
    params: [],
    exports: ['png'],
    reproduction:
      'Entry link only as URL settings. A whole work (two inks and up to 24 timed strokes in a computed 2D flow) travels in a #flow= link, built by the MCP tool cymavis_fluid_compose or the page’s copy-link button. Fine detail differs a little between devices.',
  },
  {
    id: 'lightstick',
    name: 'Lightstick Studio',
    params: [],
    exports: ['png'],
    reproduction: 'Entry link only. The message and colors are set in the browser and are not URL settings.',
  },
  {
    id: 'gravitational-waves',
    name: 'Wave Studio and Gravitational Waves',
    params: [],
    exports: ['png'],
    reproduction:
      'Entry link only. Wave Studio (a synthetic chirp of sound and light) and the GW150914 observation view are tuned in the browser. Normalized, audible renderings; not raw strain.',
  },
  {
    id: 'story-lab',
    name: 'Storyscape Listening Study',
    params: [],
    experimental: true,
    exports: ['png', 'cards-png', 'cards-zip', 'browser-video'],
    reproduction:
      'Fixed original story with language-specific narration and timeline, available on the website. Does not accept arbitrary stories. Card and video export run in the browser.',
  },
];

/** Strictly validates settings that the target page actually reads. */
export function catalogQuery(id: string, settings: Record<string, string | number> = {}) {
  const tool = CATALOG_EXTENSIONS.find((item) => item.id === id);
  if (!tool) throw new Error(`Unknown catalog tool: ${id}`);
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(settings)) {
    const rule = tool.params.find((param) => param.name === name);
    if (!rule) throw new Error(`${id} does not support URL setting ${name}.`);
    if (rule.type === 'enum') {
      if (!rule.values?.includes(value)) throw new Error(`${name} must be one of: ${rule.values?.join(', ')}.`);
    } else if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < rule.min! ||
      value > rule.max! ||
      (rule.type === 'integer' && !Number.isInteger(value))
    ) {
      throw new Error(
        `${name} must be ${rule.type === 'integer' ? 'an integer' : 'a number'} between ${rule.min} and ${rule.max}.`,
      );
    }
    query.set(name, String(value));
  }
  if (id === 'riemann-zeta') {
    const scene = settings.scene ?? 'curve';
    const irrelevant = scene === 'curve' ? ['n', 'u'] : scene === 'primes' ? ['t', 'sigma', 'u'] : ['t', 'sigma', 'n'];
    if (irrelevant.some((name) => settings[name] !== undefined))
      throw new Error(`Settings do not belong to zeta scene ${scene}.`);
  }
  if (id === 'sound-orbit' && query.size) {
    if (settings.scene === undefined) throw new Error('Sound Orbit settings need a scene.');
    const stray = ORBIT_LINK_PARAMS.find((p) => 'only' in p && p.only !== settings.scene && settings[p.name] !== undefined);
    if (stray) throw new Error(`${stray.name} does not belong to Sound Orbit scene ${settings.scene}.`);
  }
  if (id === 'interlock') {
    const scene = settings.scene ?? (settings.set !== undefined || settings.speed !== undefined ? 'rings' : 'lineup');
    const artworkFields = ['av', 'phase', 'width', 'height', 'lang', 'motion'];
    const irrelevant =
      scene === 'lineup'
        ? ['set']
        : ['v', 'seed', 'count', 'family', 'connection', 'layout', 'trail', ...artworkFields];
    if (irrelevant.some((name) => settings[name] !== undefined))
      throw new Error(`Settings do not belong to Interlock scene ${scene}.`);
    if (scene === 'lineup' && typeof settings.speed === 'number' && settings.speed > 2)
      throw new Error('Line-up speed must be between -2 and 2.');
    if (artworkFields.some((name) => settings[name] !== undefined)) {
      if (settings.av !== 1) throw new Error('Artwork fields require av=1 and a complete artwork link.');
      artworkFromQuery(query);
    }
  }
  return query.toString();
}
