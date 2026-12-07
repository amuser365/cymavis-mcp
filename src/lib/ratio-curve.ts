// z(θ) = e^{iθ} + e^{ikθ}: two circles, the second turning k times as fast.
// Rational k = p/q closes after q turns; irrational k never closes.

export interface RatioPreset {
  id: string;
  label: string;
  value: number;
  note: string;
  noteKo: string;
}

export const RATIO_PRESETS: RatioPreset[] = [
  { id: 'pi', label: 'π', value: Math.PI, note: 'Never closes — nearly closes at 7 and 113 turns', noteKo: '닫히지 않음 — 7바퀴와 113바퀴에서 거의 닫힘' },
  { id: 'phi', label: 'φ', value: (1 + Math.sqrt(5)) / 2, note: 'Golden ratio — the hardest number to approximate', noteKo: '황금비 — 분수로 근사하기 가장 어려운 수' },
  { id: 'e', label: 'e', value: Math.E, note: 'Euler’s number — never closes', noteKo: '오일러 수 — 닫히지 않음' },
  { id: 'sqrt2', label: '√2', value: Math.SQRT2, note: 'Never closes — nearly closes at 5, 12 and 29 turns', noteKo: '닫히지 않음 — 5, 12, 29바퀴에서 거의 닫힘' },
  { id: '3-2', label: '3 : 2', value: 1.5, note: 'Perfect fifth — closes after 2 turns', noteKo: '완전5도 — 2바퀴 뒤 닫힘' },
  { id: '5-4', label: '5 : 4', value: 1.25, note: 'Major third — closes after 4 turns', noteKo: '장3도 — 4바퀴 뒤 닫힘' },
  { id: '22-7', label: '22 : 7', value: 22 / 7, note: 'The classic π approximation — closes after 7 turns', noteKo: '대표적인 π 근삿값 — 7바퀴 뒤 닫힘' },
  { id: '355-113', label: '355 : 113', value: 355 / 113, note: 'A superb π approximation — closes after 113 turns', noteKo: '아주 정확한 π 근삿값 — 113바퀴 뒤 닫힘' },
];

export const MIN_RATIO = -20;
export const MAX_RATIO = 20;

export function presetById(id: string): RatioPreset | undefined {
  return RATIO_PRESETS.find((p) => p.id === id);
}

/** Accepts a preset id (pi, phi, 3-2 …) or a plain number. */
export function parseRatio(raw: string | null): { value: number; presetId?: string } | null {
  if (!raw) return null;
  const preset = presetById(raw);
  if (preset) return { value: preset.value, presetId: preset.id };
  const n = Number(raw);
  if (Number.isFinite(n) && n >= MIN_RATIO && n <= MAX_RATIO && n !== 1) return { value: n };
  return null;
}

export function curvePoint(theta: number, k: number): [number, number] {
  return [Math.cos(theta) + Math.cos(k * theta), Math.sin(theta) + Math.sin(k * theta)];
}

export interface Convergent {
  p: number;
  q: number;
  /** How far the curve is from closing after q turns, relative to the curve size */
  error: number;
}

/**
 * Continued-fraction convergents p/q of k. After q turns of the first circle the
 * second has made ≈ p turns, so the curve (almost) returns to its start.
 */
export function convergents(k: number, maxQ = 100000, limit = 6): Convergent[] {
  const out: Convergent[] = [];
  let [h0, h1] = [1, Math.floor(k)];
  let [k0, k1] = [0, 1];
  let x = k - Math.floor(k);
  for (let i = 0; i < 30 && out.length < limit; i++) {
    if (k1 > 0 && k1 <= maxQ) {
      const error = Math.abs(k * k1 - h1);
      if (!out.length || out[out.length - 1].q !== k1) out.push({ p: h1, q: k1, error });
      if (error < 1e-9) break; // rational: closes exactly
    }
    if (x < 1e-12) break;
    const inv = 1 / x;
    const a = Math.floor(inv);
    x = inv - a;
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxQ) break;
  }
  return out;
}

/** Rotational symmetry of the closed curve for k = p/q (lowest terms). */
export function symmetryOrder(p: number, q: number): number {
  return Math.abs(p - q);
}
