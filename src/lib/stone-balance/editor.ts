// Stone Balance Studio — editing rules (pure). Editing never runs physics: a pose is only
// "checked" after the balance check. Moves that would push stones into each other are refused.

import { bottomOf, convexHull, dropOnto, dropPieces, gapAbove, piecesGap, piecesOverlap, placePolygon, quantise, restAngle, surfaceY, topFaceAngle, topFaceAngleAt, topFaceBelow, wrapAngle, type Pose, type StoneKind, type Vec } from './geometry';
import { NATURAL_ASSETS, NATURAL_COMPOUND_ASSETS, clampScale, maxScaleOf, naturalAsset, SCALE_MAX, SCALE_MIN, type NaturalCategory } from './natural';
import { makeStone, MAX_STONES, naturalStone, piecesOf, touchesFloor, WORK_AREA, type Material, type StoneSpec } from './recipe';

export { maxScaleOf, SCALE_MAX, SCALE_MIN };

export interface TrayItem {
  key: string;
  kind: StoneKind;
  material: Material;
  width: number;
  height: number;
  seed: number;
  /** Natural object (kind `natural`): its asset id, size factor and facing. Width/height are then for display only. */
  asset?: string;
  scale?: number;
  mirror?: boolean;
  category?: NaturalCategory;
}

/** Fixed tray: every stone a person (or agent) can pick comes from here, so shapes stay reproducible. */
export const TRAY: TrayItem[] = [
  { key: 'flat-l', kind: 'flat', material: 'granite', width: 0.24, height: 0.08, seed: 101 },
  { key: 'flat-s', kind: 'flat', material: 'basalt', width: 0.16, height: 0.06, seed: 103 },
  { key: 'round-l', kind: 'round', material: 'sandstone', width: 0.15, height: 0.11, seed: 107 },
  { key: 'round-s', kind: 'round', material: 'basalt', width: 0.1, height: 0.08, seed: 109 },
  { key: 'tilted-l', kind: 'tilted', material: 'sandstone', width: 0.22, height: 0.1, seed: 113 },
  { key: 'tilted-s', kind: 'tilted', material: 'granite', width: 0.15, height: 0.07, seed: 127 },
  { key: 'long-l', kind: 'long', material: 'granite', width: 0.3, height: 0.05, seed: 131 },
  { key: 'wedge-l', kind: 'wedge', material: 'basalt', width: 0.18, height: 0.1, seed: 137 },
  { key: 'branch-l', kind: 'branch', material: 'wood', width: 0.4, height: 0.03, seed: 139 },
];

/**
 * Natural objects (RB2), one tray item per traced asset, grouped by category in the page. The
 * compound ones (RB2-F3: hollows, forks, arches) follow the convex ones of their category.
 */
export const NATURAL_TRAY: TrayItem[] = [...NATURAL_ASSETS, ...NATURAL_COMPOUND_ASSETS].map((a) => ({
  key: `n-${a.id}`, kind: 'natural', material: a.material, width: a.sizeM[0], height: a.sizeM[1], seed: 0,
  asset: a.id, scale: Math.min(1, a.maxScale), mirror: false, category: a.category,
}));
/** Different-shape variants per tray stone (seed steps). */
export const VARIANTS = 1000;

/**
 * A tray stone with another outline (`variant` picks a different seed) and/or another size
 * (`scale` multiplies width and height). The recipe stores the resulting vertices, so a saved
 * piece does not depend on these numbers later.
 */
export function trayVariant(item: TrayItem, variant = 0, scale = 1): TrayItem {
  const v = ((Math.trunc(variant) % VARIANTS) + VARIANTS) % VARIANTS;
  const k = clampScale(scale, maxScaleOf(item.asset));
  // A natural object has one outline: its "other shape" is the same object turned around (mirrored).
  if (item.asset) return { ...item, scale: k, mirror: v % 2 === 1, width: quantise(item.width * k), height: quantise(item.height * k) };
  return { ...item, seed: item.seed + v * 7919, width: quantise(item.width * k), height: quantise(item.height * k) };
}

const OVERLAP_LIMIT = 0.0005;

const placedOf = (stones: StoneSpec[]) => stones.map((s) => placePolygon(s.vertices, s));

/**
 * The convex pieces of a stone placed at a pose (one piece for every stone but a compound natural
 * object, RB2-F3). Overlap is always checked piece against piece; with one piece each that is
 * exactly the old outline check.
 */
