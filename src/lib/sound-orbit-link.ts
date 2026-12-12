// Sound Orbit links: /sound-orbit?scene=tornado&hz=174&lightning=1. The scene, tone, mix and scene options travel in the
// link; the page opens them paused and silent. The overall volume is never in a link: it stays the listener's own.
// Tonight's Sky has no date in its link, so it is a different sky every day.
import { SKY_PLACES, type SkyView } from './sky/real-sky';
import { ORBIT_FREQUENCY_MAX, ORBIT_FREQUENCY_MIN } from './sound-orbit-frequency';
import { VISIBLE_ORBIT_SCENE_IDS, type OrbitSceneId } from './sound-orbit-scenes';

/** One table for the page, the MCP catalog and the link builder. `only`: the single scene an option belongs to. */
export const ORBIT_LINK_PARAMS = [
  { name: 'scene', values: VISIBLE_ORBIT_SCENE_IDS, about: "Scene. real-sky is Tonight's Sky: the real sky of the day the link is opened" },
  { name: 'hz', min: ORBIT_FREQUENCY_MIN, max: ORBIT_FREQUENCY_MAX, integer: true, about: 'Quiet tone in Hz; it also shapes the picture of most scenes' },
  { name: 'time', values: [60, 180, 0], about: 'Session length in seconds (0 = endless)' },
  { name: 'tone', min: 0, max: 1, about: 'Tone level in the mix' },
  { name: 'ambience', min: 0, max: 1, about: 'Ambience level in the mix' },
  { name: 'seed', min: 0, max: 4294967295, integer: true, about: 'Visual seed (layout of stars, embers, glass)' },
  { name: 'city', values: SKY_PLACES.map((p) => p.id), only: 'real-sky', about: "real-sky only: whose sky. Leave out for the visitor's own nearest city" },
  { name: 'view', values: ['pole', 'equator'], only: 'real-sky', about: 'real-sky only: pole = circles around the pole, equator = toward the Moon and planets' },
  { name: 'lines', values: [1, 0], only: 'real-sky', about: 'real-sky only: constellation lines on/off' },
  { name: 'density', min: 0.5, max: 1.5, only: 'tornado', about: 'tornado only: cloud density' },
  { name: 'angle', values: ['front', 'oblique'], only: 'tornado', about: 'tornado only: viewpoint' },
  { name: 'lightning', values: [0, 1], only: 'tornado', about: 'tornado only: occasional soft lightning' },
] as const satisfies readonly {
  name: string; about: string; values?: readonly (string | number)[]; min?: number; max?: number; integer?: boolean; only?: OrbitSceneId;
}[];

export interface OrbitLink {
  scene: OrbitSceneId;
  hz?: number;
  time?: 60 | 180 | 0;
  tone?: number;
  ambience?: number;
  seed?: number;
  city?: string;
  view?: SkyView;
  lines?: 0 | 1;
  density?: number;
  angle?: 'front' | 'oblique';
  lightning?: 0 | 1;
}

/** The link's settings, or null when there is no scene or any setting is not one the page offers. Other parameters (utm) are ignored. */
export function orbitFromQuery(query: string): OrbitLink | null {
  const q = new URLSearchParams(query);
  const out: Record<string, string | number> = {};
  for (const p of ORBIT_LINK_PARAMS) {
    const raw = q.get(p.name);
    if (raw === null) continue;
    if ('only' in p && p.only !== q.get('scene')) return null;
    if ('values' in p) {
      const value = (p.values as readonly (string | number)[]).find((v) => String(v) === raw);
      if (value === undefined) return null;
      out[p.name] = value;
    } else {
      const value = Number(raw);
      if (!/^\d+(\.\d+)?$/.test(raw) || value < p.min || value > p.max || ('integer' in p && !Number.isInteger(value))) return null;
      out[p.name] = value;
    }
  }
  return out.scene ? (out as unknown as OrbitLink) : null;
}

export function orbitLink(link: OrbitLink, locale: 'en' | 'ko') {
  const q = new URLSearchParams();
  for (const p of ORBIT_LINK_PARAMS) {
    const value = link[p.name as keyof OrbitLink];
    if (value === undefined || ('only' in p && p.only !== link.scene)) continue;
    q.set(p.name, String(typeof value === 'number' ? Math.round(value * 100) / 100 : value));
  }
  return `https://cymavis.com${locale === 'ko' ? '/ko' : ''}/sound-orbit?${q}`;
}
