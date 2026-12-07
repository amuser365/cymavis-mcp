/** Versioned, analytic Line-up recipes. No frame history or random drawing state. */
export const LINEUP_VERSION = 1;
export const LINEUP_STORAGE_KEY = 'cymavis-interlock-lineup-v1';
export const LINEUP_FAMILIES = ['consecutive', 'odd', 'counter', 'stepped'] as const;
export const LINEUP_CONNECTIONS = ['chain', 'spokes', 'none'] as const;
export const LINEUP_LAYOUTS = ['even', 'inner', 'outer'] as const;
export interface LineupRecipe {
  version: 1;
  seed: number;
  count: number;
  family: (typeof LINEUP_FAMILIES)[number];
  connection: (typeof LINEUP_CONNECTIONS)[number];
  layout: (typeof LINEUP_LAYOUTS)[number];
  trail: number;
  speed: number; // log2 multiplier, as in the original Interlock URL
}
export const DEFAULT_LINEUP: LineupRecipe = {
  version: 1,
  seed: 365,
  count: 12,
  family: 'consecutive',
  connection: 'chain',
  layout: 'even',
  trail: 0.4,
  speed: 0,
};
const bounded = (v: unknown, fallback: number, min: number, max: number, integer = false) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  const n = Math.max(min, Math.min(max, v));
  return integer ? Math.round(n) : Math.round(n * 100) / 100;
};
const choice = <T extends string>(v: unknown, values: readonly T[], fallback: T): T =>
  values.includes(v as T) ? (v as T) : fallback;

export function normalizeLineup(input: Partial<LineupRecipe>): LineupRecipe {
  return {
    version: 1,
    seed: bounded(input.seed, DEFAULT_LINEUP.seed, 1, 0xffffffff, true),
    count: bounded(input.count, DEFAULT_LINEUP.count, 4, 24, true),
    family: choice(input.family, LINEUP_FAMILIES, DEFAULT_LINEUP.family),
    connection: choice(input.connection, LINEUP_CONNECTIONS, DEFAULT_LINEUP.connection),
    layout: choice(input.layout, LINEUP_LAYOUTS, DEFAULT_LINEUP.layout),
    trail: bounded(input.trail, DEFAULT_LINEUP.trail, 0, 1),
    speed: bounded(input.speed, DEFAULT_LINEUP.speed, -2, 2),
  };
}
export function lineupQuery(input: LineupRecipe): string {
  const r = normalizeLineup(input);
  return new URLSearchParams({
    scene: 'lineup',
    v: String(r.version),
    seed: String(r.seed),
    count: String(r.count),
    family: r.family,
    connection: r.connection,
    layout: r.layout,
    trail: String(r.trail),
    speed: String(r.speed),
  }).toString();
}
export function readLineupQuery(q: URLSearchParams): LineupRecipe {
  // Unknown algorithms must not silently acquire the meaning of the current version.
  if (q.has('v') && q.get('v') !== '1') return { ...DEFAULT_LINEUP };
  const number = (key: string) => (q.has(key) && q.get(key)?.trim() ? Number(q.get(key)) : undefined);
  return normalizeLineup({
    seed: number('seed'),
    count: number('count'),
    speed: number('speed'),
    trail: number('trail'),
    family: q.get('family') as LineupRecipe['family'],
    connection: q.get('connection') as LineupRecipe['connection'],
    layout: q.get('layout') as LineupRecipe['layout'],
  });
}
export function hashLineup(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0 || 1;
}
export function localLineupDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function varyLineup(seed: number): LineupRecipe {
  const h = hashLineup(`lineup-v1-${seed}`);
  return normalizeLineup({
    seed,
    count: 6 + (h % 19),
    family: LINEUP_FAMILIES[(h >>> 5) % 4],
    connection: LINEUP_CONNECTIONS[(h >>> 9) % 2],
    layout: LINEUP_LAYOUTS[(h >>> 12) % 3],
    trail: 0.2 + (h % 7) / 10,
    speed: 0,
  });
}
export const dailyLineup = (date = localLineupDate()) => varyLineup(hashLineup(`cymavis-lineup-v1-${date}`));
function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}
export function lineupModel(r: LineupRecipe) {
  const rates = Array.from({ length: r.count }, (_, i) =>
    r.family === 'odd'
      ? 2 * i + 1
      : r.family === 'counter'
        ? (i % 2 ? -1 : 1) * (i + 1)
        : r.family === 'stepped'
          ? i + 1 + Math.floor(i / 3)
          : i + 1,
  );
  const divisor = rates.slice(1).reduce((d, k) => gcd(d, k - rates[0]), 0);
  const period = 1 / divisor; // Same direction, not necessarily the original target ray.
  const goal = period * (0.45 + (hashLineup(`goal-${r.seed}`) % 3000) / 10000);
  const target = (hashLineup(`angle-${r.seed}`) / 0x100000000) * Math.PI * 2 - Math.PI;
  return { rates, period, goal, target, cycleSeconds: 40 };
}
export type LineupModel = ReturnType<typeof lineupModel>;
export function lineupAngles(model: LineupModel, q: number): number[] {
  // Reduce time before multiplying for stable long sessions.
  const t = (((q - model.goal) % 1) + 1) % 1;
  return model.rates.map((k) => model.target + Math.PI * 2 * ((k * t) % 1));
}
export function lineupConcentration(angles: number[]): number {
  return Math.min(
    1,
    Math.hypot(
      angles.reduce((n, a) => n + Math.cos(a), 0),
      angles.reduce((n, a) => n + Math.sin(a), 0),
    ) / angles.length,
  );
}
/** The next strictly future common-direction event; opposite rays do not count. */
export function nextLineup(model: LineupModel, q: number): number {
  return model.goal + (Math.floor((q - model.goal) / model.period + 1e-9) + 1) * model.period;
}
export function lineupEventsBetween(model: LineupModel, a: number, b: number): number[] {
  if (b <= a) return [];
  const events: number[] = [];
  for (let t = nextLineup(model, a); t <= b + 1e-10 && events.length < 128; t += model.period) events.push(t);
  return events;
}
/** Only the inner three dots sound. Dense outer patterns cannot multiply the audio load. */
export function lineupBeatsBetween(model: LineupModel, a: number, b: number): { at: number; voice: number }[] {
  if (b <= a) return [];
  const beats: { at: number; voice: number }[] = [];
  model.rates.slice(0, 3).forEach((k, voice) => {
    const rate = Math.abs(k);
    for (
      let j = Math.floor((a - model.goal) * rate + 1e-9) + 1;
      j <= Math.floor((b - model.goal) * rate + 1e-9) && beats.length < 256;
      j++
    ) {
      beats.push({ at: model.goal + j / rate, voice });
    }
  });
  return beats.sort((x, y) => x.at - y.at);
}
export interface SavedLineup {
  id: string;
  savedAt: string;
  recipe: LineupRecipe;
}
export function readSavedLineups(raw: string | null): SavedLineup[] {
  try {
    const items: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(items)) return [];
    return items
      .filter(
        (x): x is SavedLineup =>
          !!x &&
          typeof x === 'object' &&
          typeof x.id === 'string' &&
          typeof x.savedAt === 'string' &&
          x.recipe?.version === 1,
      )
      .slice(0, 6)
      .map((x) => ({ id: x.id, savedAt: x.savedAt, recipe: normalizeLineup(x.recipe) }));
  } catch {
    return [];
  }
}
