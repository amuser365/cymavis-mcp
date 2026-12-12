// Rock Balancing — agent asset catalog (RB2-F6 S1). Read-only views of the existing sources: the
// 32 natural objects (natural.ts + generated data), the shaped-stone tray (editor.ts TRAY), the
// preset catalog (presets.ts) and the example recipes (recipe.ts). Nothing is copied by hand: every
// number comes from those modules at call time. Summaries and detailed shapes are separate calls so
// an agent does not pay for outlines it does not need.

import { convexHull, makeStoneShape, placePolygon, polygonArea, quantise, type Vec } from '../geometry';
import { NATURAL_ASSETS, NATURAL_COMPOUND_ASSETS, naturalAsset, naturalOutline, naturalParts, SCALE_MAX, SCALE_MIN, type NaturalAssetData } from '../natural';
import { EXAMPLES, MATERIALS, naturalStone, RECIPE_VERSION, type ExampleId, type Material, type StoneSpec } from '../recipe';
import { massOf, PHYSICS } from '../physics';
import { PRESETS, presetRecipe, type PresetEntry } from '../presets';
import { seatTurn, TRAY, trayVariant, VARIANTS, type TrayItem } from '../editor';
import { DEFAULT_BUDGET } from '../assist';
import { asBoolean, asNumber, asObject, asString, CONTRACT_VERSION, ContractError, fingerprintOf, guarded, LIMITS, onlyFields, reply, type Reply } from './contracts';

const MATERIAL_NOTE = 'Simulation material picked from colour and grain of the picture; not a mineral identification.';

const range = (lo: number, hi: number) => ({ min: lo, max: hi });
const bbox = (pts: Vec[]): [number, number] => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [quantise(Math.max(...xs) - Math.min(...xs)), quantise(Math.max(...ys) - Math.min(...ys))];
};

/** Mass per metre of thickness (2D model, areal density), its centre and inertia about it. */
function massInfo(outline: Vec[], material: Material) {
  const density = PHYSICS.density[material];
  const m = massOf(outline, density);
  return {
    massKgPerM: round6(m.mass),
    comInOutlineFrame: [round6(m.cx), round6(m.cy)] as Vec,
    inertiaKgM: round6(m.inertia),
    densityKgPerM2: density,
    basis: '2D rigid body, uniform areal density (physics.ts PHYSICS.density); per metre of depth. Only ratios matter for balance. A model value, not a measured stone.',
  };
}
const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

const presetUse = (assetId: string) => PRESETS.filter((p) => 'placements' in p.recipeRef && p.recipeRef.placements.some((pl) => pl[1] === assetId)).map((p) => p.id);

// ── Natural assets ──────────────────────────────────────────────────────────────────────────────

function naturalSummary(a: NaturalAssetData) {
  return {
    assetId: a.id,
    version: a.version,
    type: 'natural' as const,
    compound: !!a.parts,
    category: a.category,
    material: a.material,
    name: a.name,
    sizeM: a.sizeM,
    scale: range(SCALE_MIN, a.maxScale),
    mirror: true,
    parts: a.parts?.length ?? 1,
  };
}

function shapedSummary(t: TrayItem) {
  return {
    trayKey: t.key,
    type: 'shaped' as const,
    kind: t.kind,
    material: t.material,
    baseSizeM: [t.width, t.height] as [number, number],
    seed: t.seed,
    variants: VARIANTS,
    scale: range(SCALE_MIN, SCALE_MAX),
  };
}

/** Scale as a request may give it: within the object's range, on the 0.01 step the editor uses (never clamped silently). */
export function checkScale(v: unknown, max: number, where: string, extra = {}): number {
  const k = asNumber(v, where, SCALE_MIN, max, extra);
  if (Math.abs(k * 100 - Math.round(k * 100)) > 1e-9) throw new ContractError('invalid-input', { code: 'scale-step', detail: `${where}: use steps of 0.01`, ...extra });
  return Math.round(k * 100) / 100;
}

export function checkVariant(v: unknown, where: string, extra = {}): number {
  const n = asNumber(v, where, 0, VARIANTS - 1, extra);
  if (!Number.isInteger(n)) throw new ContractError('invalid-input', { code: 'expected-integer', detail: where, ...extra });
  return n;
}