const shapeAt = (s: StoneSpec, pose: Pose = s) => piecesOf(s).map((p) => placePolygon(p, pose));
const isCompound = (s: StoneSpec) => piecesOf(s).length > 1;

/**
 * Lower stone `s` straight down from `pose` onto `others`. Scenes without compound objects use
 * the original outline drop (same results as before RB2-F3); with one, the drop goes piece by
 * piece, so a stone can come down under an arch's span or between the arms of a fork.
 */
function drop(s: StoneSpec, pose: Pose, others: StoneSpec[]): Pose {
  if (!isCompound(s) && !others.some(isCompound)) return dropOnto(s.vertices, pose, placedOf(others));
  return dropPieces(piecesOf(s), pose, others.map((o) => shapeAt(o)));
}

/** True when `pose` keeps stone i clear of the floor and of every other stone. */
export function poseFits(stones: StoneSpec[], i: number, pose: Pose): boolean {
  const poly = placePolygon(stones[i].vertices, pose);
  if (Math.min(...poly.map((v) => v[1])) < -0.0002) return false;
  if (Math.abs(pose.x) > WORK_AREA.x || pose.y > WORK_AREA.y) return false;
  const mine = shapeAt(stones[i], pose);
  return stones.every((s, j) => j === i || piecesOverlap(mine, shapeAt(s)) <= OVERLAP_LIMIT);
}

const q = (p: Pose): Pose => ({ x: quantise(p.x), y: quantise(p.y), angle: wrapAngle(p.angle) });

/** True when the stones in `moved` (index → new pose) keep clear of the floor, each other and the rest. */
function groupFits(stones: StoneSpec[], moved: Map<number, Pose>): boolean {
  const polys = stones.map((s, j) => placePolygon(s.vertices, moved.get(j) ?? s));
  const shapes = stones.map((s, j) => shapeAt(s, moved.get(j) ?? s));
  for (const [i, pose] of moved) {
    if (bottomOf(polys[i]) < -0.0002 || Math.abs(pose.x) > WORK_AREA.x || pose.y > WORK_AREA.y) return false;
    for (let j = 0; j < stones.length; j += 1) {
      if (j === i || (moved.has(j) && j < i)) continue;
      if (piecesOverlap(shapes[i], shapes[j]) > OVERLAP_LIMIT) return false;
    }
  }
  return true;
}

/** Contact within this counts as "resting on" (the drop helper leaves 0.2 mm of air). */
const CONTACT = 0.002;

/**
 * For each stone, the stones it rests on (touching from above). The floor is not listed, and a
 * stone standing on the floor rests on the floor only (a neighbour's corner beside it is not a support).
 */
export function supportsOf(stones: StoneSpec[]): number[][] {
  const polys = placedOf(stones);
  const shapes = stones.map((s) => shapeAt(s));
  return stones.map((s, j) => stones.flatMap((t, i) => {
    if (i === j || bottomOf(polys[j]) <= CONTACT) return [];
    // With a compound object involved, the centres say little (a stone in an upturned arch sits
    // below the arch's centre): go by the pieces, where only what lies beneath counts.
    if (isCompound(s) || isCompound(t)) return piecesGap(shapes[j], shapes[i]) <= CONTACT ? [i] : [];
    if (t.y >= s.y) return [];
    const gap = gapAbove(polys[j], polys[i]);
    return gap <= CONTACT ? [i] : [];
  }));
}

/** How many stones high each stone stands: 1 on the floor, otherwise one more than its highest support. */
export function layersOf(stones: StoneSpec[]): number[] {
  const supports = supportsOf(stones);
  const layers: number[] = [];
  const climb = (i: number, path: Set<number>): number => {
    if (layers[i] !== undefined) return layers[i];
    if (path.has(i)) return 0; // interlocked compound objects can name each other
    path.add(i);
    const n = 1 + supports[i].reduce((m, k) => Math.max(m, climb(k, path)), 0);
    path.delete(i);
    return (layers[i] = n);
  };
  return stones.map((_, i) => climb(i, new Set()));
}

/** Loose stones resting, directly or through others, on stone i (every stone above it). */
function restingAbove(stones: StoneSpec[], i: number, onlyIfWhollyCarried: boolean): number[] {
  const supports = supportsOf(stones);
  const group = new Set([i]);
  for (let changed = true; changed;) {
    changed = false;
    stones.forEach((s, j) => {
      if (group.has(j) || s.fixed || supports[j].length === 0) return;
      const on = onlyIfWhollyCarried ? supports[j].every((k) => group.has(k)) : supports[j].some((k) => group.has(k));
      if (on) { group.add(j); changed = true; }
    });
  }
  group.delete(i);
  return [...group];
}

