// Rock Balancing — agent recipe operations (RB2-F6 S2). Thin layer over the existing recipe format
// (recipe.ts validateRecipe, naturalStone) and editing rules (editor.ts addStone, removeStone,
// swapStone, setFixed, poseFits). No new recipe format and no physics: editing never says a piece
// stands; only verifyRecipe (the official check) does.
//
// A "draft" is a v3 recipe with 0–8 objects: an empty workshop is a valid editing state, but the
// official check needs at least two objects, one of them loose. Natural objects are always built
// by the engine from assetId/version/scale/mirror: outlines, mass and material cannot be supplied.

import { bottomOf, dropOnto, dropPieces, placePolygon, quantise, wrapAngle, type Pose, type Vec } from '../geometry';
import { naturalAsset, SCALE_MAX } from '../natural';
import { makeStone, naturalStone, piecesOf, RECIPE_KIND, RECIPE_VERSION, SHAPE_VERSION, touchesFloor, validateRecipe, type RecipeProblem, type StoneBalanceRecipe, type StoneSpec } from '../recipe';
import { addStone, poseFits, removeStone, seatTurn, setFixed, swapStone, TRAY, trayVariant, type TrayItem } from '../editor';
import { asBoolean, asNumber, asObject, asStoneId, asString, ContractError, fingerprintOf, guarded, invalidInput, LIMITS, onlyFields, reply, type Diagnostic, type Reply } from './contracts';
import { checkScale, checkVariant, getPreset } from './catalog';

export interface AgentPose { x: number; y: number; angle: number }

export type StoneSource =
  | { type: 'natural'; assetId: string; version?: number; scale: number; mirror?: boolean }
  | { type: 'shaped'; trayKey: string; variant?: number; scale?: number };

export type Placement = { mode: 'exact'; pose: AgentPose } | { mode: 'drop'; pose: AgentPose } | { mode: 'floor' } | { mode: 'on'; stoneId: string };

export type Operation =
  | { op: 'add'; stoneId: string; source: StoneSource; placement: Placement }
  | { op: 'remove'; stoneId: string; lowerDependents?: boolean }
  | { op: 'setPose'; stoneId: string; pose: AgentPose; mode?: 'exact' | 'drop' }
  | { op: 'swapAsset'; stoneId: string; source: StoneSource }
  | { op: 'setScale'; stoneId: string; scale: number }
  | { op: 'setMirror'; stoneId: string; mirror: boolean }
  | { op: 'setFixed'; stoneId: string; fixed: boolean };

export interface Change {
  opIndex: number;
  op: Operation['op'];
  stoneId: string;
  /** The object's pose after the operation (null when removed). Can differ from a requested pose only by the 0.1 mm grid, or by an explicit drop. */
  pose: AgentPose | null;
  /** Other objects the editing rule moved (resting objects lowered after a removal or swap), and fixed flags it cleared. */
  affected: { stoneId: string; from: AgentPose; to: AgentPose; fixedCleared?: boolean }[];
  notes: string[];
}

export interface DraftCheck {
  /** Format and asset agreement (kind, version, ids, materials, outlines vs assets, ranges). */
  format: { ok: boolean; problem?: Diagnostic };
  /** Can be held as an editing state: no overlap, nothing below the floor, fixed objects on the floor. */
  editable: { ok: boolean; problem?: Diagnostic };
  /** Two or more objects, at least one loose: the official check can run. Says nothing about whether it holds. */
  verifiable: boolean;
  /** Stricter editor rules (work area |x| ≤ 0.6 m, y ≤ 1.2 m, 0.5 mm overlap): advisory. */
  editorNotes: Diagnostic[];
}

// ── Reading recipes ─────────────────────────────────────────────────────────────────────────────

const RECIPE_FIELDS = ['kind', 'version', 'shapeVersion', 'stones', 'title'];
const STONE_FIELDS = ['id', 'kind', 'material', 'vertices', 'x', 'y', 'angle', 'fixed', 'asset'];
const ASSET_FIELDS = ['id', 'version', 'scale', 'mirror'];

