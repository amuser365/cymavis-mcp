// Rock Balancing — agent analysis, official verification and local search (RB2-F6 S3/S4).
// - analyzeRecipe: contact estimates from geometry (assist.ts analyzeContacts). An explanation, never a verdict.
// - verifyRecipe: the official check (physics.ts checkBalanceSliced), same steps and state hash as checkBalance.
// - suggestLocalPlacement / applySuggestion: the F5 local search (assist.ts searchPlacement) for one
//   selected object, and applying its pose only after the recipe is re-read and re-checked.
// One physics request runs at a time in a local runner; another one is refused (no queue, no retry).

import { wrapAngle, quantise } from '../geometry';
import { PHYSICS, checkBalanceSliced, type BalanceResult } from '../physics';
import type { StoneBalanceRecipe } from '../recipe';
import { analyzeContacts, CONTACT_TOLERANCE, DEFAULT_BUDGET, likelyCause, searchPlacement, SLOPE_ANGLE, type AssistBudget, type AssistCode } from '../assist';
import { asNumber, asObject, asStoneId, asString, ContractError, fingerprintOf, guarded, invalidInput, LIMITS, onlyFields, reply, type AgentRuntime, type Diagnostic } from './contracts';
import { applyOperations, requireDraft } from './operations';

// ── Runner ──────────────────────────────────────────────────────────────────────────────────────

let busy = false;
/** Whether a physics request is running in this runner (for tests and adapters). */
export const engineBusy = () => busy;

async function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  if (busy) throw new ContractError('conflict', { code: 'engine-busy', detail: 'one physics request at a time; try again when it ends' });
  busy = true;
  try {
    return await fn();
  } finally {
    busy = false;
  }
}

/**
 * Default yield between slices: setImmediate where it exists (Node). setTimeout(0) is clamped to the
 * system timer (about 15 ms on Windows), which made a default-runtime official check of 240 slices
 * pass its 5 s deadline (measured in F6-S5). A page should pass its own frame-aware pause.
 */
const defaultPause = typeof setImmediate === 'function' ? () => new Promise<void>((r) => setImmediate(r)) : () => new Promise<void>((r) => setTimeout(r, 0));
const clock = (rt: AgentRuntime) => rt.now ?? (() => Date.now());

function requireVerifiable(recipe: StoneBalanceRecipe) {
  if (recipe.stones.length < 2 || recipe.stones.every((s) => s.fixed)) throw invalidInput('not-a-recipe', { detail: 'the official check needs at least two objects, at least one loose' });
}

function requireFingerprint(r: Record<string, unknown>, recipe: StoneBalanceRecipe): string {
  const fp = fingerprintOf(recipe);
  if (asString(r.fingerprint, 'fingerprint') !== fp) throw new ContractError('conflict', { code: 'stale-fingerprint', detail: `recipe is ${fp}` });
  return fp;
}

// ── S3 contact analysis (geometry estimate) ─────────────────────────────────────────────────────

/** Contacts, supports and centre-over-support per object (all, or `stoneIds`). Works on drafts too. */
export function analyzeRecipe(req: unknown) {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['recipe', 'stoneIds'], 'request');
    const { recipe, ignored } = requireDraft(r.recipe);
    const stones = recipe.stones;
    let ids = stones.map((s) => s.id);
    if (r.stoneIds !== undefined) {
      if (!Array.isArray(r.stoneIds)) throw invalidInput('expected-array', { detail: 'stoneIds' });
      ids = r.stoneIds.map((v, k) => asStoneId(v, `stoneIds[${k}]`));
      if (new Set(ids).size !== ids.length) throw invalidInput('duplicate-stone-id', { detail: 'stoneIds' });
      for (const id of ids) if (!stones.some((s) => s.id === id)) throw new ContractError('not-found', { code: 'unknown-stone', stoneId: id });
    }
    const idOf = (k: number) => (k < 0 ? 'floor' : stones[k].id);
    const objects = ids.map((id) => {
      const i = stones.findIndex((s) => s.id === id);
      const a = analyzeContacts(stones, i);
      return {
        stoneId: id,
        fixed: stones[i].fixed,
        com: a.com,
        contacts: a.contacts.map((c) => ({ x: c.x, y: c.y, with: idOf(c.with), normal: c.normal, gapM: c.gap })),
        supports: a.supports.map(idOf),
        supportSpanX: a.span,
        comInside: a.comInside,
        supportKind: a.kind,
        steepestSupportRad: a.steepest,
        onSlope: a.steepest > SLOPE_ANGLE,
        beyondFrictionAngle: a.steepest > Math.atan(PHYSICS.friction),
      };
    });
    return reply('ok', {
      fingerprint: fingerprintOf(recipe),
      basis: 'geometry-estimate',
      note: 'Estimated from the collider outlines (2 mm contact tolerance), not from the engine. comInside is about one object over its own supports; it is not a judgement of the whole piece (mutual support, e.g. the N04 arch). Use verifyRecipe for the official result.',
      tolerances: { contactM: CONTACT_TOLERANCE, slopeRad: SLOPE_ANGLE, frictionAngleRad: Math.atan(PHYSICS.friction) },
      supportKinds: { none: 'no contact', floor: 'on the floor only', single: 'on one object', multiple: 'on several objects', slope: 'on one object, support face steeper than 17.5°', side: 'touching only from the side' },
      objects,
    }, ignored);
  });
}