/**
 * Move stone i toward `target`. A loose stone moves alone and slides along x or y alone when
 * the full move would collide. A fixed stone only slides along the floor, and carries the
 * stones that rest wholly on it (a stone bridging to another support stays where it is).
 */
export function moveStone(stones: StoneSpec[], i: number, target: Pose): StoneSpec[] | null {
  const s = stones[i];
  if (s.fixed) {
    const dx = quantise(target.x - s.x);
    if (dx === 0) return null;
    const moved = new Map<number, Pose>([[i, { ...s, x: quantise(s.x + dx) }]]);
    for (const j of restingAbove(stones, i, true)) moved.set(j, { ...stones[j], x: quantise(stones[j].x + dx) });
    if (!groupFits(stones, moved)) return null;
    return stones.map((t, j) => (moved.has(j) ? { ...t, ...pick(moved.get(j)!) } : t));
  }
  for (const pose of [q(target), q({ ...s, x: target.x, angle: target.angle }), q({ ...s, y: target.y, angle: target.angle })]) {
    if (poseFits(stones, i, pose)) return stones.map((t, j) => (j === i ? { ...t, ...pose } : t));
  }
  return null;
}

const pick = ({ x, y, angle }: Pose): Pose => ({ x, y, angle });

/**
 * RB4-S3 E (comparison prototype, not the default): the most a turn may lift the turned stone.
 * Separate from the 2 mm result-pose correction of RB4-S2.
 */
export const TURN_LIFT_MAX = 0.03;

/**
 * Turn loose stone i to `target.angle` at `target.x`, lifted straight up only as far as it must be to
 * clear the floor and every other stone: the lowest height from `target.y` up (0.1 mm grid, at most
 * TURN_LIFT_MAX) where the editor's own rules hold. Only stone i moves; nothing else is pushed.
 * Null when no such height exists (or the stone is fixed): the turn is refused, as before.
 */
export function turnLifted(stones: StoneSpec[], i: number, target: Pose): StoneSpec[] | null {
  const s = stones[i];
  if (s.fixed) return null;
  const at = (k: number) => q({ x: target.x, y: target.y + k * 0.0001, angle: target.angle });
  const fits = (k: number) => poseFits(stones, i, at(k));
  const max = Math.round(TURN_LIFT_MAX / 0.0001);
  let hit = -1;
  // 1 mm steps first, then back down 0.1 mm at a time to the lowest height that still fits.
  for (let k = 0; k <= max; k += 10) if (fits(k)) { hit = k; break; }
  if (hit < 0) return null;
  for (let k = hit - 1; k > hit - 10 && k >= 0 && fits(k); k -= 1) hit = k;
  const pose = at(hit);
  return stones.map((t, j) => (j === i ? { ...t, ...pose } : t));
}

/**
 * After stone `i` changed shape (or was taken away), lower it and the stones that rested on it
 * (directly or through others) back down, lowest first, keeping their x and angle. Stones that
 * did not rest on it are not touched.
 */
function relower(before: StoneSpec[], after: StoneSpec[], i: number, removed: boolean): StoneSpec[] {
  const above = restingAbove(before, i, false).sort((a, b) => before[a].y - before[b].y);
  const ids = new Set([...(removed ? [] : [before[i].id]), ...above.map((k) => before[k].id)]);
  const order = [...(removed ? [] : [before[i].id]), ...above.map((k) => before[k].id)];
  const out = after.slice();
  const settled = () => out.filter((s) => !ids.has(s.id));
  for (const id of order) {
    const k = out.findIndex((s) => s.id === id);
    const s = out[k];
    // Start a little above (25 cm clears any tray stone), so stones higher up elsewhere are not landed on.
    // With compound objects, a stone that is still clear where it is comes down from there (one set
    // under an arch stays under it); only one that now overlaps starts from above.
    const others = settled();
    const clear = (isCompound(s) || others.some(isCompound)) && others.every((o) => piecesOverlap(shapeAt(s), shapeAt(o)) <= OVERLAP_LIMIT);
    const pose = drop(s, { ...pick(s), y: clear ? s.y : s.y + 0.25 }, others);
    const next = { ...s, ...pose };
    out[k] = { ...next, fixed: next.fixed && touchesFloor(next) };
    ids.delete(id);
  }
  return out;
}

