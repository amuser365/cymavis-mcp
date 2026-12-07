/**
 * Interlocking rings: each ring turns r times per cycle. A ring ticks when its key block passes the slot
 * at the top. Whole-number ratios all meet in the slot once per cycle (the lock), and their ticks are a
 * polyrhythm whose ratios are the same as the chord the rings sing (pitch ∝ r). An irrational ratio never
 * meets again.
 */

export const PHI = (1 + Math.sqrt(5)) / 2;

export interface InterlockSet {
  id: string;
  ratios: number[];
  /** seconds per cycle at speed ×1 */
  cycle: number;
  label: { en: string; ko: string };
  interval: { en: string; ko: string };
}

export const INTERLOCK_SETS: InterlockSet[] = [
  { id: '3-2', ratios: [2, 3], cycle: 3, label: { en: '3 : 2', ko: '3 : 2' }, interval: { en: 'perfect fifth', ko: '완전5도' } },
  { id: '4-3', ratios: [3, 4], cycle: 3.2, label: { en: '4 : 3', ko: '4 : 3' }, interval: { en: 'perfect fourth', ko: '완전4도' } },
  { id: '4-5-6', ratios: [4, 5, 6], cycle: 4.5, label: { en: '4 : 5 : 6', ko: '4 : 5 : 6' }, interval: { en: 'major chord', ko: '장3화음' } },
  { id: '2-6', ratios: [2, 3, 4, 5, 6], cycle: 5, label: { en: '2 … 6', ko: '2 … 6' }, interval: { en: 'harmonic series', ko: '배음렬' } },
  { id: '9-8', ratios: [8, 9], cycle: 7, label: { en: '9 : 8', ko: '9 : 8' }, interval: { en: 'whole tone', ko: '온음' } },
  { id: 'phi', ratios: [1, PHI], cycle: 2.6, label: { en: 'φ : 1', ko: 'φ : 1' }, interval: { en: 'golden ratio, never locks', ko: '황금비, 맞물리지 않음' } },
];

export const isWhole = (set: InterlockSet) => set.ratios.every((r) => Number.isInteger(r));

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export interface Tick {
  /** time in cycles */
  at: number;
  /** indexes of the rings that pass the slot together */
  rings: number[];
  /** every ring at once */
  lock: boolean;
}

/** Ticks with a < at ≤ b, in order, rings meeting at the same instant grouped together */
export function ticksBetween(set: InterlockSet, a: number, b: number): Tick[] {
  const whole = isWhole(set);
  const map = new Map<string, Tick>();
  set.ratios.forEach((r, ring) => {
    const first = Math.floor(a * r) + 1;
    const last = Math.floor(b * r);
    for (let j = first; j <= last; j++) {
      let key: string;
      if (whole) {
        const g = gcd(j, r);
        key = `${j / g}/${r / g}`;
      } else {
        key = (j / r).toFixed(9);
      }
      const tick = map.get(key);
      if (tick) tick.rings.push(ring);
      else map.set(key, { at: j / r, rings: [ring], lock: false });
    }
  });
  const out = [...map.values()].sort((x, y) => x.at - y.at);
  for (const t of out) t.lock = t.rings.length === set.ratios.length && set.ratios.length > 1;
  return out;
}

/** Each ring's pitch: the lowest ring on G3, the others in the same ratio */
export function ringPitches(set: InterlockSet, root = 196): number[] {
  const low = Math.min(...set.ratios);
  return set.ratios.map((r) => (root * r) / low);
}
