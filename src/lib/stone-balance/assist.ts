// Rock Balancing Studio — balance assistance (RB2-F5). Pure module (no DOM, no audio): the page,
// the checks and later MCP share it. It helps a person find a balance; it never completes one for
// them, never moves anything but the selected object, and never calls a pose "stable" unless the
// official check (physics.ts) said so.
//
// Two parts:
// - analyzeContacts: where the selected object touches others (its real collider pieces), which of
//   those touches hold it up, and whether its centre of mass lies over them. An explanation, an
//   estimate from the geometry, not the engine's contact solver.
// - searchPlacement: a bounded local search around the current pose, verified by the engine.

import { dropPieces, placePolygon, quantise, wrapAngle, type Pose, type Vec } from './geometry';
import { poseFits } from './editor';
import { piecesOf, recipe, type StoneSpec } from './recipe';
import { checkBalanceSliced, createSimulation, PHYSICS, settleAllowance, type BalanceResult, type BalanceStatus } from './physics';

/**
 * Two surfaces closer than this count as touching (2 mm): the drop helper leaves 0.2 mm of air,
 * the editor's "resting on" uses 2 mm, and the recipe allows 2 mm of overlap.
 */
export const CONTACT_TOLERANCE = 0.002;
/** A support face steeper than this (from level) is a slope: about half the 35° friction angle. */
export const SLOPE_ANGLE = (17.5 * Math.PI) / 180;
const FLOOR = -1;

export interface ContactPoint {
  x: number;
  y: number;
  /** The object touched (index), or -1 for the floor. */
  with: number;
  /** Estimated direction the touch pushes the selected object (unit vector, from the nearest face). */
  normal: Vec;
  /** Distance between the surfaces (m); ≤ CONTACT_TOLERANCE. */
  gap: number;
}

export type SupportKind = 'none' | 'floor' | 'single' | 'multiple' | 'slope' | 'side';

export interface ContactAnalysis {
  /** Centre of mass (the outline's centroid is the object's origin). */
  com: Vec;
  contacts: ContactPoint[];
  /** Objects holding it up (contacts that push upward), -1 = floor. */
  supports: number[];
  /** Left and right ends of the supporting contacts, or null. */
  span: [number, number] | null;
  /** Centre of mass over the supporting span (null without support). Says nothing about the whole stack. */
  comInside: boolean | null;
  kind: SupportKind;
  /** Steepest supporting face, radians from level. */
  steepest: number;
}

const placedPieces = (s: StoneSpec, pose: Pose = s) => piecesOf(s).map((p) => placePolygon(p, pose));

/** Nearest point on segment ab to p, and the distance. */
function nearest(p: Vec, a: Vec, b: Vec): { q: Vec; d: number } {
  const ex = b[0] - a[0], ey = b[1] - a[1];
  const len2 = ex * ex + ey * ey || 1e-12;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / len2));
  const q: Vec = [a[0] + t * ex, a[1] + t * ey];
  return { q, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}

/** Closest edge of a counter-clockwise convex piece to p: distance and the edge's outward normal. */
function closestEdge(p: Vec, piece: Vec[]): { d: number; normal: Vec } {
  let best = { d: Infinity, normal: [0, 1] as Vec };
  for (let k = 0; k < piece.length; k += 1) {
    const a = piece[k], b = piece[(k + 1) % piece.length];
    const { d } = nearest(p, a, b);
    if (d < best.d) {
      const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
      best = { d, normal: [ey / l, -ex / l] }; // outward for counter-clockwise order
    }
  }
  return best;
}

/**
 * Contacts of object i with the floor and the other objects, from the real collider pieces (a
 * compound object's parts, never its hull or picture). Points closer than 2 mm to each other are
 * merged, so a touch on the seam between two parts of a compound object counts once.
 */
