// Stone Balance Studio — pure 2D geometry (no engine, no DOM).
// Units: metres, y up. Every stone is a convex polygon stored in its own frame with the
// centroid at the origin, so a stone's pose (x, y, angle) is the pose of its centre of mass.

export type Vec = [number, number];

export type StoneKind = 'flat' | 'round' | 'tilted' | 'long' | 'wedge' | 'branch' | 'natural';

/** Procedural piece kinds. `branch` is the straight wooden branch (always material `wood`). */
export const STONE_KINDS: StoneKind[] = ['flat', 'round', 'tilted', 'long', 'wedge', 'branch'];
/** Every kind a recipe may hold: `natural` is a traced natural object (RB2), its outline comes from its asset. */
export const ALL_KINDS: StoneKind[] = [...STONE_KINDS, 'natural'];

/** Shapes are quantised to 0.1 mm so the recipe, not the generator, is the source of truth. */
const Q = 1e4;
export const quantise = (v: number) => Math.round(v * Q) / Q;

/** The largest turn on the quantise grid that stays inside ±π (recipes keep angles within −π…π). */
const HALF_TURN = Math.floor(Math.PI * Q) / Q;

/**
 * A turn wrapped into −π…π and set on the quantise grid. Turning past ±180° comes back in from
 * the other side (181° → −179°) without moving the stone; inside the range this is just quantise.
 */
export function wrapAngle(a: number): number {
  const v = quantise(a - 2 * Math.PI * Math.round(a / (2 * Math.PI)));
  return Math.max(-HALF_TURN, Math.min(HALF_TURN, v)) || 0; // no -0
}

/** Small deterministic PRNG (mulberry32). Integer-only state, same output on every platform. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function polygonArea(poly: Vec[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export function polygonCentroid(poly: Vec[]): Vec {
  let cx = 0;
  let cy = 0;
  let a = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const cross = x1 * y2 - x2 * y1;
    a += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  a /= 2;
  return [cx / (6 * a), cy / (6 * a)];
}

/** Andrew's monotone chain; returns counter-clockwise hull without repeated end point. */
export function convexHull(points: Vec[]): Vec[] {
  const pts = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (pts.length < 3) return pts;
  const cross = (o: Vec, a: Vec, b: Vec) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper: Vec[] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

export interface ShapeParams {
  kind: StoneKind;
  /** Overall width in metres. */
  width: number;
  /** Overall height in metres. */
  height: number;
  seed: number;
}

/**
 * A pebble-like convex outline. Flat, tilted, long and wedge stones get real flat faces (top
 * and bottom) so they can actually carry another stone; round stones only get a small flat
 * bottom. A long stone is a slab several times wider than tall; a wedge's top face drops from
 * the full height on one side to about a third of it on the other.
 */
export function makeStoneShape({ kind, width, height, seed }: ShapeParams): Vec[] {
  if (kind === 'branch') return makeBranchShape(width, height, seed);
  if (kind === 'natural') throw new Error('A natural object takes its outline from its asset (naturalOutline).');
  const rand = rng(seed);
  const n = kind === 'round' ? 2.2 : kind === 'long' ? 4.5 : 3.6; // superellipse exponent: higher = boxier
  const steps = 28;
  const hw = width / 2;
  const hh = height / 2;
  const raw: Vec[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const wobble = 1 + (rand() - 0.5) * 0.06;
    raw.push([
      hw * wobble * Math.sign(c) * Math.abs(c) ** (2 / n),
      hh * wobble * Math.sign(s) * Math.abs(s) ** (2 / n),
    ]);
  }
  // Cut flat faces. A tilted stone has a slanted top face; the bottom stays level.
  const bottomCut = -hh * (kind === 'round' ? 0.9 : 0.8);
  let topCut = hh * 0.8;
  let tilt = 0; // slope dy/dx of the top face
  if (kind === 'tilted') tilt = (0.18 + rand() * 0.1) * (rand() < 0.5 ? -1 : 1);
  if (kind === 'wedge') {
    // Thick end at 0.8 hh, thin end at -0.25..-0.4 hh; the face passes through their midpoint at x = 0.
    const thin = -hh * (0.25 + rand() * 0.15);
    tilt = ((hh * 0.8 - thin) / width) * (rand() < 0.5 ? -1 : 1);
    topCut = (hh * 0.8 + thin) / 2;
  }
  let poly = clipHalfPlane(raw, [0, 1], bottomCut); // keep y >= bottomCut
  if (kind !== 'round') poly = clipHalfPlane(poly, [tilt, -1], -topCut); // keep y <= topCut + tilt * x
  const hull = convexHull(poly);
  const [cx, cy] = polygonCentroid(hull);
  // Rounding to the 0.1 mm grid can dent nearly collinear points, so take the hull again
  // after rounding (the centroid moves by under 0.05 mm). Dropping vertices keeps it convex.
  return simplify(convexHull(hull.map(([x, y]) => [quantise(x - cx), quantise(y - cy)] as Vec)));
}

/**
 * A straight branch: a rod of even thickness with rounded ends (a 2D capsule, so convex).
 * Even thickness keeps its top and bottom level, so a stone resting on it sits flat. The seed
 * varies length (±4%) and thickness (±8%) a little; a bent or forked branch is not convex and
 * would need several pieces — later.
 */
function makeBranchShape(width: number, height: number, seed: number): Vec[] {
  const rand = rng(seed);
  const length = width * (0.96 + rand() * 0.08);
  const r = (height * (0.92 + rand() * 0.16)) / 2;
  const half = length / 2 - r;
  const pts: Vec[] = [];
  const cap = 6;
  for (let i = 0; i <= cap; i += 1) {
    const t = -Math.PI / 2 + (i / cap) * Math.PI; // right cap, bottom to top
    pts.push([half + r * Math.cos(t), r * Math.sin(t)]);
  }
  for (let i = 0; i <= cap; i += 1) {
    const t = Math.PI / 2 + (i / cap) * Math.PI; // left cap, top to bottom
    pts.push([-half + r * Math.cos(t), r * Math.sin(t)]);
  }
  return simplify(convexHull(pts.map(([x, y]) => [quantise(x), quantise(y)] as Vec)));
}

/** Keep points p with dot(normal, p) >= offset (Sutherland–Hodgman against one line). */
function clipHalfPlane(poly: Vec[], normal: Vec, offset: number): Vec[] {
  const out: Vec[] = [];
  const side = (p: Vec) => normal[0] * p[0] + normal[1] * p[1] - offset;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if ((sa >= 0) !== (sb >= 0)) {
      const t = sa / (sa - sb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Drop vertices closer than 2 mm to their neighbour: tiny edges only add contact noise. */
function simplify(poly: Vec[]): Vec[] {
  const out: Vec[] = [];
  for (const p of poly) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.002) out.push(p);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 3 && Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.002) out.pop();
  return out;
}

export interface Pose {
  x: number;
  y: number;
  angle: number;
}

export function placePolygon(poly: Vec[], { x, y, angle }: Pose): Vec[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return poly.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c] as Vec);
}