// ── S3 official verification ────────────────────────────────────────────────────────────────────

/** The official result in contract terms: only fields the engine really gives; the rest are named as not provided. */
function officialView(res: BalanceResult) {
  return {
    grade: res.status,
    standsUntouched: res.status !== 'retune',
    survivesNudge: res.status === 'holds-nudge',
    heldSeconds: res.heldSeconds,
    failed: res.failed ? { stoneId: res.failed.stone, reason: res.failed.reason, atSeconds: res.failed.at } : null,
    nudge: res.nudge ? res.nudge.map((n) => ({ stoneId: n.stone, cameBackAfterLeftPush: n.left, cameBackAfterRightPush: n.right })) : null,
    maxDrift: res.stones.map((t) => ({ stoneId: t.id, shiftM: t.shift, turnRad: t.turn })),
    stateHash: res.stateHash,
    steps: res.steps,
    engine: res.engine,
    physics: res.physics,
    conditions: {
      holdSeconds: PHYSICS.holdSeconds, dt: PHYSICS.dt, gravity: PHYSICS.gravity, friction: PHYSICS.friction,
      failWhen: { shiftM: PHYSICS.maxShift, turnRad: PHYSICS.maxTurn },
      nudge: { speedMps: PHYSICS.nudgeSpeed, watchSeconds: PHYSICS.nudgeSeconds, objects: PHYSICS.nudgeStones, comeBackWithin: { shiftM: PHYSICS.nudgeMaxShift, turnRad: PHYSICS.nudgeMaxTurn }, order: 'highest loose centres of mass first, each pushed left and right' },
    },
    notProvided: { posesAfterCheck: null, contactForces: null, probability: null, note: 'The engine result does not include these; nothing is estimated in their place. Model time is finite (20 s + nudges); no guarantee beyond it.' },
  };
}

/** Run the official check once with a deadline. Null result → timeout or cancelled (never a pass). */
async function officialRun(recipe: StoneBalanceRecipe, rt: AgentRuntime, deadlineMs: number) {
  const now = clock(rt);
  const t0 = now();
  const ctl = new AbortController();
  let slices = 0;
  let timedOut = false;
  const pause = async () => {
    slices += 1;
    await (rt.pause ?? defaultPause)();
    if (rt.signal?.aborted) ctl.abort();
    else if (now() - t0 > deadlineMs) { timedOut = true; ctl.abort(); }
  };
  if (rt.signal?.aborted) return { result: null, outcome: 'cancelled' as const, elapsedMs: 0, slices };
  const result = await checkBalanceSliced(recipe, pause, ctl.signal);
  const elapsedMs = Math.round(now() - t0);
  if (result) return { result, outcome: 'done' as const, elapsedMs, slices };
  return { result: null, outcome: timedOut ? ('timeout' as const) : ('cancelled' as const), elapsedMs, slices };
}

const SLICE_STEPS = 15;
const stopReply = (outcome: 'timeout' | 'cancelled', fingerprint: string, elapsedMs: number, slices: number, deadlineMs: number) =>
  reply(outcome, { fingerprint, official: null, elapsedMs, deadlineMs, stoppedAfter: { slices, approxModelSteps: slices * SLICE_STEPS } }, [{ code: outcome, detail: 'the official check did not finish; no grade is given' }]);

function deadlineOf(v: unknown): number {
  if (v === undefined) return LIMITS.verifyTimeoutMs;
  const n = asNumber(v, 'timeoutMs', 1, LIMITS.verifyTimeoutMs);
  if (!Number.isInteger(n)) throw invalidInput('expected-integer', { detail: 'timeoutMs' });
  return n;
}