/**
 * How a stone sits on a face below it, as a turn relative to that face: 0 for shaped stones
 * (their bottom is level), the rest angle for a natural object (see restAngle).
 */
// A compound object (RB2-F3) rests on the hull of its outline (an arch stands on both feet).
export const seatTurn = (s: StoneSpec) => (s.kind === 'natural' ? restAngle(piecesOf(s).length > 1 ? convexHull(s.vertices) : s.vertices) : 0);

/** A new stone from a tray item (procedural or natural), not yet placed; a natural object comes turned to its rest angle. */
export function stoneFromTray(id: string, item: TrayItem): StoneSpec {
  if (item.asset) {
    const stone = naturalStone(id, { id: item.asset, version: naturalAsset(item.asset)?.version ?? 0, scale: item.scale ?? 1, mirror: item.mirror ?? false });
    if (stone) return { ...stone, angle: seatTurn(stone) };
    throw new Error(`Unknown natural object ${item.asset}`);
  }
  return makeStone(id, item.kind, item.material, item.width, item.height, item.seed);
}

/** Swap stone i for a tray stone (same id, same fixed state); re-lower it and what rested on it. */
export function swapStone(stones: StoneSpec[], i: number, item: TrayItem): StoneSpec[] {
  const fresh = stoneFromTray(stones[i].id, item);
  // Keep the old stone's place; turn the new one by how it sits (a natural object's rest angle) on top of the old turn less the old stone's own.
  const next = stones.map((s, j) => (j === i ? { ...fresh, ...pick(s), angle: wrapAngle(s.angle - seatTurn(s) + fresh.angle), fixed: s.fixed } : s));
  return relower(stones, next, i, false);
}

/** Where a new stone goes: on top of stone `on` (dropped at its x), or on the floor beside the rest. */
export type AddWhere = { on: number } | 'floor';

/** `reserved`: ids not in the scene that must not be reused (stones waiting to be recovered, RB4-S2). */
export function addStone(stones: StoneSpec[], item: TrayItem, where: AddWhere = { on: stones.length - 1 }, reserved: string[] = []): StoneSpec[] | null {
  if (stones.length + reserved.length >= MAX_STONES) return null;
  const used = new Set([...stones.map((s) => s.id), ...reserved]);
  let n = stones.length;
  while (used.has(`s${n}`)) n += 1;
  const fresh = stoneFromTray(`s${n}`, item);
  // An empty workshop has nothing to put a stone on: the first one goes onto the floor.
  if (where === 'floor' || stones.length === 0) return placeOnFloor(stones, fresh);
  const on = stones[where.on] ?? stones[stones.length - 1];
  // A natural object (or anything set on one) lies flush with the face under it, as the balance help would turn it.
  // On a compound object that is the highest upward face at its x (the top of an arch, the floor of a fork).
  const face = fresh.kind === 'natural' || on.kind === 'natural'
    ? (isCompound(on) ? topFaceBelow(placePolygon(on.vertices, on), on.x)?.angle ?? null : topFaceAngleAt(placePolygon(on.vertices, on), on.x))
    : null;
  const angle = face === null ? fresh.angle : quantise(face + fresh.angle);
  // From above everything: 3 m, or higher once the piece itself reaches up there.
  const pose = drop(fresh, { x: on.x, y: Math.max(3, ...stones.map((s) => s.y + 1)), angle }, stones);
  if (pose.y > WORK_AREA.y) return null;
  return [...stones, { ...fresh, ...pose }];
}

/** Put `fresh` on the floor at the nearest free spot to the centre (right side first, 5 mm steps, then 1 cm more space if it fits). */
function placeOnFloor(stones: StoneSpec[], fresh: StoneSpec): StoneSpec[] | null {
  const lift = -bottomOf(placePolygon(fresh.vertices, { x: 0, y: 0, angle: fresh.angle })) + 0.0002;
  const at = (x: number) => {
    const pose = q({ x, y: lift, angle: fresh.angle });
    const next = [...stones, { ...fresh, ...pose }];
    return groupFits(next, new Map([[stones.length, pose]])) ? next : null;
  };
  for (let k = 0; k <= 100; k += 1) {
    for (const x of k === 0 ? [0] : [k * 0.005, -k * 0.005]) {
      if (at(x)) return (x !== 0 && at(x + Math.sign(x) * 0.01)) || at(x);
    }
  }
  return null;
}