/** Fields a recipe may carry beyond the format are dropped and reported (claims such as a stored verdict are never trusted). */
function ignoredFields(raw: Record<string, unknown>): Diagnostic[] {
  const out: Diagnostic[] = [];
  const note = (path: string, stoneId?: string) => out.push({ code: /valid|status|hash|grade|verdict|result|check/i.test(path) ? 'client-claim-ignored' : 'ignored-field', detail: path, ...(stoneId ? { stoneId } : {}) });
  for (const k of Object.keys(raw)) if (!RECIPE_FIELDS.includes(k)) note(`recipe.${k}`);
  if (Array.isArray(raw.stones)) raw.stones.forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    const id = typeof (s as Record<string, unknown>).id === 'string' ? String((s as Record<string, unknown>).id) : undefined;
    for (const k of Object.keys(s)) if (!STONE_FIELDS.includes(k)) note(`stones[${i}].${k}`, id);
    const a = (s as Record<string, unknown>).asset;
    if (a && typeof a === 'object') for (const k of Object.keys(a)) if (!ASSET_FIELDS.includes(k)) note(`stones[${i}].asset.${k}`, id);
  });
  return out;
}

const FORMAT_CODES: RecipeProblem['code'][] = ['format', 'count', 'shape'];
const problemDiag = (p: RecipeProblem): Diagnostic => ({ code: p.code, detail: p.message });

/**
 * Read a recipe or draft (v1, v2, v3; 0–8 objects) into a normalized v3 draft. Two or more objects go
 * through validateRecipe as they are; one object is checked by the same function beside a probe
 * stone far from it (removed again), so the rules are the same code; zero objects only need the header.
 */
export function readDraft(input: unknown): { ok: true; recipe: StoneBalanceRecipe; ignored: Diagnostic[] } | { ok: false; problem: Diagnostic; ignored: Diagnostic[] } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, problem: { code: 'format', detail: 'Recipe must be an object.' }, ignored: [] };
  const raw = input as Record<string, unknown>;
  const ignored = ignoredFields(raw);
  const stones = raw.stones;
  if (Array.isArray(stones) && stones.length > LIMITS.maxStones) return { ok: false, problem: { code: 'count', detail: `Use 2–${LIMITS.maxStones} stones.` }, ignored };
  if (!Array.isArray(stones) || stones.length >= 2) {
    const v = validateRecipe(input);
    return v.ok ? { ok: true, recipe: v.recipe, ignored } : { ok: false, problem: problemDiag(v.problem), ignored };
  }
  if (raw.kind !== RECIPE_KIND || (raw.version !== 1 && raw.version !== 2 && raw.version !== RECIPE_VERSION) || raw.shapeVersion !== SHAPE_VERSION) return { ok: false, problem: { code: 'format', detail: 'Unknown recipe kind or version.' }, ignored };
  if (raw.title !== undefined && (typeof raw.title !== 'string' || raw.title.length > 80)) return { ok: false, problem: { code: 'format', detail: 'title must be a string of at most 80 characters.' }, ignored };
  const title = typeof raw.title === 'string' ? raw.title : undefined;
  if (raw.version === 1) return { ok: false, problem: { code: 'count', detail: 'Use 2–5 stones.' }, ignored };
  if (stones.length === 0) return { ok: true, recipe: draft([], title), ignored };
  const lone = stones[0] as Record<string, unknown>;
  if (lone && typeof lone === 'object' && lone.fixed === true) return { ok: false, problem: { code: 'all-fixed', detail: 'A lone object cannot be fixed: at least one object stays loose.' }, ignored };
  const x = lone && typeof lone === 'object' && typeof lone.x === 'number' ? lone.x : 0;
  const probe: StoneSpec = { ...makeStone(lone?.id === 'probe' ? 'probe2' : 'probe', 'flat', 'basalt', 0.06, 0.04, 1), x: x > 0 ? -0.95 : 0.95, fixed: false };
  probe.y = quantise(-bottomOf(probe.vertices) + 0.0002);
  const v = validateRecipe({ ...raw, stones: [lone, probe] });
  if (!v.ok) return { ok: false, problem: problemDiag(v.problem), ignored };
  return { ok: true, recipe: draft([v.recipe.stones[0]], title), ignored };
}

