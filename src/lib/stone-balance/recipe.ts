// Stone Balance Studio — recipe format (shared by the web page, checks and, later, MCP).
// The recipe stores the settled shapes and poses themselves, not just a seed: the seed only
// helped make the outline once.
// v2: any stone resting on the floor may be marked `fixed` (it does not move in the check);
// v3: a stone may be a natural object (kind `natural`, RB2) that names its traced asset; the
// outline is still stored, and must match the asset's outline at that size and facing.
// v1 (up to 5 stones, index 0 always fixed) and v2 are still read and come back as v3.

import { ALL_KINDS, bottomOf, dropOnto, makeStoneShape, overlapDepth, placePolygon, polygonArea, quantise, topFaceAngle, wrapAngle, type Pose, type StoneKind, type Vec } from './geometry';
import { naturalAsset, naturalOutline, naturalParts, sameOutline, SCALE_MAX, SCALE_MIN, type AssetRef } from './natural';

export const RECIPE_KIND = 'cymavis.stone-balance';
export const RECIPE_VERSION = 3;
export const SHAPE_VERSION = 'sb-shape-1';
/**
 * A safety ceiling, not a creative limit: pieces also come from links, and each stone costs physics time.
 * The agent contract keeps its own limit (agent/contracts.ts).
 */
export const MAX_STONES = 100;
/** Where a stone's centre may be in the editor (metres): |x| up to `x`, height up to `y`. */
export const WORK_AREA = { x: 0.6, y: 4 } as const;
export const MAX_STONES_V1 = 5;
export const MIN_STONES = 2;
/** A fixed stone must touch the floor (within this): stones are never held up in mid-air. */
export const FIXED_FLOOR_TOLERANCE = 0.002;

/**
 * Simulation materials, assigned to natural objects by colour and grain (not a mineral
 * identification). In sb-physics-2 the three stones differ only in look; wood is lighter
 * (physics.ts density) and sounds as wood (sound/mapping.ts). Registry: docs/specs/2026-12-08-rb2-asset-library.md.
 */
export type Material = 'basalt' | 'granite' | 'sandstone' | 'wood';
export const MATERIALS: Material[] = ['basalt', 'granite', 'sandstone', 'wood'];

export interface StoneSpec extends Pose {
  id: string;
  kind: StoneKind;
  material: Material;
  /** Convex outline in the stone's own frame, centroid at the origin (metres, 0.1 mm grid). */
  vertices: Vec[];
  /** Held in place during the check. Only allowed while the stone touches the floor. */
  fixed: boolean;
  /** A natural object (kind `natural`): which traced asset, at what size and facing. */
  asset?: AssetRef;
}

export interface StoneBalanceRecipe {
  kind: typeof RECIPE_KIND;
  version: typeof RECIPE_VERSION;
  shapeVersion: typeof SHAPE_VERSION;
  stones: StoneSpec[];
  title?: string;
}

export function makeStone(id: string, kind: StoneKind, material: Material, width: number, height: number, seed: number): StoneSpec {
  return { id, kind, material, vertices: makeStoneShape({ kind, width, height, seed }), x: 0, y: 0, angle: 0, fixed: false };
}

/**
 * Lower stones one by one at their x offsets onto what is already placed. The first stone (and
 * any listed in `fixed`) is marked fixed; it lands on the floor because nothing is under it.
 */
export function stack(stones: StoneSpec[], xs: number[], angles: number[] = [], fixed: number[] = [0]): StoneSpec[] {
  const placed: StoneSpec[] = [];
  stones.forEach((stone, i) => {
    const start = { x: quantise(xs[i] ?? 0), y: 3, angle: wrapAngle(angles[i] ?? 0) };
    const pose = dropOnto(stone.vertices, start, placed.map((p) => placePolygon(p.vertices, p)));
    placed.push({ ...stone, ...pose, fixed: fixed.includes(i) });
  });
  return placed;
}

/** A natural object as a stone. Null if the asset (at that version) is unknown. */
export function naturalStone(id: string, ref: AssetRef): StoneSpec | null {
  const asset = naturalAsset(ref.id);
  const vertices = naturalOutline(ref);
  if (!asset || !vertices) return null;
  return { id, kind: 'natural', material: asset.material, vertices, x: 0, y: 0, angle: 0, fixed: false, asset: { ...ref } };
}