function naturalDetail(a: NaturalAssetData, scale: number, mirror: boolean) {
  const ref = { id: a.id, version: a.version, scale, mirror };
  const outline = naturalOutline(ref)!;
  const parts = naturalParts(ref);
  const stone = naturalStone('probe', ref)!;
  const rest = seatTurn(stone);
  const atRest = placePolygon(outline, { x: 0, y: 0, angle: rest });
  return {
    ...naturalSummary(a),
    at: { scale, mirror },
    frame: 'Metres, y up, origin at the traced area centroid, counter-clockwise; the collider’s own centre of mass is mass.comInOutlineFrame (within 0.2 mm of the origin after hull and 0.1 mm rounding). A recipe pose (x, y, angle) places this origin; rotation is counter-clockwise positive, applied after scale and mirror.',
    outline,
    outlineKind: parts ? 'concave (simple polygon); collides as the convex parts below, never as one hull' : 'convex',
    collisionParts: parts ?? [outline],
    boundsM: bbox(outline),
    areaM2: round6(polygonArea(outline)),
    mass: massInfo(outline, a.material),
    materialNote: MATERIAL_NOTE,
    estimates: {
      basis: 'geometry-estimate (no physics): how it would sit on level ground; not a promise that a stack holds',
      restAngleRad: rest,
      heightAtRestM: bbox(atRest)[1],
      widthAtRestM: bbox(atRest)[0],
      convexity: a.convexity ?? round6(polygonArea(outline) / polygonArea(convexHull(outline))),
      hollowGapMm: a.gapMm ?? null,
    },
    usedInPresets: presetUse(a.id),
    image: {
      ...a.image,
      note: 'Picture at scale 1, unmirrored: origin is the outline centroid in crop pixels (x right, y down). Draw it scaled by `scale`, flipped for mirror, at the stone pose.',
    },
    source: a.source,
  };
}

function shapedDetail(t: TrayItem, variant: number, scale: number) {
  const v = trayVariant(t, variant, scale);
  const vertices = makeStoneShape({ kind: v.kind, width: v.width, height: v.height, seed: v.seed });
  return {
    ...shapedSummary(t),
    at: { variant, scale },
    generator: { kind: v.kind, widthM: v.width, heightM: v.height, seed: v.seed, rule: 'makeStoneShape(kind, width × scale, height × scale, seed + variant × 7919); the recipe stores the resulting outline' },
    frame: 'Metres, y up, origin at the area centroid, counter-clockwise, convex. Shaped stones have a level bottom (rest angle 0).',
    outline: vertices,
    outlineKind: 'convex',
    collisionParts: [vertices],
    boundsM: bbox(vertices),
    areaM2: round6(polygonArea(vertices)),
    mass: massInfo(vertices, t.material),
    materialNote: t.kind === 'branch' ? 'A branch is always wood.' : 'Shaped stones: basalt, granite and sandstone behave the same in sb-physics-2 (same density and friction).',
    estimates: { basis: 'geometry-estimate', restAngleRad: 0 },
  };
}

/** Summaries of every object an agent can place: the 32 natural objects and the 9 shaped tray stones. */
export function listAssets(req: unknown = {}): Promise<Reply<{ natural: ReturnType<typeof naturalSummary>[]; shaped: ReturnType<typeof shapedSummary>[] }>> {
  return guarded(req, () => {
    onlyFields(asObject(req, 'request'), [], 'request');
    return reply('ok', {
      natural: [...NATURAL_ASSETS, ...NATURAL_COMPOUND_ASSETS].map(naturalSummary),
      shaped: TRAY.map(shapedSummary),
    });
  });
}

/**
 * One object in detail at a size and facing: `{ assetId, scale?, mirror? }` for a natural object, or
 * `{ trayKey, variant?, scale? }` for a shaped stone. Defaults: scale 1 (natural objects whose limit
 * is below 1: their limit), mirror false, variant 0.
 */
export function getAsset(req: unknown): Promise<Reply<object>> {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    if (r.assetId !== undefined) {
      onlyFields(r, ['assetId', 'scale', 'mirror'], 'request');
      const id = asString(r.assetId, 'assetId');
      const a = naturalAsset(id);
      if (!a) throw new ContractError('not-found', { code: 'unknown-asset', detail: id });
      const scale = r.scale === undefined ? Math.min(1, a.maxScale) : checkScale(r.scale, a.maxScale, 'scale');
      const mirror = r.mirror === undefined ? false : asBoolean(r.mirror, 'mirror');
      return reply('ok', naturalDetail(a, scale, mirror));
    }
    onlyFields(r, ['trayKey', 'variant', 'scale'], 'request');
    const key = asString(r.trayKey, 'assetId or trayKey');
    const t = TRAY.find((x) => x.key === key);
    if (!t) throw new ContractError('not-found', { code: 'unknown-tray-key', detail: key });
    const variant = r.variant === undefined ? 0 : checkVariant(r.variant, 'variant');
    const scale = r.scale === undefined ? 1 : checkScale(r.scale, SCALE_MAX, 'scale');
    return reply('ok', shapedDetail(t, variant, scale));
  });
}