/** Separating-axis test. Returns the penetration depth (0 when the polygons do not overlap). */
export function overlapDepth(a: Vec[], b: Vec[]): number {
  let depth = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nx = -(q[1] - p[1]) / len;
      const ny = (q[0] - p[0]) / len;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const v of a) { const d = v[0] * nx + v[1] * ny; minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
      for (const v of b) { const d = v[0] * nx + v[1] * ny; minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
      const o = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (o <= 0) return 0;
      depth = Math.min(depth, o);
    }
  }
  return depth;
}

/** Height of the polygon's boundary above x when looking down (top surface), or null if x is outside. */
export function surfaceY(poly: Vec[], x: number, top: boolean): number | null {
  let best: number | null = null;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    if ((x < Math.min(x1, x2)) || (x > Math.max(x1, x2)) || x1 === x2) continue;
    const y = y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
    if (best === null || (top ? y > best : y < best)) best = y;
  }
  return best;
}

/**
 * Vertical clearance between `upper` and everything in `below` (and the floor at y = 0):
 * how far `upper` can move straight down before it first touches something.
 */
export function verticalGap(upper: Vec[], below: Vec[][]): number {
  let gap = Math.min(...upper.map((v) => v[1])); // floor
  for (const lower of below) gap = Math.min(gap, gapAbove(upper, lower));
  return gap;
}

/**
 * Smallest vertical distance from `lower`'s top surface up to `upper`'s bottom, over the x range
 * they share; Infinity when they share none or `lower` sits above `upper`. Large negative
 * distances belong to stones that sit above `upper`, not beneath it, so they are ignored.
 */
export function gapAbove(upper: Vec[], lower: Vec[]): number {
  let gap = Infinity;
  const consider = (d: number) => { if (d > -0.01) gap = Math.min(gap, d); };
  for (const v of upper) {
    const s = surfaceY(lower, v[0], true);
    if (s !== null) consider(v[1] - s);
  }
  for (const v of lower) {
    const s = surfaceY(upper, v[0], false);
    if (s !== null) consider(s - v[1]);
  }
  return gap;
}

/** Lowest point of a placed polygon (0 = touching the floor). */
export const bottomOf = (placed: Vec[]) => Math.min(...placed.map((v) => v[1]));

/**
 * Angle of the widest upward-facing face of a placed polygon (radians, 0 = level).
 * Used by the placement help to suggest resting a stone flush on a slanted face.
 */
export function topFaceAngle(placed: Vec[]): number {
  let best = 0;
  let bestLen = 0;
  for (let i = 0; i < placed.length; i += 1) {
    const [x1, y1] = placed[i];
    const [x2, y2] = placed[(i + 1) % placed.length];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    // CCW polygon: outward normal is (dy, -dx)/len; upward faces run right-to-left.
    if (len > bestLen && -dx / len > 0.5) {
      bestLen = len;
      best = Math.atan2(-dy, -dx);
    }
  }
  return best;
}

