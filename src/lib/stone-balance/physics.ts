// Stone Balance Studio — the balance check, run on Rapier 2D (deterministic build).
// This is a numerical check of a 2D rigid-body model under stated conditions, not a proof
// that a real stack would stand. The result says what held, for how long, and why not.

import { piecesOf, type StoneBalanceRecipe } from './recipe';
import { layersOf } from './editor';
import type { Vec } from './geometry';
import { createContactReader, FLOOR, type ContactFrame } from './contacts';

type Rapier = typeof import('@dimforge/rapier2d-deterministic-compat');
type World = InstanceType<Rapier['World']>;
type RigidBody = ReturnType<World['createRigidBody']>;

export const ENGINE = 'rapier2d-deterministic-compat@0.21.0';

/** Every number that decides a verdict lives here and is versioned with the result. */
export const PHYSICS = {
  // sb-physics-2: fixed stones come from the recipe (not index 0), and the nudge goes to each of
  // the highest loose stones instead of only the top one, and each material has its own density
  // (all stone 2600 as before; wood for branches). Every other number is as in sb-physics-1.
  id: 'sb-physics-2',
  dt: 1 / 120,
  gravity: 9.81,
  /**
   * 2D areal density, kg/m² (only ratios matter for balance). Wood ~700 against stone ~2600:
   * a branch is about a quarter as heavy as a stone of the same outline.
   */
  density: { basalt: 2600, granite: 2600, sandstone: 2600, wood: 700 },
  friction: 0.7,
  restitution: 0.02,
  solverIterations: 8,
  holdSeconds: 20,
  /** Nudge: a sideways velocity change given to one loose stone, then watched for this long. */
  nudgeSpeed: 0.04,
  nudgeSeconds: 5,
  /** How many loose stones get nudged (highest centre of mass first), each left and right. */
  nudgeStones: 3,
  /** A stone has failed once it has moved or turned more than this from where it started. */
  maxShift: 0.01,
  maxTurn: (3 * Math.PI) / 180,
  /** After a nudge the stack may wobble, but must come back close to where it was. */
  nudgeMaxShift: 0.015,
  nudgeMaxTurn: (5 * Math.PI) / 180,
} as const;

/**
 * Tall and large pieces. Rapier's contacts are slightly soft (30 Hz): each stone sinks a little into the one
 * below, and that adds up with the square of the height. From about 5 layers a sound, straight tower sank past
 * maxShift and was reported as failed (8 layers: 26 mm, 50 layers: 1 m). Here the contacts are 16x stiffer in
 * frequency with more solver steps. Same density, friction, nudge and limits; on pieces up to 4 layers, at the
 * support edge and at the friction angle both give the same verdict (scripts/check-stone-tall.mjs).
 * Small pieces keep sb-physics-2 unchanged, so saved results and hashes stay the same.
 */
export const FIRM = {
  id: 'sb-physics-3',
  contactFrequency: 480,
  solverIterations: 16,
  /** Pieces with more stones or layers than this are always checked this way. */
  aboveStones: 8,
  aboveLayers: 5,
  /** A piece this many layers high that does not pass sb-physics-2 is checked again this way. */
  recheckLayers: 5,
  /**
   * Extra movement allowed per layer (m) before a stone counts as moved: closing the 0.2 mm of placement air
   * makes a tall piece lean a little and stop. Measured: towers that stand stop within 2 mm per layer (12–20
   * layers), falling ones move by tens of centimetres. The turn limits stay as they are.
   */
  settlePerLayer: 0.0015,
} as const;

export type BalanceStatus =
  | 'holds-nudge' // stood 20 s and came back after a small push either way
  | 'holds' // stood 20 s untouched, but a small push knocks it over
  | 'retune' // moved during the 20 s
  | 'unchecked';

export type FailReason = 'floating' | 'tipped' | 'slid';

export interface StoneTrace {
  id: string;
  shift: number;
  turn: number;
}

export interface BalanceResult {
  engine: string;
  physics: string;
  status: BalanceStatus;
  /** Model seconds the stack stood untouched (= holdSeconds when it held). */
  heldSeconds: number;
  failed?: { stone: string; reason: FailReason; at: number };
  /** Each nudged stone and whether the stack came back after the push to each side. */
  nudge?: { stone: string; left: boolean; right: boolean }[];
  stones: StoneTrace[];
  /** FNV-1a over the final poses, for checking the same version reproduces the same run. */
  stateHash: string;
  steps: number;
}

let rapierPromise: Promise<Rapier> | null = null;