const draft = (stones: StoneSpec[], title?: string): StoneBalanceRecipe => ({ kind: RECIPE_KIND, version: RECIPE_VERSION, shapeVersion: SHAPE_VERSION, stones, ...(title ? { title } : {}) });

/** Format, editability and whether the official check can run, as separate answers. */
export function checkDraft(input: unknown): { check: DraftCheck; recipe: StoneBalanceRecipe | null; ignored: Diagnostic[] } {
  const r = readDraft(input);
  if (!r.ok) {
    const formatProblem = FORMAT_CODES.includes(r.problem.code as RecipeProblem['code']) || r.problem.code === 'all-fixed';
    return {
      check: { format: formatProblem ? { ok: false, problem: r.problem } : { ok: true }, editable: formatProblem ? { ok: false } : { ok: false, problem: r.problem }, verifiable: false, editorNotes: [] },
      recipe: null,
      ignored: r.ignored,
    };
  }
  const stones = r.recipe.stones;
  const editorNotes: Diagnostic[] = [];
  stones.forEach((s, i) => {
    if (Math.abs(s.x) > 0.6 || s.y > 1.2) editorNotes.push({ code: 'outside-editor-area', stoneId: s.id });
    else if (!poseFits(stones, i, s)) editorNotes.push({ code: 'editor-overlap', stoneId: s.id, detail: 'Overlaps by more than the editor’s 0.5 mm (the recipe allows 2 mm).' });
  });
  return {
    check: { format: { ok: true }, editable: { ok: true }, verifiable: stones.length >= 2 && stones.some((s) => !s.fixed), editorNotes },
    recipe: r.recipe,
    ignored: r.ignored,
  };
}

/** Read a request's recipe; refuse with the first problem. */
export function requireDraft(input: unknown, where = 'recipe'): { recipe: StoneBalanceRecipe; ignored: Diagnostic[] } {
  const r = readDraft(input);
  if (!r.ok) throw new ContractError('invalid-input', { ...r.problem, detail: `${where}: ${r.problem.detail ?? r.problem.code}` });
  return { recipe: r.recipe, ignored: r.ignored };
}

// ── Sources and poses ───────────────────────────────────────────────────────────────────────────

function parsePose(v: unknown, where: string, extra: Omit<Diagnostic, 'code'>): AgentPose {
  const p = asObject(v, where, extra);
  onlyFields(p, ['x', 'y', 'angle'], where, extra);
  return { x: asNumber(p.x, `${where}.x`, -1, 1, extra), y: asNumber(p.y, `${where}.y`, -0.05, 2, extra), angle: asNumber(p.angle, `${where}.angle`, -Math.PI, Math.PI, extra) };
}

/** A tray item (the editor's unit of "what to place") for a source; natural objects only from their asset. */
function trayItemOf(v: unknown, where: string, extra: Omit<Diagnostic, 'code'>): TrayItem {
  const src = asObject(v, where, extra);
  const type = asString(src.type, `${where}.type`, extra);
  if (type === 'natural') {
    onlyFields(src, ['type', 'assetId', 'version', 'scale', 'mirror'], where, extra);
    const id = asString(src.assetId, `${where}.assetId`, extra);
    const a = naturalAsset(id);
    if (!a) throw new ContractError('not-found', { code: 'unknown-asset', detail: id, ...extra });
    if (src.version !== undefined && src.version !== a.version) throw invalidInput('asset-version', { detail: `${id} is version ${a.version}`, ...extra });
    const scale = checkScale(src.scale, a.maxScale, `${where}.scale`, extra);
    const mirror = src.mirror === undefined ? false : asBoolean(src.mirror, `${where}.mirror`, extra);
    return { key: `n-${a.id}`, kind: 'natural', material: a.material, width: a.sizeM[0], height: a.sizeM[1], seed: 0, asset: a.id, scale, mirror, category: a.category };
  }
  if (type === 'shaped') {
    onlyFields(src, ['type', 'trayKey', 'variant', 'scale'], where, extra);
    const key = asString(src.trayKey, `${where}.trayKey`, extra);
    const t = TRAY.find((x) => x.key === key);
    if (!t) throw new ContractError('not-found', { code: 'unknown-tray-key', detail: key, ...extra });
    const variant = src.variant === undefined ? 0 : checkVariant(src.variant, `${where}.variant`, extra);
    const scale = src.scale === undefined ? 1 : checkScale(src.scale, SCALE_MAX, `${where}.scale`, extra);
    return trayVariant(t, variant, scale);
  }
  throw invalidInput('bad-source-type', { detail: `${where}.type must be 'natural' or 'shaped'`, ...extra });
}