// ── Presets ─────────────────────────────────────────────────────────────────────────────────────

/**
 * The three negative example recipes (recipe.ts EXAMPLES) are not in the studio's preset list; they
 * are listed here as test pieces the check must catch. Expected grade from test:stone.
 */
const NEGATIVE: Record<string, { reason: 'tipped' | 'floating' | 'slid'; title: { ko: string; en: string }; description: { ko: string; en: string } }> = {
  overhang: { reason: 'tipped', title: { ko: '끝에 걸친 돌', en: 'Overhang' }, description: { ko: '맨 위 돌의 무게중심이 받침면 끝을 0.3 mm 넘어요. 균형 잡힌 듯 보여도 천천히 넘어가요.', en: 'The top stone’s centre of mass is 0.3 mm past the end of its support face: looks balanced, slowly tips.' } },
  floating: { reason: 'floating', title: { ko: '떠 있는 돌', en: 'Floating' }, description: { ko: '맨 위 돌이 3 cm 떠 있어요.', en: 'The top stone hangs 3 cm in the air.' } },
  slide: { reason: 'slid', title: { ko: '미끄러지는 돌', en: 'Slide' }, description: { ko: '마찰각(35°)보다 가파른 37.8° 면 위의 돌이라 미끄러져요.', en: 'A stone on a 37.8° face, steeper than the 35° friction angle: it slides.' } },
};
const NEGATIVE_IDS = Object.keys(NEGATIVE) as ExampleId[];

function presetSummary(p: PresetEntry) {
  const r = presetRecipe(p.id)!;
  return {
    presetId: p.id,
    code: p.code ?? null,
    collection: p.collection,
    role: 'preset' as const,
    listedInStudio: true,
    title: p.title,
    description: p.description,
    difficulty: p.difficulty,
    tags: p.tags,
    objects: r.stones.length,
    objectTypes: p.collection === 'nature' ? 'natural objects only' : 'shaped stones only',
    fixedStoneIds: r.stones.filter((s) => s.fixed).map((s) => s.id),
    note: p.id === 'natureArch' ? 'Corbelled arch (stones step inward and press each other), not a wedge (voussoir) arch.' : undefined,
    recorded: { grade: p.validation.status, stateHash: p.validation.stateHash, engine: p.validation.engine, physics: p.validation.physics, checkedAt: p.validation.checkedAt, basis: 'recorded official check (re-run it with verifyRecipe)' },
  };
}

function negativeSummary(id: ExampleId) {
  const n = NEGATIVE[id];
  const r = EXAMPLES[id]();
  return {
    presetId: id,
    code: null,
    collection: 'geometry' as const,
    role: 'negative-example' as const,
    listedInStudio: false,
    title: n.title,
    description: n.description,
    difficulty: null,
    tags: [],
    objects: r.stones.length,
    objectTypes: 'shaped stones only',
    fixedStoneIds: r.stones.filter((s) => s.fixed).map((s) => s.id),
    expected: { grade: 'retune' as const, reason: n.reason, basis: 'test:stone expectation' },
    recorded: null,
  };
}

/** The 14 pieces: 6 natural presets, 5 shaped-stone presets, and 3 negative examples (not in the studio list). */
export function listPresets(req: unknown = {}) {
  return guarded<object>(req, () => {
    onlyFields(asObject(req, 'request'), [], 'request');
    return reply('ok', { presets: [...PRESETS.map(presetSummary), ...NEGATIVE_IDS.map(negativeSummary)] });
  });
}

/** One preset's summary and its recipe (a fresh copy), with the recipe's fingerprint. */
export function getPreset(req: unknown): Promise<Reply<object>> {
  return guarded<object>(req, () => {
    const r = asObject(req, 'request');
    onlyFields(r, ['presetId'], 'request');
    const id = asString(r.presetId, 'presetId');
    const p = PRESETS.find((x) => x.id === id);
    if (p) {
      const recipe = presetRecipe(id)!;
      return reply('ok', { ...presetSummary(p), recipe, fingerprint: fingerprintOf(recipe) });
    }
    if ((NEGATIVE_IDS as string[]).includes(id)) {
      const recipe = EXAMPLES[id as ExampleId]();
      return reply('ok', { ...negativeSummary(id as ExampleId), recipe, fingerprint: fingerprintOf(recipe) });
    }
    throw new ContractError('not-found', { code: 'unknown-preset', detail: id });
  });
}