export function recipe(stones: StoneSpec[], title?: string): StoneBalanceRecipe {
  return { kind: RECIPE_KIND, version: RECIPE_VERSION, shapeVersion: SHAPE_VERSION, stones, ...(title ? { title } : {}) };
}

export const touchesFloor = (s: StoneSpec) => bottomOf(placePolygon(s.vertices, s)) <= FIXED_FLOOR_TOLERANCE;

export type RecipeProblem = { code: 'format' | 'count' | 'shape' | 'overlap' | 'below-floor' | 'fixed-off-floor'; message: string };

/**
 * Strict validation. Untrusted input (files, links, agents) goes through this before any physics.
 * Accepts v3, v2, and v1 (then the first stone is the fixed one); always returns v3.
 */
export function validateRecipe(input: unknown): { ok: true; recipe: StoneBalanceRecipe } | { ok: false; problem: RecipeProblem } {
  const fail = (code: RecipeProblem['code'], message: string) => ({ ok: false as const, problem: { code, message } });
  if (!input || typeof input !== 'object') return fail('format', 'Recipe must be an object.');
  const r = input as Record<string, unknown>;
  if (r.kind !== RECIPE_KIND || (r.version !== 1 && r.version !== 2 && r.version !== RECIPE_VERSION) || r.shapeVersion !== SHAPE_VERSION) return fail('format', 'Unknown recipe kind or version.');
  const v1 = r.version === 1;
  if (!Array.isArray(r.stones)) return fail('format', 'stones must be an array.');
  const max = v1 ? MAX_STONES_V1 : MAX_STONES;
  if (r.stones.length < MIN_STONES || r.stones.length > max) return fail('count', `Use ${MIN_STONES}–${max} stones.`);
  if (r.title !== undefined && (typeof r.title !== 'string' || r.title.length > 80)) return fail('format', 'title must be a string of at most 80 characters.');
  const stones: StoneSpec[] = [];
  const ids = new Set<string>();
  for (const [index, raw] of (r.stones as unknown[]).entries()) {
    if (!raw || typeof raw !== 'object') return fail('format', 'Each stone must be an object.');
    const s = raw as Record<string, unknown>;
    if (!v1 && typeof s.fixed !== 'boolean') return fail('format', 'Each stone needs fixed: true or false.');
    const fixed = v1 ? index === 0 : (s.fixed as boolean);
    const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
    if (typeof s.id !== 'string' || !/^[a-z0-9-]{1,16}$/.test(s.id) || ids.has(s.id)) return fail('format', 'Stone ids must be unique short slugs.');
    ids.add(s.id);
    if (!ALL_KINDS.includes(s.kind as StoneKind)) return fail('format', `Unknown stone kind on ${s.id}.`);
    if (!MATERIALS.includes(s.material as Material)) return fail('format', `Unknown material on ${s.id}.`);
    if ((s.kind === 'natural') !== (s.asset !== undefined)) return fail('format', `A natural object needs its asset, and only a natural object has one (${s.id}).`);
    if (s.asset !== undefined && r.version !== RECIPE_VERSION) return fail('format', `Natural objects need recipe version ${RECIPE_VERSION} (${s.id}).`);
    if (s.kind !== 'natural' && (s.kind === 'branch') !== (s.material === 'wood')) return fail('format', `A branch is wood, and only a branch is wood (${s.id}).`);
    if (!num(s.x, -1, 1) || !num(s.y, -0.05, WORK_AREA.y + 0.5) || !num(s.angle, -Math.PI, Math.PI)) return fail('format', `Pose out of range on ${s.id}.`);
    if (!Array.isArray(s.vertices) || s.vertices.length < 3 || s.vertices.length > 48) return fail('shape', `Outline of ${s.id} needs 3–48 points.`);
    const vertices: Vec[] = [];
    for (const v of s.vertices as unknown[]) {
      if (!Array.isArray(v) || v.length !== 2 || !num(v[0], -0.4, 0.4) || !num(v[1], -0.4, 0.4)) return fail('shape', `Bad point in ${s.id}.`);
      vertices.push([v[0], v[1]]);
    }
    // A compound natural object (RB2-F3) has a concave outline; it must still be simple and counter-clockwise.
    const compound = !!(s.asset && typeof s.asset === 'object' && naturalAsset(String((s.asset as Record<string, unknown>).id))?.parts);
    if (compound ? !isSimpleCcw(vertices) : !isConvexCcw(vertices)) return fail('shape', `Outline of ${s.id} must be ${compound ? 'simple' : 'convex'} and counter-clockwise.`);
    let asset: AssetRef | undefined;
    if (s.asset !== undefined) {
      const a = s.asset as Record<string, unknown>;
      if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !Number.isInteger(a.version) || !num(a.scale, SCALE_MIN, SCALE_MAX) || typeof a.mirror !== 'boolean') return fail('format', `Bad asset on ${s.id}.`);
      asset = { id: a.id, version: a.version as number, scale: a.scale as number, mirror: a.mirror };
      const known = naturalAsset(asset.id);
      if (!known || known.version !== asset.version) return fail('format', `Unknown natural object ${asset.id} v${asset.version} on ${s.id}.`);
      if (s.material !== known.material) return fail('format', `${s.id} is ${known.material} (its natural object), not ${s.material}.`);
      if (asset.scale > known.maxScale + 1e-9) return fail('format', `${s.id}: ${asset.id} goes up to ${known.maxScale}× (larger, its hollows would hide under the collider).`);
      const traced = naturalOutline(asset);
      if (!traced || !sameOutline(traced, vertices)) return fail('shape', `Outline of ${s.id} does not match its natural object.`);
    }
    const area = polygonArea(vertices);
    if (area < 0.0008 || area > 0.12) return fail('shape', `Stone ${s.id} is too small or too large.`);
    stones.push({ id: s.id, kind: s.kind as StoneKind, material: s.material as Material, vertices, x: s.x as number, y: s.y as number, angle: s.angle as number, fixed, ...(asset ? { asset } : {}) });
  }
  if (stones.every((s) => s.fixed)) return fail('count', 'At least one stone must be loose (not fixed).');
  const placed = stones.map((s) => placePolygon(s.vertices, s));
  const pieces = stones.map((s) => piecesOf(s).map((p) => placePolygon(p, s)));
  for (let i = 0; i < placed.length; i += 1) {
    if (bottomOf(placed[i]) < -0.002) return fail('below-floor', `Stone ${stones[i].id} goes below the floor.`);
    if (stones[i].fixed && !touchesFloor(stones[i])) return fail('fixed-off-floor', `Stone ${stones[i].id} is fixed but does not rest on the floor.`);
  }
  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      if (Math.max(...pieces[i].flatMap((a) => pieces[j].map((b) => overlapDepth(a, b)))) > 0.002) return fail('overlap', `Stones ${stones[i].id} and ${stones[j].id} overlap.`);
    }
  }
  return { ok: true, recipe: { kind: RECIPE_KIND, version: RECIPE_VERSION, shapeVersion: SHAPE_VERSION, stones, ...(typeof r.title === 'string' ? { title: r.title } : {}) } };
}

