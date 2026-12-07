// Journeys into the Mandelbrot set: from the whole set down a path of boundary detail to a mini copy of
// the set (a minibrot), then on to another. The paths were found by following the latest-escaping points
// from a random spot on the boundary; each ends at a nucleus c (f^p(0) = 0, found by Newton) with the
// minibrot's size and tilt from the usual estimate size = 1/(β·λ²). The set is mirror-symmetric, so each
// path can also run flipped.
//
// Rendering uses perturbation: a reference orbit Z_j (the nucleus orbit, which repeats every p steps)
// is computed here in double precision, and each pixel follows its small difference δ in float32:  δ_{j+1} = 2·Z_j·δ_j + δ_j² + δc  (re-based when the pixel's orbit
// comes closer to 0 than its difference, which keeps wide views free of glitches).

type C = [number, number];

/** Where each journey ends: nucleus re, im, period, minibrot size, tilt (radians). */
const DIVES: readonly [number, number, number, number, number][] = [
  [-0.21150841892127009, 0.78634647049334039, 363, 5.667e-12, -0.7872],
  [0.041069671192002, 0.63049489641041845, 330, 2.216e-9, -2.5089],
  [-0.23782003842849084, 0.6427756791501309, 329, 2.26e-11, -1.069],
  [-0.4047918233322671, 0.60297599373786792, 135, 5.613e-11, 2.586],
  [0.094476181145884242, 0.60584217749035341, 1185, 4.497e-12, 0.6108],
  [-0.39662512010932854, 0.58572362513315979, 303, 3.804e-10, -1.777],
  [-0.60795699850035279, 0.44375836946546349, 763, 5.526e-12, 2.8581],
  [-0.21255608041853524, 0.70562031390114943, 393, 3.618e-10, -0.9359],
  [-0.0069539323297521227, 0.63797463344531435, 884, 5.969e-10, -3.0995],
  [0.31303085289828969, 0.4281053200671705, 272, 3.854e-12, -0.4096],
  [0.37501162864562382, 0.17354920684204833, 184, 3.114e-10, 0.6433],
  [0.10855185658190114, 0.62698460059990135, 945, 5.782e-11, 0.2806],
  [0.33783031608294295, 0.41212971344454552, 1125, 1.888e-10, -2.6105],
  [-0.66638226809162993, 0.35427878633775028, 244, 6.138e-12, -2.5377],
];
export const DIVE_COUNT = DIVES.length * 2;

/** The whole set, as the reference file opens: view height 3, centred on −0.5. */
const START: C = [-0.5, 0];
const START_SCALE = 3;

export interface Dive {
  index: number;
  target: C;
  period: number;
  /** Complex-plane scale of the local quadratic return-map approximation. */
  localScale: number;
  /** View height at the end: the minibrot with some room around it */
  endScale: number;
  /** Turn at the end, so the minibrot stands as the whole set does */
  tilt: number;
  /** e-folds of zoom from the whole set to the end */
  depth: number;
}

/** Dive i (0 … DIVE_COUNT−1); the second half are the mirror images. */
export function diveFor(i: number): Dive {
  const n = ((i % DIVE_COUNT) + DIVE_COUNT) % DIVE_COUNT;
  const [x, y, period, size, tilt] = DIVES[n % DIVES.length];
  const flip = n >= DIVES.length;
  const endScale = size * START_SCALE;
  return {
    index: n,
    target: [x, flip ? -y : y],
    period,
    localScale: size,
    endScale,
    tilt: flip ? -tilt : tilt,
    depth: Math.log(START_SCALE / endScale),
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The camera at progress u (0…1, by depth): zoom steady in log scale, the target gliding to the centre
 * (it starts where it lies in the whole set and ends in the middle), the turn coming in over the second half.
 */
export function diveView(d: Dive, u: number): { centre: C; offset: C; scale: number; turn: number } {
  const e = u * u * (3 - 2 * u) * 0.12 + u * 0.88; // a soft start and end
  const scale = START_SCALE * Math.exp(-d.depth * e);
  // Give the pan zero initial velocity while preserving the zoom's speed at a handoff.
  const glideDepth = (distance: number) => distance + 0.08 * Math.expm1(-distance / 0.08);
  const endK = Math.exp(-1.5 * glideDepth(d.depth));
  const k = (Math.exp(-1.5 * glideDepth(d.depth * e)) - endK) / (1 - endK);
  const shift = -0.5 * d.localScale * smooth(0.75, 1, u);
  const offset: C = [
    (START[0] - d.target[0]) * k + Math.cos(d.tilt) * shift,
    (START[1] - d.target[1]) * k + Math.sin(d.tilt) * shift,
  ];
  return {
    centre: [d.target[0] + offset[0], d.target[1] + offset[1]],
    offset,
    scale,
    turn: d.tilt * smooth(0.45, 1, u),
  };
}

/** Local quadratic coordinates C≈(c−nucleus)/r. Used only for the optional visual loop. */
export function diveLoopView(d: Dive, u: number) {
  const view = diveView(d, u),
    c = Math.cos(d.tilt),
    s = Math.sin(d.tilt);
  const ratio = view.scale / d.localScale;
  const weight = smooth(Math.log(12), Math.log(3), Math.log(ratio));
  return {
    weight,
    centre: [
      (view.offset[0] * c + view.offset[1] * s) / d.localScale,
      (view.offset[1] * c - view.offset[0] * s) / d.localScale,
    ] as C,
    basis: [ratio * Math.cos(view.turn - d.tilt), ratio * Math.sin(view.turn - d.tilt)] as C,
  };
}

/** Iterations needed at a view: more the deeper, and enough near the end to show the minibrot whole. */
export function diveIterations(d: Dive, scale: number, u: number): number {
  const base = 260 + 110 * Math.log(START_SCALE / scale);
  return Math.min(14000, Math.round(Math.max(base, d.period * 7 * smooth(0.7, 0.95, u))));
}

/** One period of the nucleus orbit Z_0 … Z_{p−1} (Z_p = 0 = Z_0, so index j reads Z_{j mod p}). */
export function nucleusOrbit(d: Dive): Float32Array {
  const out = new Float32Array(d.period * 2);
  let x = 0;
  let y = 0;
  for (let j = 0; j < d.period; j++) {
    out[j * 2] = x;
    out[j * 2 + 1] = y;
    const nx = x * x - y * y + d.target[0];
    y = 2 * x * y + d.target[1];
    x = nx;
  }
  return out;
}

export const FRACTAL_PALETTES = ['aurora', 'ember', 'prism', 'ocean'] as const;
export type FractalPalette = (typeof FRACTAL_PALETTES)[number];
export const PALETTE_LABELS: Record<'en' | 'ko', Record<FractalPalette, string>> = {
  en: { aurora: 'Aurora', ember: 'Ember', prism: 'Prism', ocean: 'Ocean' },
  ko: { aurora: '오로라', ember: '불씨', prism: '프리즘', ocean: '바다' },
};