export function loadRapier(): Promise<Rapier> {
  rapierPromise ??= import('@dimforge/rapier2d-deterministic-compat').then(async (mod) => {
    const R = ((mod as unknown as { default?: Rapier }).default ?? mod) as Rapier;
    await R.init();
    return R;
  });
  return rapierPromise;
}

interface Built {
  world: World;
  bodies: RigidBody[];
  floor: RigidBody;
}

/** Whether a piece goes straight to the firm solver (see FIRM). */
export function needsFirm(recipe: StoneBalanceRecipe): boolean {
  return recipe.stones.length > FIRM.aboveStones || Math.max(0, ...layersOf(recipe.stones)) > FIRM.aboveLayers;
}

/** Per stone, how far it may settle on top of the shift limits (0 for the small-piece solver). */
export function settleAllowance(recipe: StoneBalanceRecipe, firm = needsFirm(recipe)): number[] {
  return firm ? layersOf(recipe.stones).map((n) => n * FIRM.settlePerLayer) : recipe.stones.map(() => 0);
}

/** Solver settings live on the world and are set again after a snapshot is restored. */
function tune(world: World, firm: boolean) {
  world.timestep = PHYSICS.dt;
  world.numSolverIterations = firm ? FIRM.solverIterations : PHYSICS.solverIterations;
  if (firm) world.integrationParameters.contact_natural_frequency = FIRM.contactFrequency;
}

function build(R: Rapier, recipe: StoneBalanceRecipe, firm: boolean): Built {
  const P = PHYSICS;
  const world = new R.World({ x: 0, y: -P.gravity });
  tune(world, firm);
  // Floor: the half-plane y ≤ 0. (It was a 10 m × 1 m box: Rapier then sometimes made no contact
  // for a shape set just above it until it had sunk ~2 cm — RB2-F3-2. Same runs for the presets.)
  const floor = world.createRigidBody(R.RigidBodyDesc.fixed());
  world.createCollider(R.ColliderDesc.halfspace({ x: 0, y: 1 }).setFriction(P.friction).setRestitution(P.restitution), floor);
  const bodies = recipe.stones.map((stone) => {
    const desc = (stone.fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic().setCanSleep(false))
      .setTranslation(stone.x, stone.y)
      .setRotation(stone.angle);
    const pieces = piecesOf(stone);
    // Compound natural object (RB2-F3): mass, centre of mass and inertia from its real (concave)
    // outline, given to the body; the pieces only collide (density 0), so slight overlaps between
    // their hulls are never counted twice. Single-piece stones are built exactly as before.
    if (pieces.length > 1 && !stone.fixed) {
      const m = massOf(stone.vertices, P.density[stone.material]);
      desc.setAdditionalMassProperties(m.mass, { x: m.cx, y: m.cy }, m.inertia);
    }
    const body = world.createRigidBody(desc);
    for (const piece of pieces) {
      const collider = R.ColliderDesc.convexHull(new Float32Array(piece.flat()));
      if (!collider) throw new Error(`Stone ${stone.id}: outline is not a valid convex hull.`);
      world.createCollider(collider.setDensity(pieces.length > 1 ? 0 : P.density[stone.material]).setFriction(P.friction).setRestitution(P.restitution), body);
    }
    return body;
  });
  return { world, bodies, floor };
}

/** Mass, centre of mass and inertia about it of a uniform simple polygon (2D areal density). */
export function massOf(poly: Vec[], density: number) {
  let a = 0, cx = 0, cy = 0, j = 0;
  poly.forEach((v, i) => {
    const w = poly[(i + 1) % poly.length];
    const c = v[0] * w[1] - w[0] * v[1];
    a += c; cx += (v[0] + w[0]) * c; cy += (v[1] + w[1]) * c;
    j += c * (v[0] * v[0] + v[0] * w[0] + w[0] * w[0] + v[1] * v[1] + v[1] * w[1] + w[1] * w[1]);
  });
  a /= 2; cx /= 6 * a; cy /= 6 * a; j /= 12;
  return { mass: density * a, cx, cy, inertia: density * (j - a * (cx * cx + cy * cy)) };
}

function angleDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

interface WatchResult { failed: { index: number; step: number; dx: number; dy: number; turn: number } | null; traces: StoneTrace[] }
/** Steps between pauses of a sliced check. Measured (F5-S3, Node): 60 steps took 36–50 ms on natural presets, so 15 (≈ 10 ms). Results do not depend on it. */
const SLICE = 15;

