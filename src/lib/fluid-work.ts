// Fluid Lab works: a whole flow in the address, /fluid-lab#flow=<code>. A work is a starting flow, the page's own
// settings and a score: up to 24 strokes, each pushing ink along a line or curve at a set model time. The part after #
// never reaches a server. The same score gives the same flow on one device; another grid size or GPU differs a little.
import { hasLink } from './agent-studio';
import { FLUID_DT, fluidSettings, type FluidPreset, type FluidPush, type FluidSettings } from './fluid-lab';

export const FLUID_WORK_LIMITS = {
  title: 60, strokes: 24, seconds: 40, strokeSeconds: [0.1, 20], width: [0.02, 0.1], force: [0, 4], dye: [0, 3],
} as const;
export const FLUID_PRESETS = ['still', 'streams', 'meeting', 'turn'] as const satisfies readonly FluidPreset[];

/** Positions are 0–1 on the square, x right and y up. No force comes from a stroke that stays in one place. */
export interface FluidStroke {
  at: number;
  seconds: number;
  from: [number, number];
  to: [number, number];
  /** Optional control point: the stroke bends towards it. */
  via?: [number, number];
  ink: 0 | 1;
  width: number;
  force: number;
  dye: number;
}
export interface FluidWork {
  title: string;
  start: FluidPreset;
  settings: FluidSettings;
  strokes: FluidStroke[];
  /** Model second of the picture the maker chose. */
  picture: number;
}

const pair = (a: FluidStroke, u: number): [number, number, number, number] => {
  const c = a.via ?? [(a.from[0] + a.to[0]) / 2, (a.from[1] + a.to[1]) / 2];
  const at = (k: 0 | 1) => (1 - u) ** 2 * a.from[k] + 2 * u * (1 - u) * c[k] + u * u * a.to[k];
  const slope = (k: 0 | 1) => 2 * (1 - u) * (c[k] - a.from[k]) + 2 * u * (a.to[k] - c[k]);
  return [at(0), at(1), slope(0), slope(1)];
};

/** The pushes of every stroke that is on at this model time (one fixed step). */
export function fluidScore(strokes: readonly FluidStroke[], time: number): FluidPush[] {
  return strokes.flatMap((s) => {
    const u = (time - s.at) / s.seconds;
    if (u < 0 || u >= 1) return [];
    const [x, y, vx, vy] = pair(s, u);
    const speed = Math.hypot(vx, vy);
    const push = speed > 1e-6 ? (s.force * FLUID_DT * 0.9) / speed : 0;
    return [{ x, y, dx: vx * push, dy: vy * push, radius: s.width, colour: s.ink, dye: 1.8 * FLUID_DT * s.dye }];
  });
}

type Row = (number | null)[];
const int = (v: unknown, lo: number, hi: number, unit: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo * unit - 1e-6 || v > hi * unit + 1e-6) throw new Error('number');
  return v / unit;
};
const L = FLUID_WORK_LIMITS;
const b64 = (text: string) => {
  let bin = '';
  new TextEncoder().encode(text).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const cleanTitle = (t: unknown) => {
  const v = typeof t === 'string' ? t.trim().slice(0, L.title) : '';
  return hasLink(v) || /[\u0000-\u001f\u007f]/.test(v) ? '' : v;
};

/** Values are whole steps of a fixed grid, so a link comes back exactly. */
export function encodeFluidWork(w: FluidWork): string {
  const s = w.settings, r = Math.round;
  const colours = s.palette === 'custom' ? s.colours.map((c) => c.slice(1)) : s.palette;
  return b64(JSON.stringify([
    1, w.title, FLUID_PRESETS.indexOf(w.start as (typeof FLUID_PRESETS)[number]),
    [r(s.viscosity * 1e5), r(s.force * 10), r(s.radius * 1e3), r(s.trail), r(s.ink * 10), r(s.exposure * 10)],
    colours, s.look === 'silk' ? 1 : 0, s.supply ? 1 : 0, r(w.picture * 10),
    w.strokes.map((k): Row => [
      r(k.at * 10), r(k.seconds * 10), r(k.from[0] * 100), r(k.from[1] * 100), r(k.to[0] * 100), r(k.to[1] * 100),
      k.ink, r(k.width * 1e3), r(k.force * 10), r(k.dye * 10), ...(k.via ? [r(k.via[0] * 100), r(k.via[1] * 100)] : []),
    ]),
  ]));
}

/** Reads a code strictly. Null for anything that is not a whole, valid work. */
export function decodeFluidWork(code: string): FluidWork | null {
  try {
    if (code.length > 6000) return null;
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const d = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(d) || d.length !== 9 || d[0] !== 1 || !Array.isArray(d[3]) || d[3].length !== 6) return null;
    const [, title, start, n, colours, silk, supply, picture, rows] = d;
    if (![0, 1].includes(silk) || ![0, 1].includes(supply) || !Array.isArray(rows) || rows.length > L.strokes) return null;
    const custom = Array.isArray(colours);
    if (custom ? colours.length !== 2 || !colours.every((c: unknown) => typeof c === 'string' && /^[0-9a-f]{6}$/.test(c)) : !['lagoon', 'ember', 'iris'].includes(colours)) return null;
    const settings = fluidSettings({
      viscosity: int(n[0], 0, 0.003, 1e5), force: int(n[1], 0.2, 2, 10), radius: int(n[2], 0.02, 0.1, 1e3),
      trail: int(n[3], 2, 40, 1), ink: int(n[4], 0.5, 3, 10), exposure: int(n[5], 0.5, 2.5, 10),
      ...(custom ? { palette: 'custom' as const, colours: colours.map((c: string) => `#${c}`) as [string, string] } : { palette: colours }),
      look: silk ? 'silk' : 'glow', supply: supply === 1,
    });
    const strokes = rows.map((k: unknown): FluidStroke => {
      if (!Array.isArray(k) || (k.length !== 10 && k.length !== 12)) throw new Error('stroke');
      const p = (i: number): [number, number] => [int(k[i], 0, 1, 100), int(k[i + 1], 0, 1, 100)];
      return {
        at: int(k[0], 0, L.seconds, 10), seconds: int(k[1], ...L.strokeSeconds, 10), from: p(2), to: p(4),
        ...(k.length === 12 ? { via: p(10) } : {}),
        ink: int(k[6], 0, 1, 1) as 0 | 1, width: int(k[7], ...L.width, 1e3), force: int(k[8], ...L.force, 10), dye: int(k[9], ...L.dye, 10),
      };
    });
    const preset = FLUID_PRESETS[int(start, 0, FLUID_PRESETS.length - 1, 1)];
    return { title: cleanTitle(title), start: preset, settings, strokes, picture: int(picture, 0, L.seconds, 10) };
  } catch {
    return null;
  }
}

export const fluidWorkInHash = (hash: string): string | null => /^#flow=(.*)$/.exec(hash)?.[1] ?? null;
export const fluidWorkLink = (w: FluidWork, locale: 'en' | 'ko' = 'en') =>
  `https://cymavis.com${locale === 'ko' ? '/ko' : ''}/fluid-lab#flow=${encodeFluidWork(w)}`;