function freshStone(id: string, item: TrayItem): StoneSpec {
  if (item.asset) {
    const s = naturalStone(id, { id: item.asset, version: naturalAsset(item.asset)!.version, scale: item.scale!, mirror: item.mirror! })!;
    return { ...s, angle: seatTurn(s) };
  }
  return makeStone(id, item.kind, item.material, item.width, item.height, item.seed);
}

const isCompound = (s: StoneSpec) => piecesOf(s).length > 1;
/** The editor's straight-down drop (editor.ts drop): outlines without compound objects, pieces with them. */
function drop(s: StoneSpec, pose: Pose, others: StoneSpec[]): Pose {
  if (!isCompound(s) && !others.some(isCompound)) return dropOnto(s.vertices, pose, others.map((o) => placePolygon(o.vertices, o)));
  return dropPieces(piecesOf(s), pose, others.map((o) => piecesOf(o).map((p) => placePolygon(p, o))));
}

const q = (p: AgentPose): AgentPose => ({ x: quantise(p.x), y: quantise(p.y), angle: wrapAngle(p.angle) });
const poseOf = (s: StoneSpec): AgentPose => ({ x: s.x, y: s.y, angle: s.angle });

/** Why `pose` does not fit for stone i (editor rules), or null when it does. */
function misfit(stones: StoneSpec[], i: number, pose: AgentPose, extra: Omit<Diagnostic, 'code'>): ContractError | null {
  if (poseFits(stones, i, pose)) return null;
  if (Math.abs(pose.x) > 0.6 || pose.y > 1.2) return new ContractError('conflict', { code: 'out-of-bounds', detail: 'work area is |x| ≤ 0.6 m, y ≤ 1.2 m', ...extra });
  if (bottomOf(placePolygon(stones[i].vertices, pose)) < -0.0002) return new ContractError('conflict', { code: 'below-floor', ...extra });
  return new ContractError('conflict', { code: 'overlap', detail: 'overlaps another object by more than 0.5 mm', ...extra });
}

// ── Operations ──────────────────────────────────────────────────────────────────────────────────

function indexOf(stones: StoneSpec[], id: string, extra: Omit<Diagnostic, 'code'>): number {
  const i = stones.findIndex((s) => s.id === id);
  if (i < 0) throw new ContractError('not-found', { code: 'unknown-stone', ...extra });
  return i;
}

/** Objects (other than `self`) whose pose or fixed flag the rule changed, by id. */
function affectedBy(before: StoneSpec[], after: StoneSpec[], self: string): Change['affected'] {
  const out: Change['affected'] = [];
  for (const b of before) {
    if (b.id === self) continue;
    const a = after.find((s) => s.id === b.id);
    if (!a) continue;
    if (a.x !== b.x || a.y !== b.y || a.angle !== b.angle || a.fixed !== b.fixed) out.push({ stoneId: b.id, from: poseOf(b), to: poseOf(a), ...(b.fixed && !a.fixed ? { fixedCleared: true } : {}) });
  }
  return out;
}