/**
 * The convex pieces a stone collides with: its outline, or for a compound natural object (RB2-F3)
 * its parts at the stone's size and facing.
 */
export function piecesOf(s: Pick<StoneSpec, 'vertices' | 'asset'>): Vec[][] {
  return (s.asset && naturalParts(s.asset)) || [s.vertices];
}

/** Counter-clockwise and no two non-adjacent edges cross or touch. */
function isSimpleCcw(p: Vec[]): boolean {
  if (polygonArea(p) <= 0) return false;
  const cr = (o: Vec, a: Vec, b: Vec) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const n = p.length;
  for (let i = 0; i < n; i += 1) for (let j = i + 2; j < n; j += 1) {
    if (i === 0 && j === n - 1) continue;
    const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    const d1 = cr(a, b, c), d2 = cr(a, b, d), d3 = cr(c, d, a), d4 = cr(c, d, b);
    if (((d1 > 0) !== (d2 > 0) || d1 === 0 || d2 === 0) && ((d3 > 0) !== (d4 > 0) || d3 === 0 || d4 === 0)) return false;
  }
  return true;
}

function isConvexCcw(poly: Vec[]): boolean {
  if (polygonArea(poly) <= 0) return false;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const c = poly[(i + 2) % poly.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (cross < -1e-9) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Known examples. The first three are the starter pieces; the rest are the
// negative cases the check must catch (tips slowly, floating, slides off).

const base = () => makeStone('base', 'flat', 'basalt', 0.34, 0.12, 11);

export const EXAMPLES = {
  /** Three stones, all comfortably supported. */
  quietTower: () =>
    recipe(stack([base(), makeStone('mid', 'flat', 'granite', 0.24, 0.09, 23), makeStone('top', 'round', 'sandstone', 0.13, 0.1, 37)], [0, 0.01, -0.005]), 'Quiet tower'),
  /** Low and wide, leaning right — still supported. */
  leaningRight: () =>
    recipe(stack([base(), makeStone('a', 'flat', 'granite', 0.22, 0.07, 41), makeStone('b', 'flat', 'basalt', 0.16, 0.06, 43), makeStone('c', 'round', 'sandstone', 0.1, 0.08, 47)], [0, 0.04, 0.07, 0.09]), 'Leaning right'),
  /** Four stones, a tilted stone in the middle; the stones above rest flush on its slope. */
  tiltedHeart: () => {
    const t = makeStone('t', 'tilted', 'sandstone', 0.22, 0.1, 53);
    const slope = quantise(topFaceAngle(t.vertices));
    return recipe(stack([base(), t, makeStone('u', 'flat', 'granite', 0.15, 0.06, 59), makeStone('v', 'round', 'basalt', 0.09, 0.08, 61)], [0, -0.01, -0.01, -0.012], [0, 0, slope, slope]), 'Tilted heart');
  },
  /**
   * A straight branch balanced on a narrow fixed stone, a stone near each end. The right stone's
   * x is solved so the turning forces about the fulcrum cancel: both stones are stone (same
   * density), so area × x must match; the branch is centred, so it adds no turn.
   */
  branchScale: () => {
    const fulcrum = makeStone('f', 'flat', 'basalt', 0.06, 0.1, 167);
    const branch = makeStone('br', 'branch', 'wood', 0.42, 0.03, 173);
    const left = makeStone('l', 'round', 'sandstone', 0.08, 0.07, 179);
    const right = makeStone('r', 'round', 'granite', 0.07, 0.06, 181);
    const xl = -0.12;
    const xr = quantise((-polygonArea(left.vertices) * xl) / polygonArea(right.vertices));
    // Lay the branch flush on the fulcrum's top face (and the stones flush on the branch).
    const face = quantise(topFaceAngle(fulcrum.vertices));
    return recipe(stack([fulcrum, branch, left, right], [0, 0, xl, xr], [0, face, face, face]), 'Branch scale');
  },
  /** Two fixed stones on the floor, a long slab across both, a round stone on the middle. */
  bridge: () =>
    recipe(stack([
      makeStone('pl', 'flat', 'basalt', 0.12, 0.1, 151),
      makeStone('pr', 'flat', 'basalt', 0.12, 0.1, 151),
      makeStone('slab', 'long', 'granite', 0.36, 0.05, 157),
      makeStone('top', 'round', 'sandstone', 0.11, 0.09, 163),
    ], [-0.13, 0.13, 0, 0], [], [0, 1]), 'Stone bridge'),

  /**
   * Negative: the top stone's centre of mass sits 0.3 mm past the end of the flat face it
   * rests on (face ends at x = 0.0997). Looks balanced; slowly rolls off the edge.
   */
  overhang: () => overhangAt(0.1),
  /** Negative: top stone hangs 3 cm in the air. */
  floating: () => {
    const stones = stack([base(), makeStone('mid', 'flat', 'granite', 0.24, 0.09, 23), makeStone('top', 'round', 'sandstone', 0.13, 0.1, 37)], [0, 0, 0]);
    stones[2] = { ...stones[2], y: quantise(stones[2].y + 0.03) };
    return recipe(stones);
  },
  /** Negative: a low flat stone flush on a 37.8° face — steeper than the 35° friction angle, so it slides. */
  slide: () => slopeAt(0.66),
} as const;

export type ExampleId = keyof typeof EXAMPLES;

/** Test fixtures for the physics boundaries (support edge, friction angle). Not starter pieces. */
export function overhangAt(x: number) {
  return recipe(stack([base(), makeStone('mid', 'flat', 'granite', 0.24, 0.09, 23), makeStone('top', 'flat', 'sandstone', 0.2, 0.06, 71)], [0, 0, x]));
}

export function slopeAt(angle: number) {
  const b = base();
  const face = quantise(topFaceAngle(placePolygon(b.vertices, { x: 0, y: 0, angle })));
  return recipe(stack([b, makeStone('top', 'flat', 'granite', 0.14, 0.04, 91)], [0, 0], [angle, face]));
}
