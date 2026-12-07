// Riemann zeta function on and near the critical line, and the prime staircase as a sum of waves.
// Pure functions, no DOM: shared by the canvas, the page text and scripts/check-zeta.mjs.

export const ZETA_T_MAX = 100;
export const ZETA_T_STEP = 0.02;
/** Range of x in scene 2 */
export const PRIME_X_MIN = 1.5;
export const PRIME_X_MAX = 60;
export const SIGMA_MIN = 0.3;
export const SIGMA_MAX = 0.9;

// Borwein's alternating series. The error grows with t, so TERMS is sized for t <= ZETA_T_MAX.
const TERMS = 140;
const WEIGHTS = (() => {
  const partial: number[] = [];
  let term = 1 / TERMS;
  let sum = 0;
  for (let i = 0; i <= TERMS; i++) {
    sum += term;
    partial.push(sum);
    term *= (4 * (TERMS + i) * (TERMS - i)) / ((2 * i + 1) * (2 * i + 2));
  }
  return Array.from({ length: TERMS }, (_, k) => (k % 2 ? -1 : 1) * (1 - partial[k] / sum));
})();

/** Turns the alternating sum into zeta: divide by 1 - 2^(1-s). */
function finish(re: number, im: number, sigma: number, t: number): [number, number] {
  const m = Math.pow(2, 1 - sigma);
  const a = t * Math.LN2;
  const dr = 1 - m * Math.cos(a);
  const di = m * Math.sin(a);
  const q = dr * dr + di * di;
  return [(re * dr + im * di) / q, (im * dr - re * di) / q];
}

export function zeta(sigma: number, t: number): [number, number] {
  let re = 0;
  let im = 0;
  for (let k = 0; k < TERMS; k++) {
    const c = WEIGHTS[k] * Math.pow(k + 1, -sigma);
    const a = t * Math.log(k + 1);
    re += c * Math.cos(a);
    im -= c * Math.sin(a);
  }
  return finish(re, im, sigma, t);
}

/**
 * zeta(sigma + it) for t = 0, step, 2*step ... as [re, im, re, im ...].
 * Rotates every term by a fixed angle per step instead of calling sin/cos, so a slider can redraw live.
 */
export function zetaCurve(sigma: number, tMax = ZETA_T_MAX, step = ZETA_T_STEP): Float64Array {
  const count = Math.round(tMax / step) + 1;
  const out = new Float64Array(count * 2);
  const re = new Float64Array(TERMS);
  const im = new Float64Array(TERMS);
  const cos = new Float64Array(TERMS);
  const sin = new Float64Array(TERMS);
  for (let k = 0; k < TERMS; k++) {
    re[k] = WEIGHTS[k] * Math.pow(k + 1, -sigma);
    cos[k] = Math.cos(step * Math.log(k + 1));
    sin[k] = -Math.sin(step * Math.log(k + 1));
  }
  for (let i = 0; i < count; i++) {
    let sr = 0;
    let si = 0;
    for (let k = 0; k < TERMS; k++) {
      sr += re[k];
      si += im[k];
      const next = re[k] * cos[k] - im[k] * sin[k];
      im[k] = re[k] * sin[k] + im[k] * cos[k];
      re[k] = next;
    }
    const [x, y] = finish(sr, si, sigma, i * step);
    out[2 * i] = x;
    out[2 * i + 1] = y;
  }
  return out;
}

/** Sound of the curve: |zeta| raises both pitch (110 to 440 Hz) and loudness, so a zero is silence. */
export function zetaTone(magnitude: number): { hz: number; gain: number } {
  const v = Math.min(1, magnitude / 3);
  return { hz: 110 * Math.pow(2, 2 * v), gain: 0.5 * v };
}

/** Chebyshev psi(x): the staircase that rises by log p at every prime power p^k. */
export function chebyshevPsi(x: number): number {
  let sum = 0;
  for (let p = 2; p <= x; p++) {
    let prime = true;
    for (let q = 2; q * q <= p; q++) if (p % q === 0) { prime = false; break; }
    if (prime) for (let v = p; v <= x; v *= p) sum += Math.log(p);
  }
  return sum;
}

/** Every jump of the staircase up to max: [x, height], at primes and prime powers. */
export function psiSteps(max: number): [number, number][] {
  const steps: [number, number][] = [];
  for (let x = 2; x <= max; x++) {
    const jump = chebyshevPsi(x) - chebyshevPsi(x - 1);
    if (jump > 1e-9) steps.push([x, jump]);
  }
  return steps;
}

/** The smooth part of the explicit formula, before any wave is added. */
export function psiTrend(x: number): number {
  return x - Math.log(2 * Math.PI) - 0.5 * Math.log(1 - 1 / (x * x));
}

/** The wave that a zero at beta + i*g (with its conjugate) adds. Its size grows like x^beta. */
export function zeroWave(x: number, g: number, beta = 0.5): number {
  const a = g * Math.log(x);
  return (-2 * Math.pow(x, beta) * (beta * Math.cos(a) + g * Math.sin(a))) / (beta * beta + g * g);
}

/** Zeros off the line would come in mirrored pairs, beta and 1 - beta. An imaginary example. */
export function offLinePair(x: number, g: number, beta = 0.8): number {
  return zeroWave(x, g, beta) + zeroWave(x, g, 1 - beta);
}

/** Trend plus the first `waves` waves (a fraction fades the last one in), as drawn and heard in scene 2. */
export function waveSum(x: number, waves: number, zeros: readonly number[], offLine = false): number {
  let sum = psiTrend(x);
  for (let k = offLine ? 2 : 0; k < Math.min(zeros.length, Math.ceil(waves)); k++) {
    sum += Math.min(1, waves - k) * zeroWave(x, zeros[k]);
  }
  return offLine ? sum + offLinePair(x, (zeros[0] + zeros[1]) / 2) : sum;
}

/** Scene 2 chord: each zero becomes a tone at 8 Hz per unit of t, quieter like its wave. */
export const CHORD_VOICES = 24;
export function chordVoice(zero: number, first: number): { hz: number; gain: number } {
  return { hz: zero * 8, gain: (0.3 * first) / zero };
}
export function chordLevel(count: number): number {
  return 1 / Math.sqrt(1 + count * 0.18);
}

/** Scene 2 tracing tone: above the trend is higher, below is lower (110 to 440 Hz). */
export function traceTone(deviation: number): { hz: number; gain: number } {
  const d = Math.max(-1, Math.min(1, deviation / 3));
  return { hz: 220 * Math.pow(2, d), gain: 0.15 + 0.28 * Math.abs(d) };
}

/** The explicit formula with the given zeros: the trend plus one wave per zero. */
export function psiFromZeros(x: number, zeros: readonly number[]): number {
  return zeros.reduce((sum, g) => sum + zeroWave(x, g), psiTrend(x));
}