/**
 * Bring back a stone that was set aside after a check (RB4-S2): same id, shape and asset, loose,
 * turned the way it sits when new from the tray, put on the floor by the same rule as a new stone.
 * Null when its id is already in the scene (never twice) or there is no room.
 */
export function recoverStone(stones: StoneSpec[], stone: StoneSpec): StoneSpec[] | null {
  if (stones.length >= MAX_STONES || stones.some((s) => s.id === stone.id)) return null;
  return placeOnFloor(stones, { ...stone, x: 0, y: 0, angle: seatTurn(stone), fixed: false });
}

/** Take stone i away; stones that rested on it come down. At least two stones, one loose, remain. */
export function removeStone(stones: StoneSpec[], i: number): StoneSpec[] | null {
  if (stones.length <= 2) return null;
  const after = stones.filter((_, j) => j !== i);
  if (after.every((s) => s.fixed)) return null;
  return relower(stones, after, i, true);
}

/**
 * Fix a stone in place (it will not move in the check) or loosen it. Only a stone resting on
 * the floor can be fixed, and at least one stone must stay loose.
 */
export function setFixed(stones: StoneSpec[], i: number, fixed: boolean): StoneSpec[] | null {
  const s = stones[i];
  if (s.fixed === fixed) return null;
  if (fixed && (!touchesFloor(s) || stones.every((t, j) => j === i || t.fixed))) return null;
  return stones.map((t, j) => (j === i ? { ...t, fixed } : t));
}

// ── Gentle placement (J0.1) ─────────────────────────────────────────────────────────────────────
// Editing help only: a loose stone is lowered straight down (x and angle kept, nothing else moves),
// the same drop the agent `drop` placement uses (0.2 mm of air). No physics, no glue, no turning.

/** G1: a released stone this close above what is under it comes down onto it; higher up it stays where it is. */
export const LAND_RANGE = 0.03;

/**
 * Where loose stone i would come to rest if lowered straight down from its pose: the pose and how far
 * it would come down (m). Null for a fixed stone, or when the lowered pose breaks an editor rule.
 */
export function landingOf(stones: StoneSpec[], i: number): { pose: Pose; fall: number } | null {
  const s = stones[i];
  if (!s || s.fixed) return null;
  const pose = q(drop(s, pick(s), stones.filter((_, j) => j !== i)));
  if (!poseFits(stones, i, pose)) return null;
  return { pose, fall: quantise(s.y - pose.y) };
}

/**
 * G1: lower loose stone i onto the surface beneath it when it hangs at most `range` above it (a
 * released drag). Null when it already rests (less than 0.1 mm to go), is higher than `range`, is
 * fixed, or cannot be lowered within the editor's rules: then nothing changes.
 */
export function landStone(stones: StoneSpec[], i: number, range = LAND_RANGE): StoneSpec[] | null {
  const l = landingOf(stones, i);
  if (!l || l.fall < 0.0001 || l.fall > range) return null;
  return stones.map((t, j) => (j === i ? { ...t, ...l.pose } : t));
}

/** G4: how far a stone may be lifted to get over what lies at the new x before it is lowered (above any work-area stack). */
const SETTLE_LIFT_MAX: number = WORK_AREA.y;

/**
 * G4: put loose stone i at `x` (angle kept) and lower it onto what is beneath there. When the stone at
 * its present height would overlap something at the new x, it is first lifted (1 mm steps) to the
 * lowest height that is clear, then lowered. Only stone i moves. Null when no such pose exists.
 */
export function settleAtX(stones: StoneSpec[], i: number, x: number): StoneSpec[] | null {
  const s = stones[i];
  if (!s || s.fixed) return null;
  const at = (y: number): Pose => q({ x, y, angle: s.angle });
  let start: Pose | null = null;
  for (let k = 0; k * 0.001 <= SETTLE_LIFT_MAX; k += 1) {
    const p = at(s.y + k * 0.001);
    if (p.y > WORK_AREA.y) break;
    if (poseFits(stones, i, p)) { start = p; break; }
  }
  if (!start) return null;
  const moved = stones.map((t, j) => (j === i ? { ...t, ...start } : t));
  return landStone(moved, i, Infinity) ?? moved;
}

/** Whether `setFixed(stones, i, true)` would be allowed. */
export const canFix = (stones: StoneSpec[], i: number) => !stones[i].fixed && touchesFloor(stones[i]) && stones.some((t, j) => j !== i && !t.fixed);

