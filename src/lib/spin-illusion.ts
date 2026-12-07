/**
 * Spin illusion: sand on a vibrating sphere, seen without depth.
 * A sphere vibrating in the mode Y_l^m stays still along its nodal lines (Y = 0); sand gathers there.
 * Drawn in orthographic projection with every grain the same size and brightness, nothing says which
 * side is near, so the spin can be seen either way (kinetic depth effect, bistable perception).
 */

export interface SpinShape {
  l: number;
  m: number;
}

export const SPIN_SHAPES: SpinShape[] = [
  { l: 3, m: 2 },
  { l: 4, m: 3 },
  { l: 5, m: 2 },
  { l: 6, m: 4 },
  { l: 7, m: 5 },
  { l: 8, m: 3 },
  { l: 9, m: 6 },
];

export const SPIN_COLORS = ['white', 'cyan', 'gold', 'rose'] as const;
export type SpinColor = (typeof SPIN_COLORS)[number];
export const SPIN_COLOR_RGB: Record<SpinColor, [number, number, number]> = {
  white: [235, 238, 245],
  cyan: [120, 225, 255],
  gold: [255, 205, 110],
  rose: [255, 140, 175],
};
export const SPIN_COLOR_LABELS: Record<'en' | 'ko', Record<SpinColor, string>> = {
  en: { white: 'White', cyan: 'Cyan', gold: 'Gold', rose: 'Rose' },
  ko: { white: '흰색', cyan: '청록', gold: '금색', rose: '장미' },
};

/** Associated Legendre P_l^m(x), sign dropped (only |Y| and its zeros matter here) */
export function legendre(l: number, m: number, x: number): number {
  let pmm = 1;
  const s = Math.sqrt(Math.max(0, 1 - x * x));
  for (let i = 1; i <= m; i++) pmm *= (2 * i - 1) * s;
  if (l === m) return pmm;
  let pmm1 = x * (2 * m + 1) * pmm;
  for (let ll = m + 2; ll <= l; ll++) {
    const p = (x * (2 * ll - 1) * pmm1 - (ll + m - 1) * pmm) / (ll - m);
    pmm = pmm1;
    pmm1 = p;
  }
  return pmm1;
}

/** Real spherical harmonic shape (unnormalised) at polar cos θ and azimuth φ */
export function harmonic(shape: SpinShape, cosTheta: number, phi: number): number {
  return legendre(shape.l, shape.m, cosTheta) * Math.cos(shape.m * phi);
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pattern's pole leans this far toward the viewer, so the spin always shows */
const POLE_TILT = 0.62;

/**
 * Grains on the sphere, packed as x, y, z (unit sphere, y up), gathered near the nodal lines of the shape.
 * Rejection sampling: a grain at a point stays with probability exp(−(Y/σ)²), σ a small share of max |Y|.
 */
export function sandGrains(shape: SpinShape, count: number, seed = 1): Float32Array {
  const rand = mulberry32(seed * 7919 + shape.l * 131 + shape.m);
  // Largest |Y| on a coarse grid
  let max = 0;
  for (let i = 0; i <= 90; i++) {
    const c = -1 + (2 * i) / 90;
    for (let j = 0; j < 90; j++) max = Math.max(max, Math.abs(harmonic(shape, c, (j / 90) * Math.PI * 2)));
  }
  const sigma = 0.055 * max;
  const out = new Float32Array(count * 3);
  const ct = Math.cos(POLE_TILT), st = Math.sin(POLE_TILT);
  let n = 0;
  let guard = 0;
  while (n < count && guard++ < count * 400) {
    const c = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const y = harmonic(shape, c, phi) / sigma;
    if (rand() > Math.exp(-y * y)) continue;
    const s = Math.sqrt(1 - c * c);
    const r = 1 + (rand() - 0.5) * 0.012;
    // Pattern frame: pole along y; then lean the pole toward the viewer (about x)
    const px = s * Math.cos(phi) * r;
    const py = c * r;
    const pz = s * Math.sin(phi) * r;
    out[n * 3] = px;
    out[n * 3 + 1] = py * ct - pz * st;
    out[n * 3 + 2] = py * st + pz * ct;
    n++;
  }
  return out;
}

/** Shuffle grain order so that a change of shape sends each grain somewhere far, like sand flying */
export function shuffleGrains(g: Float32Array, seed: number): Float32Array {
  const rand = mulberry32(seed);
  const n = g.length / 3;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    for (let k = 0; k < 3; k++) {
      const t = g[i * 3 + k];
      g[i * 3 + k] = g[j * 3 + k];
      g[j * 3 + k] = t;
    }
  }
  return g;
}

/** Tritone pairs for the sound: pitch classes (0 = C), each heard as rising by some people and falling by others */
export const TRITONE_PAIRS: [number, number][] = [
  [2, 8],
  [9, 3],
  [0, 6],
  [7, 1],
  [4, 10],
  [11, 5],
];

export const PITCH_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
