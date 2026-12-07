// Sand table tracks in the theta-rho format (.thr): one "theta rho" pair per line.
// theta is an accumulated angle in radians (not wrapped to 0–2π), rho is 0 at the center
// and 1 at the edge, and x = rho·sin(theta), y = rho·cos(theta) — the same convention as
// the open-source Sandify exporter. Machines interpolate linearly between pairs in polar
// space, so tracks are sampled densely and the preview draws these exact points.
import { convergents, parseRatio } from '@/lib/ratio-curve';

export type SandPattern = 'ratio' | 'ripple' | 'rose';
export const SAND_PATTERNS: SandPattern[] = ['ratio', 'ripple', 'rose'];

export interface SandParams {
  pattern: SandPattern;
  /** ratio: second circle speed, as a preset id (pi, 3-2 …) or a number */
  k: string;
  turns: number;
  /** ripple: the tone that sets the number of lobes */
  hz: number;
  rings: number;
  depth: number;
  /** rose */
  petals: number;
  twist: number;
}

export const DEFAULT_SAND_PARAMS: SandParams = {
  pattern: 'ratio',
  k: 'pi',
  turns: 60,
  hz: 440,
  rings: 24,
  depth: 0.35,
  petals: 7,
  twist: 0.04,
};

export const LIMITS = {
  turns: [2, 120],
  hz: [110, 1760],
  rings: [4, 40],
  depth: [0.05, 0.8],
  petals: [2, 24],
  twist: [0, 0.2],
} as const;

const MAX_POINTS = 24000;
const TAU = Math.PI * 2;

export type ThetaRho = [theta: number, rho: number];

export function ratioValue(k: string): number {
  return parseRatio(k)?.value ?? Math.PI;
}

/** Turns until the ratio curve closes exactly, or null when it never does within the slider range. */
export function closureTurns(k: number): number | null {
  const exact = convergents(k, LIMITS.turns[1], 9).find((c) => c.error < 1e-9 && c.q >= 1);
  return exact ? exact.q : null;
}

/** One lobe for every 44 Hz (440 Hz → 10). An artistic mapping, not a physical law. */
export function rippleLobes(hz: number): number {
  return Math.max(2, Math.round(hz / 44));
}

function fromXY(sample: (i: number) => [number, number], steps: number): ThetaRho[] {
  const out: ThetaRho[] = [];
  let theta = 0;
  let prevRaw: number | null = null;
  for (let i = 0; i <= steps; i++) {
    const [x, y] = sample(i);
    const rho = Math.min(1, Math.hypot(x, y));
    if (rho > 1e-5) {
      const raw = Math.atan2(x, y);
      if (prevRaw !== null) {
        let d = raw - prevRaw;
        if (d > Math.PI) d -= TAU;
        else if (d < -Math.PI) d += TAU;
        theta += d;
      }
      prevRaw = raw;
    }
    out.push([theta, rho]);
  }
  return out;
}

/** Tracks start and end on the center or the edge, so one can follow another on a table. */
export function endOnCenterOrEdge(track: ThetaRho[]): ThetaRho[] {
  const [theta, rho] = track[track.length - 1];
  const target = rho < 0.5 ? 0 : 1;
  const steps = Math.ceil(Math.abs(target - rho) * 50);
  for (let i = 1; i <= steps; i++) track.push([theta, rho + ((target - rho) * i) / steps]);
  track[track.length - 1][1] = target;
  return track;
}

export function generateTrack(p: SandParams): ThetaRho[] {
  if (p.pattern === 'ratio') {
    const k = ratioValue(p.k);
    const steps = Math.min(MAX_POINTS, Math.ceil(p.turns * Math.max(96, 120 * (1 + Math.abs(k)))));
    return endOnCenterOrEdge(
      fromXY((i) => {
        const t = (i / steps) * p.turns * TAU;
        return [(Math.cos(t) + Math.cos(k * t)) / 2, (Math.sin(t) + Math.sin(k * t)) / 2];
      }, steps),
    );
  }
  if (p.pattern === 'ripple') {
    const n = rippleLobes(p.hz);
    const steps = Math.min(MAX_POINTS, p.rings * Math.max(180, n * 16));
    return endOnCenterOrEdge(
      fromXY((i) => {
        const u = i / steps;
        const a = u * p.rings * TAU;
        const r = u * (1 - p.depth * (0.5 - 0.5 * Math.cos(n * a)));
        return [r * Math.sin(a), r * Math.cos(a)];
      }, steps),
    );
  }
  const f = p.petals + p.twist;
  const roseTurns = 20;
  const steps = Math.min(MAX_POINTS, roseTurns * Math.max(180, p.petals * 32));
  return endOnCenterOrEdge(
    fromXY((i) => {
      const a = (i / steps) * roseTurns * TAU;
      const r = Math.abs(Math.cos((f * a) / 2));
      return [r * Math.sin(a), r * Math.cos(a)];
    }, steps),
  );
}

/** Path length in table radii, following the same polar points a table receives. */
export function trackLength(track: ThetaRho[]): number {
  let total = 0;
  for (let i = 1; i < track.length; i++) {
    const [ta, ra] = track[i - 1];
    const [tb, rb] = track[i];
    total += Math.hypot(rb * Math.sin(tb) - ra * Math.sin(ta), rb * Math.cos(tb) - ra * Math.cos(ta));
  }
  return total;
}