export function analyzeContacts(stones: StoneSpec[], i: number, pose: Pose = stones[i]): ContactAnalysis {
  const s = stones[i];
  const mine = placedPieces(s, pose);
  const raw: ContactPoint[] = [];
  for (const piece of mine) for (const v of piece) if (v[1] <= CONTACT_TOLERANCE) raw.push({ x: v[0], y: v[1], with: FLOOR, normal: [0, 1], gap: Math.max(0, v[1]) });
  stones.forEach((o, j) => {
    if (j === i) return;
    const theirs = placedPieces(o);
    for (const piece of mine) for (const v of piece) for (const q of theirs) {
      const e = closestEdge(v, q);
      if (e.d <= CONTACT_TOLERANCE) raw.push({ x: v[0], y: v[1], with: j, normal: e.normal, gap: e.d });
    }
    // Their corners pressing on my faces: the push on me is against my face's outward normal.
    for (const q of theirs) for (const v of q) for (const piece of mine) {
      const e = closestEdge(v, piece);
      if (e.d <= CONTACT_TOLERANCE) raw.push({ x: v[0], y: v[1], with: j, normal: [-e.normal[0], -e.normal[1]], gap: e.d });
    }
  });
  const contacts: ContactPoint[] = [];
  for (const c of raw.sort((a, b) => a.with - b.with || a.x - b.x || a.y - b.y)) {
    if (!contacts.some((k) => k.with === c.with && Math.hypot(k.x - c.x, k.y - c.y) < CONTACT_TOLERANCE)) contacts.push(c);
  }
  const up = contacts.filter((c) => c.normal[1] > Math.cos((60 * Math.PI) / 180));
  const supports = [...new Set(up.map((c) => c.with))];
  const span: [number, number] | null = up.length ? [Math.min(...up.map((c) => c.x)), Math.max(...up.map((c) => c.x))] : null;
  const steepest = up.length ? Math.max(...up.map((c) => Math.acos(Math.min(1, c.normal[1])))) : 0;
  const com: Vec = [pose.x, pose.y];
  const comInside = span ? com[0] > span[0] + 0.001 && com[0] < span[1] - 0.001 : null;
  const kind: SupportKind = contacts.length === 0 ? 'none'
    : up.length === 0 ? 'side'
      : supports.length > 1 ? 'multiple'
        : supports[0] === FLOOR ? 'floor'
          : steepest > SLOPE_ANGLE ? 'slope' : 'single';
  return { com, contacts, supports, span, comInside, kind, steepest };
}

// ── Local search ───────────────────────────────────────────────────────────────────────────

export interface AssistBudget {
  /** Poses looked at geometrically (overlap, support, centre of mass). */
  maxCandidates: number;
  /** Poses run in the engine (short settle runs); the official checks are counted apart. */
  maxPhysicsRuns: number;
  /** Official checks on candidates (each about 0.2 s). */
  maxOfficialChecks: number;
  /** Hard limit: past it the search stops and says so. */
  timeoutMs: number;
}
export const DEFAULT_BUDGET: AssistBudget = { maxCandidates: 128, maxPhysicsRuns: 12, maxOfficialChecks: 3, timeoutMs: 5000 };

/** Search window around the current pose. */
export const WINDOW = { x: 0.02, yUp: 0.01, yDown: 0.02, angle: (10 * Math.PI) / 180 };

export type Verification = 'official-pass' | 'official-fail' | 'unverified';
/** Why a search ended as it did. tipped / slid / floating / others-moved are observed in engine runs of nearby spots. */
export type AssistCode = 'fixed' | 'already-holds' | 'no-support' | 'side-only' | 'slope' | 'tipped' | 'slid' | 'floating' | 'others-moved' | 'holds-only' | 'no-candidate' | 'timeout';

export interface AssistCandidate {
  pose: Pose;
  verification: Verification;
  /** Official grade when checked. */
  status?: BalanceStatus;
  diagnostics: AssistCode[];
}

export interface AssistRequest {
  stones: readonly StoneSpec[];
  index: number;
  /** Anything that changes when the scene or the selection does; echoed back to drop stale results. */
  revision: string;
  budget?: Partial<AssistBudget>;
}

export interface AssistResult {
  revision: string;
  status: 'found' | 'none' | 'timeout' | 'cancelled' | 'error';
  candidates: AssistCandidate[];
  /** The official verdict of the scene as it is (for comparing with the suggestion). */
  original?: { status: BalanceStatus; failed?: BalanceResult['failed'] };
  diagnostics: AssistCode[];
  metrics: { candidates: number; physicsRuns: number; officialChecks: number; elapsedMs: number };
}

export interface AssistRuntime {
  /** Awaited between slices of engine work (the page passes a frame yield). */
  pause: () => Promise<void>;
  signal?: AbortSignal;
  now?: () => number;
}

interface Scored { pose: Pose; cost: number; analysis: ContactAnalysis }

/**
 * Candidate poses near the current one, in a fixed order: x and turn on a coarse grid, then a fine
 * grid around the three best. Each pose starts 1 cm above the object's height and is lowered straight
 * down onto what is beneath it from there (not from the top of the scene), so a stone in a hollow or
 * under an arch stays there and sideways and diagonal moves are covered.
 */
