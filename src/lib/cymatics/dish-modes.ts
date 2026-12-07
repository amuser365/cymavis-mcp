// Standing waves on water in a round dish.
// A mode (m, n) has height J_m(k r)·cos(mθ): m = angular symmetry (m-fold), n = rings.
// Water can rise and fall at the wall but cannot flow through it, so the radial slope is
// zero there: k·R must be a zero of J_m′ (Neumann condition).
// Dish ripples at audio frequencies are capillary waves (ω² ∝ k³), so k ∝ f^(2/3):
// doubling the pitch shrinks the spacing by about 1.59×, not 2×.

export const DISH_MIN_FREQ = 20;
export const DISH_MAX_FREQ = 5000;
/** k·R at the lowest frequency; the highest gives about 40× that. */
const BASE_KR = 2.2;
const MAX_M = 24;
const MAX_KR = 95;

/** Bessel function of the first kind, J_m(x) = (1/π)∫₀^π cos(mτ − x sin τ) dτ (trapezoid, spectrally accurate here). */
export function besselJ(m: number, x: number, steps = 256): number {
  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const tau = (Math.PI * i) / steps;
    const w = i === 0 || i === steps ? 0.5 : 1;
    sum += w * Math.cos(m * tau - x * Math.sin(tau));
  }
  return sum / steps;
}

/** J_m′(x) = (J_{m−1}(x) − J_{m+1}(x)) / 2, with J_{−1} = −J_1. */
export function besselJPrime(m: number, x: number): number {
  const below = m === 0 ? -besselJ(1, x) : besselJ(m - 1, x);
  return (below - besselJ(m + 1, x)) / 2;
}

export interface DishMode {
  m: number;
  /** 1 = the first non-trivial zero (for m = 0 the flat x = 0 solution is skipped) */
  n: number;
  /** k·R, a zero of J_m′ */
  kr: number;
}

function findZeros(m: number): DishMode[] {
  const out: DishMode[] = [];
  const step = 0.05;
  // J_m is ~(x/2)^m/m! below x ≈ m, small enough for rounding noise to fake sign changes;
  // the first zero of J_m′ is always above m, so start just below it.
  let x0 = m === 0 ? 0.01 : 0.9 * m;
  let y0 = besselJPrime(m, x0);
  for (let x1 = x0 + step; x1 <= MAX_KR; x1 += step) {
    const y1 = besselJPrime(m, x1);
    if (y0 === 0 || y0 * y1 < 0) {
      let lo = x0;
      let hi = x1;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (besselJPrime(m, lo) * besselJPrime(m, mid) <= 0) hi = mid;
        else lo = mid;
      }
      out.push({ m, n: out.length + 1, kr: (lo + hi) / 2 });
    }
    x0 = x1;
    y0 = y1;
  }
  return out;
}

/** Every mode up to MAX_M and MAX_KR, sorted by k·R. Slow (~1.5 s): used to build and check the table. */
export function computeDishModes(): DishMode[] {
  const all: DishMode[] = [];
  for (let m = 0; m <= MAX_M; m++) all.push(...findZeros(m));
  return all.sort((a, b) => a.kr - b.kr);
}

/** Turn the generated [m, n, k·R] rows (dish-mode-table.ts) into modes. */
export function modesFromTable(rows: readonly (readonly [number, number, number])[]): DishMode[] {
  return rows.map(([m, n, kr]) => ({ m, n, kr }));
}

/** Dish sizes the water page offers, as a multiple of the standard dish. */
export const DISH_SCALE_MIN = 0.6;
export const DISH_SCALE_MAX = 1.6;

/** k·R the frequency asks for, from capillary-wave scaling. */
export function targetKr(frequency: number): number {
  const f = Math.min(DISH_MAX_FREQ, Math.max(DISH_MIN_FREQ, frequency));
  return BASE_KR * (f / DISH_MIN_FREQ) ** (2 / 3);
}

/** Resonances within this fraction of the wanted k·R count as "near" the tone. */
const KR_BAND = 0.08;

/**
 * The dish resonance for a frequency. Many modes sit near the wanted wavelength; high-m ones
 * only ripple at the rim and leave the centre flat, so among the near ones prefer m ≈ k·R/4,
 * which fills the dish with both spokes and rings (like the photographs in cymatics books).
 */
export function modeForFrequency(frequency: number, modes: readonly DishMode[], dishScale = 1): DishMode {
  // A wider dish holds more of the same wavelength: k·R grows with R
  const want = targetKr(frequency) * dishScale;
  let closest = modes[0];
  for (const mode of modes) {
    if (Math.abs(mode.kr - want) < Math.abs(closest.kr - want)) closest = mode;
  }
  const idealM = want / 4;
  let best: DishMode | null = null;
  let bestScore = Infinity;
  for (const mode of modes) {
    const off = Math.abs(mode.kr - want) / want;
    if (off > KR_BAND) continue;
    const score = Math.abs(mode.m - idealM) + off * 10;
    if (score < bestScore) {
      bestScore = score;
      best = mode;
    }
  }
  return best ?? closest;
}

/** J_m(kr·r) for r = 0…1 in `samples` steps, scaled so the largest |value| is 1. */
export function radialProfile(mode: DishMode, samples = 512): Float32Array {
  const out = new Float32Array(samples);
  let peak = 0;
  for (let i = 0; i < samples; i++) {
    const v = besselJ(mode.m, (mode.kr * i) / (samples - 1));
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  if (peak > 0) for (let i = 0; i < samples; i++) out[i] /= peak;
  return out;
}

/** Read ?f= from a /water link, ignoring anything out of range. */
export function parseWaterFrequency(search: string): number | undefined {
  const f = Number(new URLSearchParams(search).get('f'));
  return Number.isFinite(f) && f >= DISH_MIN_FREQ && f <= DISH_MAX_FREQ ? Math.round(f) : undefined;
}