function applyOne(stones: StoneSpec[], raw: unknown, opIndex: number): { stones: StoneSpec[]; change: Change } {
  const o = asObject(raw, `ops[${opIndex}]`, { opIndex });
  const op = asString(o.op, `ops[${opIndex}].op`, { opIndex }) as Operation['op'];
  const stoneId = asStoneId(o.stoneId, `ops[${opIndex}].stoneId`, { opIndex });
  const extra = { opIndex, stoneId };
  const where = `ops[${opIndex}]`;
  const done = (next: StoneSpec[], notes: string[] = []) => {
    const me = next.find((s) => s.id === stoneId);
    const was = stones.find((s) => s.id === stoneId);
    if (me && was?.fixed && !me.fixed && op !== 'setFixed') notes = [...notes, 'fixed-cleared'];
    return { stones: next, change: { opIndex, op, stoneId, pose: me ? poseOf(me) : null, affected: affectedBy(stones, next, stoneId), notes } };
  };
  switch (op) {
    case 'add': {
      onlyFields(o, ['op', 'stoneId', 'source', 'placement'], where, extra);
      if (stones.some((s) => s.id === stoneId)) throw new ContractError('conflict', { code: 'duplicate-stone-id', ...extra });
      if (stones.length >= LIMITS.maxStones) throw new ContractError('limit-exceeded', { code: 'too-many-stones', detail: `at most ${LIMITS.maxStones}`, ...extra });
      const item = trayItemOf(o.source, `${where}.source`, extra);
      const pl = asObject(o.placement, `${where}.placement`, extra);
      const mode = asString(pl.mode, `${where}.placement.mode`, extra);
      if (mode === 'floor' || mode === 'on') {
        onlyFields(pl, mode === 'on' ? ['mode', 'stoneId'] : ['mode'], `${where}.placement`, extra);
        const on = mode === 'on' ? indexOf(stones, asStoneId(pl.stoneId, `${where}.placement.stoneId`, extra), extra) : -1;
        const next = addStone(stones, item, mode === 'floor' ? 'floor' : { on });
        if (!next) throw new ContractError('conflict', { code: 'no-room', detail: 'no free spot found by the editor rule', ...extra });
        next[next.length - 1] = { ...next[next.length - 1], id: stoneId };
        return done(next, [mode === 'floor' ? 'placed-on-floor-by-rule' : 'dropped-onto-stone-by-rule']);
      }
      if (mode !== 'exact' && mode !== 'drop') throw invalidInput('bad-placement-mode', { detail: "placement.mode: 'exact' | 'drop' | 'floor' | 'on'", ...extra });
      onlyFields(pl, ['mode', 'pose'], `${where}.placement`, extra);
      const want = q(parsePose(pl.pose, `${where}.placement.pose`, extra));
      const fresh = freshStone(stoneId, item);
      const pose = mode === 'drop' ? drop(fresh, want, stones) : want;
      const next = [...stones, { ...fresh, ...pose }];
      const bad = misfit(next, next.length - 1, pose, extra);
      if (bad) throw bad;
      return done(next, mode === 'drop' ? ['dropped'] : []);
    }
    case 'remove': {
      onlyFields(o, ['op', 'stoneId', 'lowerDependents'], where, extra);
      const i = indexOf(stones, stoneId, extra);
      const lower = o.lowerDependents === undefined ? true : asBoolean(o.lowerDependents, `${where}.lowerDependents`, extra);
      if (stones.length <= 2) throw new ContractError('conflict', { code: 'remove-min-stones', detail: 'the editor keeps at least two objects once there are two', ...extra });
      if (stones.every((s, j) => j === i || s.fixed)) throw new ContractError('conflict', { code: 'all-fixed', ...extra });
      const next = lower ? removeStone(stones, i) : stones.filter((_, j) => j !== i);
      if (!next) throw new ContractError('conflict', { code: 'remove-refused', ...extra });
      return done(next, lower ? ['dependents-lowered'] : ['dependents-kept-in-place']);
    }
    case 'setPose': {
      onlyFields(o, ['op', 'stoneId', 'pose', 'mode'], where, extra);
      const i = indexOf(stones, stoneId, extra);
      const mode = o.mode === undefined ? 'exact' : asString(o.mode, `${where}.mode`, extra);
      if (mode !== 'exact' && mode !== 'drop') throw invalidInput('bad-pose-mode', { detail: "mode: 'exact' | 'drop'", ...extra });
      const want = q(parsePose(o.pose, `${where}.pose`, extra));
      const others = stones.filter((_, j) => j !== i);
      const pose = mode === 'drop' ? drop(stones[i], want, others) : want;
      const next = stones.map((s, j) => (j === i ? { ...s, ...pose } : s));
      const bad = misfit(next, i, pose, extra);
      if (bad) throw bad;
      if (next[i].fixed && !touchesFloor(next[i])) throw new ContractError('conflict', { code: 'fixed-off-floor', detail: 'a fixed object must stay on the floor (loosen it first)', ...extra });
      return done(next, mode === 'drop' ? ['dropped'] : []);
    }
    case 'swapAsset':
    case 'setScale':
    case 'setMirror': {
      const i = indexOf(stones, stoneId, extra);
      const s = stones[i];
      let item: TrayItem;
      if (op === 'swapAsset') {
        onlyFields(o, ['op', 'stoneId', 'source'], where, extra);
        item = trayItemOf(o.source, `${where}.source`, extra);
      } else {
        if (!s.asset) throw new ContractError('conflict', { code: 'unsupported', detail: `${op} works on natural objects; for a shaped stone use swapAsset with a tray source`, ...extra });
        const a = naturalAsset(s.asset.id)!;
        if (op === 'setScale') {
          onlyFields(o, ['op', 'stoneId', 'scale'], where, extra);
          item = trayItemOf({ type: 'natural', assetId: a.id, scale: o.scale, mirror: s.asset.mirror }, `${where}`, extra);
        } else {
          onlyFields(o, ['op', 'stoneId', 'mirror'], where, extra);
          item = trayItemOf({ type: 'natural', assetId: a.id, scale: s.asset.scale, mirror: asBoolean(o.mirror, `${where}.mirror`, extra) }, `${where}`, extra);
        }
      }
      const next = swapStone(stones, i, item);
      return done(next, ['relowered-by-rule']);
    }
    case 'setFixed': {
      onlyFields(o, ['op', 'stoneId', 'fixed'], where, extra);
      const i = indexOf(stones, stoneId, extra);
      const fixed = asBoolean(o.fixed, `${where}.fixed`, extra);
      if (stones[i].fixed === fixed) return done(stones, ['no-change']);
      if (fixed && !touchesFloor(stones[i])) throw new ContractError('conflict', { code: 'fixed-off-floor', detail: 'only an object within 2 mm of the floor can be fixed', ...extra });
      const next = setFixed(stones, i, fixed);
      if (!next) throw new ContractError('conflict', { code: 'all-fixed', ...extra });
      return done(next);
    }
    default:
      throw invalidInput('unknown-operation', { detail: `${where}.op`, ...extra });
  }
}

