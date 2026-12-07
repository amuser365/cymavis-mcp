import type { TuningMode } from '@/lib/audio/constants';

export type PlateSign = 1 | -1;
export type PlateShape = 'square' | 'circle' | 'hexagon';
export interface SquareFigure {
  m: number;
  n: number;
  s: PlateSign;
  lambda: number;
}
export interface PolarFigure {
  m: number;
  k: number;
  root: number;
}

export const PLATE_SCALE = 0.92;

/** Physical plate outline shared by simulation, full canvas and small preview figures. */
export function plateShapeForMode(mode: TuningMode): PlateShape {
  if (mode === 'hexagonal') return 'hexagon';
  if (mode === 'polar' || mode === 'star' || mode === 'spiral') return 'circle';
  return 'square';
}

/** Test a centre-relative point, normalized so the plate radius/half-side is 1. */
export function isInsidePlate(shape: PlateShape, x: number, y: number, margin = 0): boolean {
  const limit = Math.max(0, 1 - margin);
  const absX = Math.abs(x);
  const absY = Math.abs(y);
  if (shape === 'circle') return Math.hypot(x, y) <= limit;
  if (shape === 'hexagon') {
    return absX <= limit && absY <= (Math.sqrt(3) / 2) * limit && Math.sqrt(3) * absX + absY <= Math.sqrt(3) * limit;
  }
  return Math.max(absX, absY) <= limit;
}

/** 0 at the centre and 1 at the selected plate boundary. */
export function plateBoundaryRatio(shape: PlateShape, x: number, y: number): number {
  const absX = Math.abs(x);
  const absY = Math.abs(y);
  if (shape === 'circle') return Math.hypot(x, y);
  if (shape === 'hexagon')
    return Math.max(absX, absY / (Math.sqrt(3) / 2), (Math.sqrt(3) * absX + absY) / Math.sqrt(3));
  return Math.max(absX, absY);
}

export function hexagonVertices(centerX: number, centerY: number, radius: number) {
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (index * Math.PI) / 3;
    return [centerX + radius * Math.cos(angle), centerY + radius * Math.sin(angle)] as const;
  });
}

const pairs: Array<[number, number]> = [
  [0, 2],
  [1, 3],
  [2, 4],
  [0, 4],
  [1, 5],
  [3, 5],
  [2, 6],
  [0, 6],
  [4, 6],
  [1, 7],
  [3, 7],
  [5, 7],
  [2, 8],
  [0, 8],
  [4, 8],
  [6, 8],
  [1, 9],
  [3, 9],
  [5, 9],
  [7, 9],
  [2, 10],
  [0, 10],
  [4, 10],
  [6, 10],
  [8, 10],
  [1, 11],
  [3, 11],
  [5, 11],
  [7, 11],
  [9, 11],
  [2, 12],
  [4, 12],
  [6, 12],
  [8, 12],
  [10, 12],
];

export const FIGURES: SquareFigure[] = pairs
  .flatMap(([m, n], i) =>
    ([1, -1] as PlateSign[]).map((s) => ({
      m,
      n,
      s,
      lambda: m * m + n * n + i * 1e-6,
    })),
  )
  .sort((a, b) => a.lambda - b.lambda);

export const BESSEL_ZEROS: readonly number[][] = [
  [2.4048, 5.5201, 8.6537, 11.7915, 14.9309],
  [3.8317, 7.0156, 10.1735, 13.3237, 16.4706],
  [5.1356, 8.4172, 11.6198, 14.796, 17.9598],
  [6.3802, 9.761, 13.0152, 16.2235, 19.4094],
  [7.5883, 11.0647, 14.3725, 17.616, 20.8269],
  [8.7715, 12.3386, 15.7002, 18.9801, 22.2178],
  [9.9361, 13.5893, 17.0038, 20.3208, 23.5861],
  [11.0864, 14.8213, 18.2876, 21.6415, 24.9349],
  [12.2251, 16.0378, 19.5545, 22.9452, 26.2668],
] as const;

export const POLAR_FIGURES: PolarFigure[] = BESSEL_ZEROS.flatMap((roots, m) =>
  roots.map((root, i) => ({ m, k: i + 1, root })),
).sort((a, b) => a.root - b.root);

const logPosition = (frequency: number, length: number) =>
  Math.max(
    0,
    Math.min(
      length - 1,
      Math.floor((Math.log(Math.max(20, Math.min(5000, frequency)) / 20) / Math.log(5000 / 20)) * (length - 1)),
    ),
  );

export function figureIndex(frequency: number, previous?: number, length = FIGURES.length): number {
  const next = logPosition(frequency, length);
  if (previous === undefined || next === previous) return next;
  const boundaryIndex = Math.max(previous, next);
  const boundary = 20 * Math.pow(5000 / 20, boundaryIndex / (length - 1));
  return next > previous
    ? frequency > boundary * 1.03
      ? next
      : previous
    : frequency < boundary / 1.03
      ? next
      : previous;
}
export const squareFigureForFrequency = (frequency: number, previous?: number) =>
  FIGURES[figureIndex(frequency, previous, FIGURES.length)];
export const polarFigureForFrequency = (frequency: number, previous?: number) =>
  POLAR_FIGURES[figureIndex(frequency, previous, POLAR_FIGURES.length)];

export function squareMode(x: number, y: number, f: SquareFigure) {
  return (
    Math.cos(f.n * Math.PI * x) * Math.cos(f.m * Math.PI * y) +
    f.s * Math.cos(f.m * Math.PI * x) * Math.cos(f.n * Math.PI * y)
  );
}

// Factorials 0!..40! precomputed once: besselJ runs several times per grain per frame
const FACTORIALS = Array.from({ length: 41 }, (_, n) => {
  let v = 1;
  for (let i = 2; i <= n; i++) v *= i;
  return v;
});
const factorial = (n: number) => FACTORIALS[n];
export function besselJ(m: number, x: number) {
  let sum = 0;
  for (let q = 0; q < 28; q++) {
    const term = (Math.pow(-1, q) * Math.pow(x / 2, 2 * q + m)) / (factorial(q) * factorial(q + m));
    sum += term;
    if (Math.abs(term) < 1e-10) break;
  }
  return sum;
}
export function polarMode(r: number, theta: number, f: PolarFigure) {
  return r > 1 ? 1 : besselJ(f.m, f.root * r) * Math.cos(f.m * theta);
}
export function hexagonalMode(x: number, y: number, frequency: number) {
  const k = 2 + (8 * Math.log(Math.max(20, frequency) / 20)) / Math.log(250);
  return (
    [0, Math.PI / 3, (2 * Math.PI) / 3].reduce((s, a) => s + Math.cos(k * (x * Math.cos(a) + y * Math.sin(a))), 0) / 3
  );
}
export function starMode(r: number, theta: number, frequency: number) {
  const n = 3 + logPosition(frequency, 8);
  return Math.cos(n * theta) * Math.sin(Math.PI * r * (2 + n / 3));
}
export function spiralMode(r: number, theta: number, frequency: number) {
  const n = 2 + logPosition(frequency, 7);
  return Math.sin(n * theta + n * 3 * r) * Math.sin(Math.PI * r);
}