/** Runs `steps` steps; returns the first stone to exceed the limits, and the largest drift seen. Pauses (yields) every SLICE steps. */
function* watch(built: Pick<Built, 'world' | 'bodies'>, recipe: StoneBalanceRecipe, steps: number, maxShift: number, maxTurn: number, settle: number[], settleAtEnd = false): Generator<void, WatchResult, void> {
  const { world, bodies } = built;
  const traces: StoneTrace[] = recipe.stones.map((s) => ({ id: s.id, shift: 0, turn: 0 }));
  let failed: { index: number; step: number; dx: number; dy: number; turn: number } | null = null;
  for (let step = 1; step <= steps; step += 1) {
    world.step();
    if (settleAtEnd && step < steps) { // nudge test: only the resting state at the end counts
      if (step % SLICE === 0) yield;
      continue;
    }
    for (let i = 0; i < bodies.length; i += 1) {
      if (recipe.stones[i].fixed) continue;
      const p = bodies[i].translation();
      const s = recipe.stones[i];
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const shift = Math.hypot(dx, dy);
      const turn = angleDiff(bodies[i].rotation(), s.angle);
      traces[i].shift = Math.max(traces[i].shift, shift);
      traces[i].turn = Math.max(traces[i].turn, turn);
      if (!failed && (shift > maxShift + settle[i] || turn > maxTurn)) failed = { index: i, step, dx, dy, turn };
    }
    if (failed && !settleAtEnd) break;
    if (step % SLICE === 0) yield;
  }
  return { failed, traces };
}

function classify(f: { step: number; dx: number; dy: number; turn: number }): FailReason {
  const t = f.step * PHYSICS.dt;
  if (t < 0.4 && f.dy < 0 && Math.abs(f.dy) > Math.abs(f.dx) && f.turn < PHYSICS.maxTurn) return 'floating';
  if (f.turn >= PHYSICS.maxTurn) return 'tipped';
  return 'slid';
}