/**
 * Apply operations in order to a copy; all or nothing. The first failing operation ends the call
 * with its index and object, and nothing is returned but the reason (the input is never changed).
 */
export function applyOperations(recipe: StoneBalanceRecipe, ops: unknown): { recipe: StoneBalanceRecipe; changes: Change[] } {
  if (!Array.isArray(ops) || ops.length === 0) throw invalidInput('expected-operations', { detail: 'ops: a non-empty array' });
  if (ops.length > LIMITS.maxOperations) throw new ContractError('limit-exceeded', { code: 'too-many-operations', detail: `at most ${LIMITS.maxOperations}` });
  let stones = recipe.stones.map((s) => ({ ...s }));
  const changes: Change[] = [];
  ops.forEach((raw, k) => {
    const r = applyOne(stones, raw, k);
    stones = r.stones;
    changes.push(r.change);
  });
  const out = draft(stones, recipe.title);
  // The result must still be a valid recipe (or draft): the same check as any loaded recipe.
  const back = readDraft(JSON.parse(JSON.stringify(out)));
  if (!back.ok) throw new ContractError('conflict', { ...back.problem, detail: `result: ${back.problem.detail ?? ''}` });
  return { recipe: back.recipe, changes };
}

// ── Public functions ────────────────────────────────────────────────────────────────────────────

/** Validation summary returned with every recipe an operation produces. */
function summary(recipe: StoneBalanceRecipe) {
  const c = checkDraft(recipe).check;
  return { objects: recipe.stones.length, verifiable: c.verifiable, editorNotes: c.editorNotes, official: 'not checked (use verifyRecipe)' as const };
}

/**
 * Start a draft: `{ from: 'empty', title? }`, `{ from: 'preset', presetId }`, or
 * `{ from: 'stones', title?, stones: [{ stoneId, source, pose, fixed? }] }` (each placed exactly at
 * its pose, then fixed flags set; same rules and atomicity as editRecipe).
 */