/**
 * The official check of a recipe (2+ objects, one loose), once. `timeoutMs` (≤ 5000, default 5000) is
 * checked between slices: cooperative, so the first engine load or one step can run past it.
 */
export function verifyRecipe(req: unknown, rt: AgentRuntime = {}) {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['recipe', 'fingerprint', 'timeoutMs'], 'request');
    const { recipe, ignored } = requireDraft(r.recipe);
    requireVerifiable(recipe);
    const fingerprint = r.fingerprint === undefined ? fingerprintOf(recipe) : requireFingerprint(r, recipe);
    const deadlineMs = deadlineOf(r.timeoutMs);
    return exclusive(async () => {
      const run = await officialRun(recipe, rt, deadlineMs);
      if (!run.result) return stopReply(run.outcome as 'timeout' | 'cancelled', fingerprint, run.elapsedMs, run.slices, deadlineMs);
      return reply('ok', { fingerprint, official: officialView(run.result), elapsedMs: run.elapsedMs, deadlineMs }, ignored);
    });
  });
}

// ── S4 local search ─────────────────────────────────────────────────────────────────────────────

export type SearchResult = 'found' | 'already-holds' | 'none' | 'timeout' | 'cancelled' | 'error';

/** Where each F5 diagnostic comes from. 'tipped' is either a centre outside its support (geometry) or a turn seen in the 1 s run. */
const CODE_BASIS: Record<AssistCode, string> = {
  fixed: 'rule', 'already-holds': 'official', 'no-support': 'geometry-estimate', 'side-only': 'geometry-estimate', slope: 'geometry-estimate',
  tipped: 'geometry-estimate or engine-observation', slid: 'engine-observation or official', floating: 'official', 'others-moved': 'engine-observation or official',
  'holds-only': 'official', 'no-candidate': 'search', timeout: 'search',
};

function budgetOf(v: unknown): AssistBudget {
  if (v === undefined) return { ...DEFAULT_BUDGET };
  const b = asObject(v, 'budget');
  onlyFields(b, Object.keys(DEFAULT_BUDGET), 'budget');
  const out = { ...DEFAULT_BUDGET };
  for (const k of Object.keys(DEFAULT_BUDGET) as (keyof AssistBudget)[]) {
    if (b[k] === undefined) continue;
    const n = b[k];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) throw invalidInput('bad-budget', { detail: `budget.${k}: a positive integer` });
    if (n > DEFAULT_BUDGET[k]) throw new ContractError('limit-exceeded', { code: 'budget-too-large', detail: `budget.${k} ≤ ${DEFAULT_BUDGET[k]}` });
    out[k] = n;
  }
  return out;
}

/**
 * One suggestion at most, for the selected object only, found near where it is and passed by the
 * official check. 'none' means this bounded search found nothing; it is not a proof that no place
 * exists. A suggestion is a final pose; the way in is not checked.
 */
export function suggestLocalPlacement(req: unknown, rt: AgentRuntime = {}) {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['recipe', 'fingerprint', 'stoneId', 'budget'], 'request');
    const { recipe, ignored } = requireDraft(r.recipe);
    requireVerifiable(recipe);
    const fingerprint = requireFingerprint(r, recipe);
    const stoneId = asStoneId(r.stoneId, 'stoneId');
    const index = recipe.stones.findIndex((s) => s.id === stoneId);
    if (index < 0) throw new ContractError('not-found', { code: 'unknown-stone', stoneId });
    const budget = budgetOf(r.budget);
    const now = clock(rt);
    return exclusive(async () => {
      const t0 = now();
      const res = await searchPlacement({ stones: recipe.stones, index, revision: fingerprint, budget }, { pause: rt.pause ?? defaultPause, signal: rt.signal, now });
      const result: SearchResult = res.status === 'none' && res.diagnostics.includes('already-holds') ? 'already-holds' : res.status;
      const c = res.candidates[0];
      const data = {
        fingerprint,
        stoneId,
        result,
        candidate: c && result === 'found' ? { stoneId, pose: c.pose, grade: c.status, verification: c.verification } : null,
        original: res.original ? { grade: res.original.status, failed: res.original.failed ? { stoneId: res.original.failed.stone, reason: res.original.failed.reason, atSeconds: res.original.failed.at } : null } : null,
        diagnostics: res.diagnostics.map((code) => ({ code, basis: CODE_BASIS[code] ?? 'unknown' })),
        likelyCause: result === 'none' ? likelyCause(res.diagnostics) : null,
        budget,
        used: { candidates: res.metrics.candidates, physicsRuns: res.metrics.physicsRuns, officialChecks: res.metrics.officialChecks },
        elapsedMs: Math.round(now() - t0),
        notes: [
          'Only the selected object would move; size, facing, material, fixed flags and every other object stay as they are.',
          'A suggestion is a final pose only: the path to put it there is not checked.',
          ...(result === 'none' ? ['Nothing found within this bounded search; this does not prove there is no place.'] : []),
          ...(result === 'timeout' ? ['Stopped at the time limit between stages (cooperative): elapsed time can pass it a little.'] : []),
        ],
      };
      // timeout / cancelled / error are reported as such at the top level too; found / already-holds / none are a completed call.
      const top = result === 'timeout' || result === 'cancelled' || result === 'error' ? result : 'ok';
      return reply(top, data, [...ignored, ...(top !== 'ok' ? [{ code: result }] : [])]);
    });
  });
}