/**
 * Speed of the preview ball in table radii per second: 22 : 7 drawn in 40 s. Every drawing used to take 40 s,
 * so the ball of a long track flew (the 60-turn pi curve moved at 15).
 */
export const BALL_SPEED = 1.77;
const SHORTEST_DRAWING = 40;

/** Seconds to draw a track of this length: at least 40, and never faster than the ball above. */
export function drawingSeconds(length: number): number {
  return Math.max(SHORTEST_DRAWING, length / BALL_SPEED);
}

// One measurement: the app showed about 2 h 3 min for a 1,143-radii track on a Sisyphus table
// with the speed slider near 85%. A rough guide, since tables and speed settings differ.
const RADII_PER_MINUTE = 1143 / 123;

/** Rough run time on a real table, in whole minutes. */
export function estimateTableMinutes(track: ThetaRho[]): number {
  return Math.max(1, Math.round(trackLength(track) / RADII_PER_MINUTE));
}

export function trackToThr(track: ThetaRho[], comment: string[]): string {
  const lines = comment.map((c) => `# ${c}`);
  for (const [theta, rho] of track) lines.push(`${theta.toFixed(5)} ${rho.toFixed(5)}`);
  return `${lines.join('\n')}\n`;
}

export function sandQuery(p: SandParams): string {
  const q = new URLSearchParams({ p: p.pattern });
  if (p.pattern === 'ratio') {
    q.set('k', p.k);
    q.set('turns', String(p.turns));
  } else if (p.pattern === 'ripple') {
    q.set('hz', String(p.hz));
    q.set('rings', String(p.rings));
    q.set('depth', String(p.depth));
  } else {
    q.set('petals', String(p.petals));
    q.set('twist', String(p.twist));
  }
  return q.toString();
}

export function sandSlug(p: SandParams): string {
  if (p.pattern === 'ratio') return `ratio-${p.k}-${p.turns}turns`;
  if (p.pattern === 'ripple') return `ripple-${p.hz}hz`;
  return `rose-${p.petals}`;
}

function clampParam(raw: string | null, [min, max]: readonly [number, number]): number | undefined {
  if (raw === null) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
}

/** Read a shared link, ignoring anything invalid. */
export function parseSandParams(search: string): SandParams {
  const q = new URLSearchParams(search);
  const out: SandParams = { ...DEFAULT_SAND_PARAMS };
  const pattern = q.get('p') as SandPattern | null;
  if (pattern && SAND_PATTERNS.includes(pattern)) out.pattern = pattern;
  const k = q.get('k');
  if (k && parseRatio(k)) {
    out.k = k;
    const q0 = closureTurns(ratioValue(k));
    if (q0) out.turns = q0;
  }
  const turns = clampParam(q.get('turns'), LIMITS.turns);
  if (turns !== undefined) out.turns = Math.round(turns);
  const hz = clampParam(q.get('hz'), LIMITS.hz);
  if (hz !== undefined) out.hz = Math.round(hz);
  const rings = clampParam(q.get('rings'), LIMITS.rings);
  if (rings !== undefined) out.rings = Math.round(rings);
  const depth = clampParam(q.get('depth'), LIMITS.depth);
  if (depth !== undefined) out.depth = depth;
  const petals = clampParam(q.get('petals'), LIMITS.petals);
  if (petals !== undefined) out.petals = Math.round(petals);
  const twist = clampParam(q.get('twist'), LIMITS.twist);
  if (twist !== undefined) out.twist = twist;
  return out;
}


/** Preview cap: very large tracks are thinned for drawing only (the original file is kept as is). */
export const THR_PREVIEW_MAX_POINTS = 200_000;
/** Refuse files that are clearly not tracks before reading them into memory. */
export const THR_MAX_BYTES = 20 * 1024 * 1024;

export interface ParsedThr {
  /** Points to preview (thinned if the file is very large). */
  track: ThetaRho[];
  /** Points in the file. */
  points: number;
  /** Non-empty, non-comment lines that were not a "theta rho" pair. */
  skipped: number;
  /** Some rho values were outside 0–1 and were clamped for the preview. */
  clamped: boolean;
  /** The preview uses every n-th point. */
  thinned: boolean;
}

/**
 * Reads a theta-rho track (Sandify, Sisyphus, Dune Weaver …): one "theta rho" pair per line,
 * separated by spaces, tabs or a comma; "#" or "//" lines are comments. Returns null when the
 * text holds fewer than two valid points.
 */
export function parseThr(text: string): ParsedThr | null {
  const all: ThetaRho[] = [];
  let skipped = 0;
  let clamped = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const parts = line.split(/[\s,]+/);
    const theta = Number(parts[0]);
    const rho = Number(parts[1]);
    if (parts.length < 2 || !Number.isFinite(theta) || !Number.isFinite(rho)) {
      skipped++;
      continue;
    }
    if (rho < 0 || rho > 1) clamped = true;
    all.push([theta, Math.min(1, Math.max(0, rho))]);
  }
  if (all.length < 2) return null;
  const step = Math.ceil(all.length / THR_PREVIEW_MAX_POINTS);
  const track = step > 1 ? all.filter((_, index) => index % step === 0 || index === all.length - 1) : all;
  return { track, points: all.length, skipped, clamped, thinned: step > 1 };
}