export function createRecipe(req: unknown) {
  return guarded<object>(req, async () => {
    const r = asObject(req, 'request');
    const from = asString(r.from, 'from');
    let title: string | undefined;
    if (r.title !== undefined) {
      title = asString(r.title, 'title');
      if (title.length > 80) throw invalidInput('out-of-range', { detail: 'title: at most 80 characters' });
    }
    if (from === 'empty') {
      onlyFields(r, ['from', 'title'], 'request');
      const recipe = draft([], title);
      return reply('ok', { recipe, fingerprint: fingerprintOf(recipe), changes: [], validation: summary(recipe) });
    }
    if (from === 'preset') {
      onlyFields(r, ['from', 'presetId'], 'request');
      const p = await getPreset({ presetId: r.presetId });
      if (p.status !== 'ok') return p;
      const recipe = (p.data as { recipe: StoneBalanceRecipe }).recipe;
      return reply('ok', { recipe, fingerprint: fingerprintOf(recipe), changes: [], validation: summary(recipe) });
    }
    if (from === 'stones') {
      onlyFields(r, ['from', 'title', 'stones'], 'request');
      if (!Array.isArray(r.stones) || r.stones.length === 0) throw invalidInput('expected-array', { detail: 'stones' });
      if (r.stones.length > LIMITS.maxStones) throw new ContractError('limit-exceeded', { code: 'too-many-stones' });
      const ops: unknown[] = [];
      const fix: unknown[] = [];
      r.stones.forEach((raw, k) => {
        const s = asObject(raw, `stones[${k}]`);
        onlyFields(s, ['stoneId', 'source', 'pose', 'fixed'], `stones[${k}]`);
        ops.push({ op: 'add', stoneId: s.stoneId, source: s.source, placement: { mode: 'exact', pose: s.pose } });
        if (s.fixed !== undefined && asBoolean(s.fixed, `stones[${k}].fixed`)) fix.push({ op: 'setFixed', stoneId: s.stoneId, fixed: true });
      });
      const { recipe, changes } = applyOperations(draft([], title), [...ops, ...fix]);
      return reply('ok', { recipe, fingerprint: fingerprintOf(recipe), changes, validation: summary(recipe) });
    }
    throw invalidInput('bad-from', { detail: "from: 'empty' | 'preset' | 'stones'" });
  });
}

/** Any v1/v2/v3 recipe (or a 0–1 object draft) as a normalized v3 draft, with its fingerprint. Ignored fields are reported. */
export function normalizeRecipe(req: unknown) {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['recipe'], 'request');
    const { recipe, ignored } = requireDraft(r.recipe);
    return reply('ok', { recipe, fingerprint: fingerprintOf(recipe), validation: summary(recipe) }, ignored);
  });
}

/** Three separate answers: format, editability, verifiable. A failed check is still status 'ok' (the call worked). */
export function validateRecipeInput(req: unknown) {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['recipe'], 'request');
    const { check, recipe, ignored } = checkDraft(r.recipe);
    return reply('ok', { ...check, fingerprint: recipe ? fingerprintOf(recipe) : null, official: 'not checked (use verifyRecipe)' }, ignored);
  });
}

/**
 * Edit by operations on immutable stone ids. `fingerprint`, if given, must match the recipe as read
 * (else 'conflict' stale-fingerprint). Returns a new recipe; the input is never changed.
 */
export function editRecipe(req: unknown) {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['recipe', 'fingerprint', 'ops'], 'request');
    const { recipe, ignored } = requireDraft(r.recipe);
    const before = fingerprintOf(recipe);
    if (r.fingerprint !== undefined && asString(r.fingerprint, 'fingerprint') !== before) throw new ContractError('conflict', { code: 'stale-fingerprint', detail: `recipe is ${before}` });
    const { recipe: next, changes } = applyOperations(recipe, r.ops);
    return reply('ok', { recipe: next, fingerprint: fingerprintOf(next), previousFingerprint: before, changes, validation: summary(next) }, ignored);
  });
}

export type { Vec, Reply };