function* candidatePoses(s: StoneSpec, others: StoneSpec[]): Generator<Pose> {
  const steps = (half: number, n: number) => [0, ...Array.from({ length: n }, (_, k) => [-(k + 1), k + 1]).flat()].map((k) => (k * half) / n);
  const others3 = others.map((o) => placedPieces(o));
  const lower = (x: number, angle: number): Pose => {
    const start = { x: quantise(s.x + x), y: quantise(s.y + WINDOW.yUp), angle: wrapAngle(quantise(s.angle + angle)) };
    return dropPieces(piecesOf(s), start, others3);
  };
  for (const dx of steps(WINDOW.x, 4)) for (const da of steps(WINDOW.angle, 3)) yield lower(dx, da);
}

/** Heuristic order (lower is better): change from the original, and how far the centre of mass sits inside its support. Not a probability. */
function score(s: StoneSpec, pose: Pose, a: ContactAnalysis, originalSupports: number[]): number {
  const change = Math.abs(pose.x - s.x) / WINDOW.x + Math.abs(wrapAngle(pose.angle - s.angle)) / WINDOW.angle + Math.abs(pose.y - s.y) / WINDOW.yDown;
  const [l, r] = a.span ?? [0, 0];
  const margin = Math.min(a.com[0] - l, r - a.com[0]); // metres inside the nearer end
  const kept = originalSupports.every((k) => a.supports.includes(k)) ? 0 : 0.5;
  return change * 0.5 - Math.min(margin, 0.02) * 50 + a.steepest + kept;
}

/**
 * Short engine run (1 s) of the scene with the candidate: null when cancelled, otherwise what was
 * observed — nothing left the check's limits (ok), or the first object that did and how (turned past
 * the limit = tipped, otherwise slid). An observation of this run, not the official verdict.
 */
async function settles(stones: StoneSpec[], rt: AssistRuntime): Promise<{ ok: true } | { ok: false; index: number; how: 'tipped' | 'slid' } | null> {
  const sim = await createSimulation(recipe(stones));
  try {
    const steps = Math.round(1 / PHYSICS.dt);
    for (let k = 1; k <= steps; k += 1) {
      sim.step();
      if (k % 15 === 0) {
        await rt.pause();
        if (rt.signal?.aborted) return null;
      }
    }
    const poses = sim.poses();
    const settle = settleAllowance(recipe(stones));
    for (let i = 0; i < stones.length; i += 1) {
      const s = stones[i];
      if (s.fixed) continue;
      const turn = Math.abs(wrapAngle(poses[i].angle - s.angle));
      if (turn > PHYSICS.maxTurn) return { ok: false, index: i, how: 'tipped' };
      if (Math.hypot(poses[i].x - s.x, poses[i].y - s.y) > PHYSICS.maxShift + settle[i]) return { ok: false, index: i, how: 'slid' };
    }
    return { ok: true };
  } finally {
    sim.free();
  }
}

const reasonCode = (r: BalanceResult, selectedId: string): AssistCode =>
  r.failed ? (r.failed.stone === selectedId ? r.failed.reason : 'others-moved') : r.status === 'holds' ? 'holds-only' : 'no-candidate';

/**
 * Look for a better pose of the selected object near where it is. Only that object moves; size,
 * facing, material and every other object stay as they are. Returns at most one suggestion, and only
 * one the official check passed ('holds-nudge' first, then 'holds'); otherwise 'none' or 'timeout'
 * and the scene is left as it was. Same scene and budget, run to the end: same result.
 */