// ── Capabilities ────────────────────────────────────────────────────────────────────────────────

export function getCapabilities(req: unknown = {}) {
  return guarded<object>(req, () => {
    onlyFields(asObject(req, 'request'), [], 'request');
    return reply('ok', {
      contractVersion: CONTRACT_VERSION,
      recipe: { write: RECIPE_VERSION, read: [1, 2, 3], kind: 'cymavis.stone-balance', shapeVersion: 'sb-shape-1', fingerprint: 'sbf1 = FNV-1a 64 over a canonical serialization (not a signature)' },
      units: {
        length: 'm', angle: 'rad', grid: '0.1 mm and 0.1 mrad (values are rounded to it)',
        axes: 'x right, y up; the floor is the half-plane y ≤ 0; x = 0 is the middle of the work area',
        angleSign: 'counter-clockwise positive, wrapped into −π…π',
        pose: 'position of the object’s area centroid (= centre of mass) and its turn',
        conversions: 'mm = m × 1000; deg = rad × 180 / π. Requests take m and rad only.',
      },
      limits: {
        ...LIMITS,
        minStonesToVerify: 2,
        recipePose: { x: [-1, 1], y: [-0.05, 2], angle: [-Math.PI, Math.PI] },
        editorPose: { absX: 0.6, maxY: 1.2, belowFloorM: 0.0002, overlapM: 0.0005 },
        recipeOverlapM: 0.002,
        fixedFloorToleranceM: 0.002,
        scale: { min: SCALE_MIN, max: SCALE_MAX, step: 0.01, note: 'some natural objects have a lower limit (their maxScale)' },
        outlinePoints: [3, 48],
      },
      grades: {
        official: ['holds-nudge', 'holds', 'retune'],
        failReasons: ['floating', 'tipped', 'slid'],
        meaning: {
          'holds-nudge': 'stood 20 model seconds untouched and came back after a small push left and right to each of the highest loose objects (up to 3)',
          holds: 'stood 20 s untouched, but a small push knocked it over',
          retune: 'moved past the limits during the 20 s',
        },
        conditions: { holdSeconds: PHYSICS.holdSeconds, dt: PHYSICS.dt, gravity: PHYSICS.gravity, friction: PHYSICS.friction, restitution: PHYSICS.restitution, nudgeSpeedMps: PHYSICS.nudgeSpeed, nudgeSeconds: PHYSICS.nudgeSeconds, nudgeStones: PHYSICS.nudgeStones, maxShiftM: PHYSICS.maxShift, maxTurnRad: PHYSICS.maxTurn, nudgeMaxShiftM: PHYSICS.nudgeMaxShift, nudgeMaxTurnRad: PHYSICS.nudgeMaxTurn, density: PHYSICS.density },
        evidence: ['official (checkBalance)', 'engine-observation (1 s run in the local search)', 'geometry-estimate (contacts, centre over support)'],
      },
      materials: { list: MATERIALS, note: MATERIAL_NOTE },
      search: { defaultBudget: DEFAULT_BUDGET, maxBudget: DEFAULT_BUDGET, results: ['found', 'already-holds', 'none', 'timeout', 'cancelled', 'error'], window: 'x ±20 mm, turn ±10°, from 1 cm above down; the selected object only' },
      features: {
        catalog: true, createRecipe: true, editOperations: ['add', 'remove', 'setPose', 'swapAsset', 'setScale', 'setMirror', 'setFixed'],
        analyzeContacts: true, officialVerify: true, localSearch: true, applySuggestion: true, cancellation: 'cooperative (between slices)',
      },
      unsupported: [
        'wedge (voussoir) arch generation', 'insertion path checking (a suggestion is a final pose only)', 'whole-piece search or automatic composition',
        'PNG rendering', 'gallery submission or share links', 'MCP tools (local functions only in this version)', 'natural language or aesthetic judgement',
        'gluing, mid-air fixing, overriding mass/friction/material', 'final poses and contact forces after the check (the engine result does not include them)',
      ],
    });
  });
}

export type { StoneSpec };