export interface Suggestion {
  pose: Pose;
  /** What the suggestion changes, so the page can say it in words before it is applied. */
  lowers: number;
  turns: number;
}

/**
 * Placement help for stone i: lower it straight down onto the surface beneath and, if that
 * surface is sloped, turn it to lie flush. Returns null when it already rests that way.
 * The suggestion is only shown; nothing moves until the person applies it.
 */
export function suggestPlacement(stones: StoneSpec[], i: number): Suggestion | null {
  const s = stones[i];
  if (s.fixed) return null;
  const others = stones.filter((_, j) => j !== i);
  const compound = stones.some(isCompound);
  // Start the drop 2 cm up (so a stone sunk a little comes back up). Under an arch's span or between
  // a fork's arms that lift may already hit the compound object: then start where the stone is.
  const lift = (pose: Pose) => {
    const up = { ...pose, y: s.y + 0.02 };
    if (!compound) return up;
    const fits = (p: Pose) => others.every((o) => piecesOverlap(shapeAt(s, p), shapeAt(o)) <= OVERLAP_LIMIT);
    return fits(up) || !fits({ ...pose, y: s.y }) ? up : { ...pose, y: s.y };
  };
  let support: Vec[] | null;
  let faceAngle: number;
  if (compound) {
    // The face under the stone's centre, per object: for a compound one the highest upward face below
    // the stone (the floor of a hollow, not the rim above it).
    const bottom = bottomOf(placePolygon(s.vertices, s));
    let best: { y: number; angle: number; k: number } | null = null;
    others.forEach((o, k) => {
      const placed = placePolygon(o.vertices, o);
      let f: { y: number; angle: number } | null;
      if (isCompound(o)) f = topFaceBelow(placed, s.x, bottom + 0.02);
      else {
        const y = surfaceY(placed, s.x, true);
        f = y !== null && y <= bottom + 0.02 ? { y, angle: topFaceAngleAt(placed, s.x) ?? topFaceAngle(placed) } : null;
        if (f && s.kind !== 'natural' && o.kind !== 'natural') f.angle = topFaceAngle(placed);
      }
      if (f && (best === null || f.y > best.y)) best = { ...f, k };
    });
    const found = best as { y: number; angle: number; k: number } | null;
    support = found ? placePolygon(others[found.k].vertices, others[found.k]) : null;
    faceAngle = found ? found.angle : 0;
  } else {
    const below = supportBeneath(placedOf(others), s.x, placePolygon(s.vertices, s));
    support = below === null ? null : placedOf(others)[below];
    // Shaped stones have one flat top, so lie flush with the widest face; a natural object's top is
    // irregular, so lie flush with the face actually under the stone.
    const irregular = s.kind === 'natural' || (below !== null && others[below].kind === 'natural');
    faceAngle = support ? (irregular ? topFaceAngleAt(support, s.x) ?? topFaceAngle(support) : topFaceAngle(support)) : 0;
  }
  // Nothing directly under the centre: either it spans two stones (keep its angle) or it is
  // headed for the floor (lie level).
  const spanning = !support && bottomOf(placePolygon(s.vertices, drop(s, lift(pick(s)), others))) > CONTACT;
  const seat = seatTurn(s);
  const angle = support ? wrapAngle(faceAngle + seat) : spanning ? s.angle : seat;
  const pose = drop(s, lift({ x: s.x, y: s.y, angle }), others);
  const lowers = s.y - pose.y;
  const turns = wrapAngle(angle - s.angle);
  if (Math.abs(lowers) < 0.0008 && Math.abs(turns) < 0.004) return null;
  const candidate = stones.map((t, j) => (j === i ? { ...t, ...pose } : t));
  if (!poseFits(candidate, i, pose)) return null;
  return { pose, lowers: quantise(lowers), turns: quantise(turns) };
}

/** Index of the stone whose top surface lies highest directly beneath x (and below the moving stone). */
function supportBeneath(others: Vec[][], x: number, moving: Vec[]): number | null {
  const bottom = Math.min(...moving.map((v) => v[1]));
  let best: number | null = null;
  let bestY = -Infinity;
  others.forEach((poly, k) => {
    const y = surfaceY(poly, x, true);
    if (y !== null && y <= bottom + 0.02 && y > bestY) {
      best = k;
      bestY = y;
    }
  });
  return best;
}