function hashPoses(bodies: RigidBody[]): string {
  let h = 0x811c9dc5;
  const buf = new DataView(new ArrayBuffer(8));
  for (const body of bodies) {
    const p = body.translation();
    for (const v of [p.x, p.y, body.rotation()]) {
      buf.setFloat64(0, v);
      for (let k = 0; k < 8; k += 1) {
        h ^= buf.getUint8(k);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
    }
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Full check: 20 s untouched, then (if it held) a small push left and right from the original
 * state, given in turn to each of the highest loose stones (up to PHYSICS.nudgeStones).
 */
export async function checkBalance(recipe: StoneBalanceRecipe): Promise<BalanceResult> {
  const R = await loadRapier();
  const run = checkSteps(R, recipe);
  for (let r = run.next(); ; r = run.next()) if (r.done) return r.value;
}

/**
 * The same check in slices, for the page (RB2-F5): `pause` is awaited between slices so the page
 * stays responsive, and `signal` stops it (every world is freed). Same steps in the same order as
 * checkBalance, so the same result and state hash.
 */
export async function checkBalanceSliced(recipe: StoneBalanceRecipe, pause: () => Promise<void>, signal?: AbortSignal): Promise<BalanceResult | null> {
  const R = await loadRapier();
  const run = checkSteps(R, recipe);
  try {
    for (let r = run.next(); ; r = run.next()) {
      if (r.done) return r.value;
      if (signal?.aborted) return null;
      await pause();
      if (signal?.aborted) return null;
    }
  } finally {
    run.return(undefined as never); // frees the world if stopped early
  }
}

function* checkSteps(R: Rapier, recipe: StoneBalanceRecipe): Generator<void, BalanceResult, void> {
  if (needsFirm(recipe)) return yield* checkWith(R, recipe, true);
  const result = yield* checkWith(R, recipe, false);
  if (result.status === 'holds-nudge' || Math.max(0, ...layersOf(recipe.stones)) < FIRM.recheckLayers) return result;
  return yield* checkWith(R, recipe, true);
}

function* checkWith(R: Rapier, recipe: StoneBalanceRecipe, firm: boolean): Generator<void, BalanceResult, void> {
  const physics = firm ? FIRM.id : PHYSICS.id;
  const settle = settleAllowance(recipe, firm);
  const P = PHYSICS;
  const holdSteps = Math.round(P.holdSeconds / P.dt);
  const built = build(R, recipe, firm);
  let snapshot: ReturnType<World['takeSnapshot']>;
  let hold: WatchResult;
  let stateHash: string;
  try {
    snapshot = built.world.takeSnapshot();
    hold = yield* watch(built, recipe, holdSteps, P.maxShift, P.maxTurn, settle);
    stateHash = hashPoses(built.bodies);
  } finally {
    built.world.free();
  }
  let steps = hold.failed ? hold.failed.step : holdSteps;

  if (hold.failed) {
    const f = hold.failed;
    return {
      engine: ENGINE, physics, status: 'retune', heldSeconds: round(f.step * P.dt),
      failed: { stone: recipe.stones[f.index].id, reason: classify(f), at: round(f.step * P.dt) },
      stones: hold.traces.map(roundTrace), stateHash, steps,
    };
  }

  // Highest centres of mass first among the loose stones; ties keep recipe order.
  const targets = nudgeTargets(recipe);
  const nudgeSteps = Math.round(P.nudgeSeconds / P.dt);
  function* pushed(index: number, dir: 1 | -1) {
    const world = R.World.restoreSnapshot(snapshot);
    tune(world, firm);
    const ordered = recipe.stones.map((_, i) => world.getRigidBody(built.bodies[i].handle));
    const target = ordered[index];
    target.applyImpulse({ x: dir * P.nudgeSpeed * target.mass(), y: 0 }, true);
    try {
      const r = yield* watch({ world, bodies: ordered }, recipe, nudgeSteps, P.nudgeMaxShift, P.nudgeMaxTurn, settle, true);
      steps += nudgeSteps;
      return !r.failed;
    } finally {
      world.free();
    }
  }
  const nudge: { stone: string; left: boolean; right: boolean }[] = [];
  for (const i of targets) {
    const left = yield* pushed(i, -1);
    const right = yield* pushed(i, 1);
    nudge.push({ stone: recipe.stones[i].id, left, right });
  }
  return {
    engine: ENGINE, physics, status: nudge.every((n) => n.left && n.right) ? 'holds-nudge' : 'holds', heldSeconds: P.holdSeconds,
    nudge, stones: hold.traces.map(roundTrace), stateHash, steps,
  };
}

/** Indices of the stones the nudge test pushes: loose stones, highest centre of mass first. */
export function nudgeTargets(recipe: StoneBalanceRecipe): number[] {
  return recipe.stones
    .map((s, i) => ({ i, y: s.y, fixed: s.fixed }))
    .filter((s) => !s.fixed)
    .sort((a, b) => b.y - a.y || a.i - b.i)
    .slice(0, PHYSICS.nudgeStones)
    .map((s) => s.i);
}

export interface Simulation {
  /** Advance one fixed step (PHYSICS.dt). */
  step(): void;
  poses(): { x: number; y: number; angle: number }[];
  /** Impacts and slides seen since the last call (only when created with `contacts: true`). */
  drainContacts(): ContactFrame;
  free(): void;
}

/**
 * Same world as the check, stepped by the caller — used to show what the check saw.
 * With `contacts`, each step is also read for impacts and slides (read-only; the run is unchanged).
 * `physics`: the version a result names, so the replay runs the same way (default: chosen from the piece).
 */
export async function createSimulation(recipe: StoneBalanceRecipe, options: { contacts?: boolean; physics?: string } = {}): Promise<Simulation> {
  const R = await loadRapier();
  const { world, bodies, floor } = build(R, recipe, options.physics ? options.physics === FIRM.id : needsFirm(recipe));
  const reader = options.contacts
    ? createContactReader(world, [
      { index: FLOOR, body: floor, colliders: [floor.collider(0)], fixed: true },
      ...bodies.map((body, index) => ({ index, body, colliders: Array.from({ length: body.numColliders() }, (_, k) => body.collider(k)), fixed: recipe.stones[index].fixed })),
    ])
    : null;
  let pending: ContactFrame = { impacts: [], slides: [] };
  let freed = false;
  return {
    step: () => {
      if (freed) return;
      reader?.before();
      world.step();
      if (reader) {
        const f = reader.after();
        pending.impacts.push(...f.impacts);
        // Slides are a state, not an event: keep only the latest step's.
        pending.slides = f.slides;
      }
    },
    poses: () => bodies.map((b) => { const p = b.translation(); return { x: p.x, y: p.y, angle: b.rotation() }; }),
    drainContacts: () => { const out = pending; pending = { impacts: [], slides: [] }; return out; },
    free: () => { if (!freed) { freed = true; world.free(); } },
  };
}

const round = (v: number) => Math.round(v * 1000) / 1000;
const roundTrace = (t: StoneTrace): StoneTrace => ({ id: t.id, shift: round(t.shift), turn: round(t.turn) });