export async function searchPlacement(req: AssistRequest, rt: AssistRuntime): Promise<AssistResult> {
  const now = rt.now ?? (() => Date.now());
  const t0 = now();
  const budget = { ...DEFAULT_BUDGET, ...req.budget };
  const metrics = { candidates: 0, physicsRuns: 0, officialChecks: 0, elapsedMs: 0 };
  const stones = req.stones.slice();
  const s = stones[req.index];
  const done = (status: AssistResult['status'], extra: Partial<AssistResult> = {}): AssistResult => ({ revision: req.revision, status, candidates: [], diagnostics: [], ...extra, metrics: { ...metrics, elapsedMs: Math.round(now() - t0) } });
  const late = () => now() - t0 > budget.timeoutMs;
  if (!s) return done('error');
  if (s.fixed) return done('none', { diagnostics: ['fixed'] });
  try {
    // 1. The scene as it is, through the official check.
    const before = await checkBalanceSliced(recipe(stones), rt.pause, rt.signal);
    metrics.officialChecks += 1;
    if (!before) return done('cancelled');
    const original = { status: before.status, ...(before.failed ? { failed: before.failed } : {}) };
    if (before.status === 'holds-nudge') return done('none', { original, diagnostics: ['already-holds'] });
    if (late()) return done('timeout', { original, diagnostics: ['timeout'] });

    // 2. Geometric candidates: clear of everything, resting on something below, centre over the support.
    const others = stones.filter((_, j) => j !== req.index);
    const originalSupports = analyzeContacts(stones, req.index).supports;
    const seen = new Set<string>();
    const good: Scored[] = [];
    const tally = new Set<AssistCode>();
    const consider = (pose: Pose) => {
      const key = `${pose.x},${pose.y},${pose.angle}`;
      if (seen.has(key) || metrics.candidates >= budget.maxCandidates) return;
      seen.add(key);
      metrics.candidates += 1;
      if (pose.y < s.y - WINDOW.yDown || !poseFits(stones, req.index, pose)) return;
      const a = analyzeContacts(stones, req.index, pose);
      if (a.kind === 'none') { tally.add('no-support'); return; }
      if (a.kind === 'side') { tally.add('side-only'); return; }
      if (a.steepest > Math.atan(PHYSICS.friction)) { tally.add('slope'); return; }
      if (!a.comInside) { tally.add('tipped'); return; }
      good.push({ pose, cost: score(s, pose, a, originalSupports), analysis: a });
    };
    // Geometry is cheap per pose but not in bulk: give the page a chance to draw every few poses (same order, same result).
    let sinceYield = 0;
    const breathe = async () => {
      if ((sinceYield += 1) % 6 !== 0) return false;
      await rt.pause();
      return rt.signal?.aborted ?? false;
    };
    for (const pose of candidatePoses(s, others)) {
      consider(pose);
      if (await breathe()) return done('cancelled');
    }
    // Fine pass around the three best (2.5 mm, 1.25°).
    const sortGood = () => good.sort((a, b) => a.cost - b.cost || a.pose.x - b.pose.x || a.pose.angle - b.pose.angle);
    for (const g of sortGood().slice(0, 3)) {
      for (const dx of [-0.0025, 0, 0.0025]) for (const da of [-0.0218, 0, 0.0218]) {
        const start = { x: quantise(g.pose.x + dx), y: quantise(g.pose.y + 0.005), angle: wrapAngle(quantise(g.pose.angle + da)) };
        consider(dropPieces(piecesOf(s), start, others.map((o) => placedPieces(o))));
        if (await breathe()) return done('cancelled');
      }
    }
    sortGood();
    if (good.length === 0) return done('none', { original, diagnostics: [...tally].length ? [...tally] : ['no-candidate'] });

    // 3. Engine: a short run filters, the official check decides.
    const candidates: AssistCandidate[] = [];
    const observed = new Set<AssistCode>();
    for (const g of good) {
      if (metrics.physicsRuns >= budget.maxPhysicsRuns || metrics.officialChecks - 1 >= budget.maxOfficialChecks) break;
      if (late()) return done('timeout', { original, diagnostics: ['timeout'] });
      const scene = stones.map((t, j) => (j === req.index ? { ...t, ...g.pose } : t));
      metrics.physicsRuns += 1;
      const ok = await settles(scene, rt);
      if (ok === null) return done('cancelled');
      if (!ok.ok) { observed.add(ok.index === req.index ? ok.how : 'others-moved'); continue; }
      if (late()) return done('timeout', { original, diagnostics: ['timeout'] });
      const r = await checkBalanceSliced(recipe(scene), rt.pause, rt.signal);
      metrics.officialChecks += 1;
      if (!r) return done('cancelled');
      if (r.status === 'retune') { candidates.push({ pose: g.pose, verification: 'official-fail', status: r.status, diagnostics: [reasonCode(r, s.id)] }); continue; }
      const pass: AssistCandidate = { pose: g.pose, verification: 'official-pass', status: r.status, diagnostics: r.status === 'holds' ? ['holds-only'] : [] };
      if (r.status === 'holds-nudge') return done('found', { original, candidates: [pass] });
      candidates.push(pass);
    }
    const best = candidates.find((c) => c.verification === 'official-pass');
    if (best) return done('found', { original, candidates: [best] });
    const seen2 = [...new Set([...candidates.flatMap((c) => c.diagnostics), ...observed])];
    return done('none', { original, diagnostics: seen2.length ? seen2 : ['no-candidate'] });
  } catch {
    return rt.signal?.aborted ? done('cancelled') : done('error');
  }
}


/** The likeliest reason to show for a search that found nothing, most specific first. A possibility, not a certainty. */
export type LikelyCause = 'support-moved' | 'tipped' | 'slope' | 'closer';
export function likelyCause(diagnostics: readonly AssistCode[]): LikelyCause | null {
  if (diagnostics.includes('others-moved')) return 'support-moved';
  if (diagnostics.includes('tipped')) return 'tipped';
  if (diagnostics.includes('slid') || diagnostics.includes('slope')) return 'slope';
  if (diagnostics.includes('no-support') || diagnostics.includes('side-only') || diagnostics.includes('floating')) return 'closer';
  return null;
}