/**
 * Angle of the upward-facing face directly above x (radians, 0 = level), or null if none spans x.
 * For irregular tops (natural objects) the face under a stone matters, not the widest one.
 */
export function topFaceAngleAt(placed: Vec[], x: number): number | null {
  for (let i = 0; i < placed.length; i += 1) {
    const [x1, y1] = placed[i];
    const [x2, y2] = placed[(i + 1) % placed.length];
    // Upward faces run right to left on a CCW outline.
    if (x1 > x2 && x <= x1 && x >= x2) return Math.atan2(y1 - y2, x1 - x2);
  }
  return null;
}

/**
 * The smallest turn (radians) that sets a stone down on one of its faces with its centre of mass
 * over that face (at least `margin` inside both ends) — how it would settle on level ground from
 * the way it is drawn. Shaped stones have a level bottom (0); a natural object's resting face is
 * wherever the photo put it. Only turns up to `maxTurn` (the page's angle range) are considered;
 * falls back to the face nearest to level if none of those is stable.
 */
export function restAngle(shape: Vec[], margin = 0.002, maxTurn = (40 * Math.PI) / 180): number {
  let best: number | null = null;
  let fallback = 0;
  let fallbackTurn = Infinity;
  for (let i = 0; i < shape.length; i += 1) {
    const a = shape[i];
    const b = shape[(i + 1) % shape.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    // CCW outline: a face lying on the ground runs left to right, so turn its direction to +x.
    const turn = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (Math.abs(turn) > maxTurn) continue;
    if (Math.abs(turn) < Math.abs(fallbackTurn)) { fallbackTurn = turn; fallback = turn; }
    // Centre of mass (origin) projected onto the face, as a distance from a along it.
    const along = (-a[0] * (b[0] - a[0]) - a[1] * (b[1] - a[1])) / len;
    if (along < margin || along > len - margin) continue;
    if (best === null || Math.abs(turn) < Math.abs(best)) best = turn;
  }
  return quantise(best ?? fallback) || 0; // no -0
}

/**
 * Explicit placement help: lower a stone straight down until it rests on the first surface
 * beneath it (no sideways snapping, no hidden glue). `clearance` leaves a hair of air so the
 * engine starts without overlap.
 */
export function dropOnto(shape: Vec[], pose: Pose, others: Vec[][], clearance = 0.0002): Pose {
  const placed = placePolygon(shape, pose);
  const gap = verticalGap(placed, others);
  return { ...pose, y: quantise(pose.y - gap + clearance) };
}

// ── Compound objects (RB2-F3): a concave outline that collides as several convex pieces ──────

/**
 * The highest upward-facing edge of a placed simple counter-clockwise outline over x, at or below
 * `yMax`: its height and angle. For a concave outline this tells the floor of a hollow (an
 * upturned arch, the fork of a branch) from the rim above it; for a convex one it is the top face.
 */
export function topFaceBelow(placed: Vec[], x: number, yMax = Infinity): { y: number; angle: number } | null {
  let best: { y: number; angle: number } | null = null;
  for (let i = 0; i < placed.length; i += 1) {
    const [x1, y1] = placed[i];
    const [x2, y2] = placed[(i + 1) % placed.length];
    if (!(x1 > x2 && x <= x1 && x >= x2)) continue;
    const y = y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
    if (y <= yMax && (best === null || y > best.y)) best = { y, angle: Math.atan2(y1 - y2, x1 - x2) };
  }
  return best;
}

/** Deepest overlap between two objects given as placed convex pieces (one piece = overlapDepth). */
export function piecesOverlap(a: Vec[][], b: Vec[][]): number {
  let depth = 0;
  for (const p of a) for (const r of b) depth = Math.max(depth, overlapDepth(p, r));
  return depth;
}

/**
 * How far the placed pieces `upper` can move straight down before touching the placed pieces
 * `lower` of another object. A piece of `lower` lying clear above a piece of `upper` (an arch's
 * span over a stone set under it) does not block the way down; overlapping pieces count as
 * gapAbove does.
 */
export function piecesGap(upper: Vec[][], lower: Vec[][]): number {
  let gap = Infinity;
  for (const a of upper) {
    for (const b of lower) {
      const g = gapAbove(a, b);
      if (g === Infinity || (g < 0 && overlapDepth(a, b) <= 0)) continue;
      gap = Math.min(gap, g);
    }
  }
  return gap;
}

/** dropOnto for objects made of pieces (`pieces` in the object's frame, `others` placed). */
export function dropPieces(pieces: Vec[][], pose: Pose, others: Vec[][][], clearance = 0.0002): Pose {
  const placed = pieces.map((p) => placePolygon(p, pose));
  let gap = Math.min(...placed.flatMap((p) => p.map((v) => v[1]))); // floor
  for (const o of others) gap = Math.min(gap, piecesGap(placed, o));
  return { ...pose, y: quantise(pose.y - gap + clearance) };
}