/**
 * Apply a pose to one object. The recipe is re-read and its fingerprint must match; the pose must fit
 * (editor rules, no overlap). policy 'verify' (default) runs the official check and applies only on
 * holds or holds-nudge; 'unverified' returns the edited recipe marked unverified. On any failure the
 * caller's recipe stays as it was (nothing is changed in place).
 */
export function applySuggestion(req: unknown, rt: AgentRuntime = {}) {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['recipe', 'fingerprint', 'stoneId', 'pose', 'policy', 'timeoutMs'], 'request');
    const { recipe, ignored } = requireDraft(r.recipe);
    requireVerifiable(recipe);
    const fingerprint = requireFingerprint(r, recipe);
    const stoneId = asStoneId(r.stoneId, 'stoneId');
    const s = recipe.stones.find((t) => t.id === stoneId);
    if (!s) throw new ContractError('not-found', { code: 'unknown-stone', stoneId });
    if (s.fixed) throw new ContractError('conflict', { code: 'fixed', stoneId, detail: 'a fixed object is never moved by a suggestion' });
    const policy = r.policy === undefined ? 'verify' : asString(r.policy, 'policy');
    if (policy !== 'verify' && policy !== 'unverified') throw invalidInput('bad-policy', { detail: "policy: 'verify' | 'unverified'" });
    const p = asObject(r.pose, 'pose');
    onlyFields(p, ['x', 'y', 'angle'], 'pose');
    const pose = { x: asNumber(p.x, 'pose.x', -1, 1), y: asNumber(p.y, 'pose.y', -0.05, 2), angle: asNumber(p.angle, 'pose.angle', -Math.PI, Math.PI) };
    const notes: Diagnostic[] = [];
    if (quantise(pose.x) !== pose.x || quantise(pose.y) !== pose.y || wrapAngle(pose.angle) !== pose.angle) notes.push({ code: 'quantised', stoneId, detail: 'pose rounded to the 0.1 mm / 0.1 mrad grid' });
    const edited = applyOperations(recipe, [{ op: 'setPose', stoneId, pose, mode: 'exact' }]).recipe;
    const next = { recipe: edited, fingerprint: fingerprintOf(edited), previousFingerprint: fingerprint, stoneId, pose: edited.stones.find((t) => t.id === stoneId)!, policy };
    if (policy === 'unverified') {
      const { x, y, angle } = next.pose;
      return reply('ok', { ...next, pose: { x, y, angle }, applied: true, verification: 'unverified', official: null }, [...ignored, ...notes]);
    }
    const deadlineMs = deadlineOf(r.timeoutMs);
    return exclusive(async () => {
      const run = await officialRun(edited, rt, deadlineMs);
      if (!run.result) return stopReply(run.outcome as 'timeout' | 'cancelled', fingerprint, run.elapsedMs, run.slices, deadlineMs);
      const official = officialView(run.result);
      const { x, y, angle } = next.pose;
      if (official.grade === 'retune') {
        return reply('conflict', { applied: false, previousFingerprint: fingerprint, stoneId, pose: { x, y, angle }, policy, verification: 'official-fail', official }, [...ignored, ...notes, { code: 'suggestion-not-verified', stoneId, detail: `the official check says ${official.grade}${official.failed ? ` (${official.failed.stoneId} ${official.failed.reason})` : ''}; the recipe was not changed` }]);
      }
      return reply('ok', { ...next, pose: { x, y, angle }, applied: true, verification: 'official-pass', official, elapsedMs: run.elapsedMs }, [...ignored, ...notes]);
    });
  });
}
