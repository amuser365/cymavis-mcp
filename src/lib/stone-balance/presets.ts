// Rock Balancing Studio — preset catalog (RB2-F4). Pure data and one builder: the web page, the
// checks and, later, MCP read it. The recipe format (recipe.ts) stays the single source of truth:
// a natural preset is a list of placements that turn into recipe stones through naturalStone, and
// a geometry preset points at one of the existing EXAMPLES (their ids and recipes are unchanged).
//
// Every placement below was found with the real engine and passed the official check
// (checkBalance, sb-physics-2) as it is stored here; test:stone checks each one again and compares
// the state hash. The search that found them used fixed seeds and run limits (docs/specs/2026-12-08-rb2-f4-natural-presets.md).

import { EXAMPLES, naturalStone, recipe, type ExampleId, type StoneBalanceRecipe, type StoneSpec } from './recipe';
import { naturalAsset } from './natural';

/** One natural object in a preset: asset, size, facing, and its pose (metres, radians), as in a recipe stone. */
export type Placement = readonly [id: string, asset: string, scale: number, mirror: boolean, x: number, y: number, angle: number];

export type Collection = 'nature' | 'geometry';
export type PresetTag = 'tower' | 'lean' | 'point-contact' | 'arch' | 'lever' | 'cradle' | 'bridge';

export interface PresetValidation {
  engine: string;
  physics: string;
  /** Asset version every natural object in the preset was traced at. */
  assetVersion: number;
  status: 'holds-nudge' | 'holds';
  /** FNV-1a hash of the final poses of the official check (BalanceResult.stateHash). */
  stateHash: string;
  checkedAt: string;
}

export interface PresetEntry {
  id: string;
  /** Short code from the F4 brief (N01–N06), for reports. */
  code?: string;
  collection: Collection;
  title: { ko: string; en: string };
  description: { ko: string; en: string };
  difficulty: 1 | 2 | 3;
  tags: PresetTag[];
  /** Either the placements of a natural preset, or the id of an existing example recipe. */
  recipeRef: { placements: readonly Placement[] } | { example: ExampleId };
  validation: PresetValidation;
  /** Never set on a preset in this file: every stone is loose unless a preset says otherwise and is approved. */
  fixed?: readonly string[];
}

const ENGINE = 'rapier2d-deterministic-compat@0.21.0';
const PHYSICS_ID = 'sb-physics-2';
const checked = (stateHash: string, status: PresetValidation['status'] = 'holds-nudge'): PresetValidation => ({ engine: ENGINE, physics: PHYSICS_ID, assetVersion: 1, status, stateHash, checkedAt: '2026-12-08' });

export const PRESETS: readonly PresetEntry[] = [
  {
    id: 'natureQuietTower', code: 'N01', collection: 'nature', difficulty: 1, tags: ['tower'],
    title: { ko: '조용한 탑', en: 'Quiet Tower' },
    description: {
      ko: '넓은 판석 위에 사다리꼴 사암, 붉은 사암, 작은 강돌을 차례로 올린 네 돌 탑. 아래가 넓고 위가 작아 작은 흔들림에도 제자리로 돌아와요.',
      en: 'Four stones: a wide slab, a trapezoid sandstone, a red sandstone and a small river stone on top. Wide below and small above, it comes back after a small push.',
    },
    recipeRef: { placements: [
      ['base', 'b1-4', 1, false, 0, 0.0435, -0.0406],
      ['mid', 'c2-2', 0.9, false, 0, 0.1317, -0.0099],
      ['upper', 'c2-3', 0.7, false, 0, 0.224, 0.132],
      ['top', 'a1-2', 0.7, false, 0, 0.2947, 0.2627],
    ] },
    validation: checked('f9531248'),
  },
  {
    id: 'natureLeaning', code: 'N02', collection: 'nature', difficulty: 2, tags: ['lean'],
    title: { ko: '기울어진 균형', en: 'Leaning Balance' },
    description: {
      ko: '쐐기 판석 위에 비스듬한 판석과 긴 판석, 사암을 한 층씩 오른쪽으로 밀어 쌓았어요. 꼭대기는 받침보다 6 cm 넘게 옆에 있지만, 무게중심은 아래 돌이 받치는 면 안에 있어요.',
      en: 'On a wedge slab, a slanted slab, a long slab and a sandstone, each layer set further right. The top sits more than 6 cm to the side of the base, yet each centre of mass stays over the face below it.',
    },
    recipeRef: { placements: [
      ['s0', 'b2-1', 1, false, -0.0002, 0.0415, 0.0015],
      ['s1', 'b2-3', 0.7, true, 0.016, 0.1285, 0.342],
      ['s2', 'b1-3', 0.85, false, 0.0305, 0.1807, -0.0773],
      ['s3', 'c2-2', 0.8, false, 0.0634, 0.2378, -0.0762],
    ] },
    validation: checked('81e2d05a'),
  },
  {
    id: 'natureEdge', code: 'N03', collection: 'nature', difficulty: 3, tags: ['point-contact', 'tower'],
    title: { ko: '중력의 경계', en: 'Edge of Gravity' },
    description: {
      ko: '아래가 좁은 달걀돌을 판석 위에 세로로 세우고 붉은 사암을 얹었어요. 달걀돌이 판석에 닿는 폭은 약 1.3 cm뿐이라, 옮기면 쉽게 넘어가요.',
      en: 'A narrow-based egg stone stood upright on a slab, a red sandstone on top. The egg stone touches the slab over only about 1.3 cm, so moving it easily tips it.',
    },
    recipeRef: { placements: [
      ['base', 'b1-4', 1, false, 0, 0.0435, -0.0406],
      ['mid', 'a2-2', 1, false, 0, 0.1599, -0.0023],
      ['top', 'c2-3', 0.7, false, 0.0009, 0.2644, 0.1211],
    ] },
    validation: checked('4ed88e8f'),
  },
  {
    id: 'natureArch', code: 'N04', collection: 'nature', difficulty: 3, tags: ['arch'],
    title: { ko: '돌 아치', en: 'Stone Arch' },
    description: {
      ko: '자연석 8개로 만든 내쌓기 아치예요. 양쪽 기둥에서 돌이 한 층씩 안쪽으로 나오고, 위의 긴 판석과 강돌이 그 끝을 눌러 줘요. 긴 판석을 빼면 안쪽으로 나온 돌이 넘어가요 — 서로 기대어 서는 구조예요. 고정한 돌은 없어요.',
      en: 'A corbelled arch of eight natural stones. From each pillar the stones step inward layer by layer, and the long slab and river stone on top press their ends down. Take the slab away and the stepped stones tip inward: the stones hold each other up. No stone is fixed.',
    },
    recipeRef: { placements: [
      ['pl', 'c2-2', 1.05, false, -0.1639, 0.0521, -0.0082],
      ['pr', 'c2-2', 1.05, true, 0.1639, 0.0521, 0.0082],
      ['cl0', 'b1-4', 0.85, false, -0.1267, 0.1544, -0.0027],
      ['cr0', 'b1-4', 0.85, true, 0.1267, 0.1544, 0.0033],
      ['cl1', 'c2-4', 0.8, false, -0.1026, 0.2278, 0.0162],
      ['cr1', 'c2-4', 0.8, true, 0.104, 0.2281, -0.0495],
      ['span', 'b1-3', 0.95, false, 0.0009, 0.2928, -0.0117],
      ['cap', 'a1-2', 0.75, false, 0.0007, 0.3393, -0.0153],
    ] },
    validation: checked('cc028ce2'),
  },
  {
    id: 'natureBranchScale', code: 'N05', collection: 'nature', difficulty: 2, tags: ['lever'],
    title: { ko: '가지 저울', en: 'Branch Scale' },
    description: {
      ko: '사암 받침돌 위에 곧은 유목을 걸치고 양 끝에 강돌을 얹었어요. 받침점에 대한 돌림힘이 맞도록 오른쪽 돌의 자리를 계산해 놓았어요. 받침돌도 고정하지 않았어요.',
      en: 'A straight piece of driftwood across a sandstone, a river stone near each end. The right stone sits where the turning forces about the support cancel. The support stone is not fixed either.',
    },
    recipeRef: { placements: [
      ['rock', 'c2-2', 1, false, -0.0061, 0.0499, -0.0082],
      ['branch', 'd1-1', 1, false, -0.015, 0.1368, 0.104],
      ['left', 'a1-2', 0.8, false, -0.1214, 0.1814, 0.0996],
      ['right', 'a1-4', 0.7, false, 0.1149, 0.2123, -0.0652],
    ] },
    validation: checked('5fb3e17f'),
  },
  {
    id: 'natureCradle', code: 'N06', collection: 'nature', difficulty: 1, tags: ['cradle'],
    title: { ko: '자연의 품', en: 'Nature’s Cradle' },
    description: {
      ko: 'Y자 가지의 갈래 사이에 둥근 세모돌이 안겨 있어요. 돌은 가지 안쪽의 두 면에 닿아 서 있고, 가지도 고정하지 않았어요.',
      en: 'A rounded triangle stone held in the fork of a Y-shaped branch. The stone rests against two inner faces of the fork; the branch is not fixed.',
    },
    recipeRef: { placements: [
      ['branch', 'd2-1', 1.2, false, 0, 0.0836, 0.1284],
      ['stone', 'a2-4', 0.8, false, -0.09, 0.1164, 0.2629],
    ] },
    validation: checked('14bd03f3'),
  },
  // Geometry (shaped stones): the five starter examples as they were, ids and recipes unchanged.
  { id: 'quietTower', collection: 'geometry', difficulty: 1, tags: ['tower'], title: { ko: '조용한 탑', en: 'Quiet tower' },
    description: { ko: '모형 돌 세 개를 넉넉히 받쳐 쌓은 탑.', en: 'Three shaped stones, all comfortably supported.' },
    recipeRef: { example: 'quietTower' }, validation: checked('d2a15214') },
  { id: 'leaningRight', collection: 'geometry', difficulty: 1, tags: ['lean'], title: { ko: '오른쪽으로 기울기', en: 'Leaning right' },
    description: { ko: '낮고 넓게, 오른쪽으로 기운 모형 돌 넷.', en: 'Four shaped stones, low and wide, leaning right.' },
    recipeRef: { example: 'leaningRight' }, validation: checked('31a1f6f6') },
  { id: 'tiltedHeart', collection: 'geometry', difficulty: 2, tags: ['lean'], title: { ko: '기운 돌 위에서', en: 'On a tilted stone' },
    description: { ko: '가운데 기운 돌의 비탈에 맞춰 위 돌을 얹었어요.', en: 'The stones above rest flush on the slope of a tilted stone.' },
    recipeRef: { example: 'tiltedHeart' }, validation: checked('edfef1c9') },
  { id: 'bridge', collection: 'geometry', difficulty: 2, tags: ['bridge'], title: { ko: '돌다리', en: 'Stone bridge' },
    description: { ko: '고정한 받침돌 두 개 위에 긴 판석을 걸친 다리.', en: 'A long slab across two fixed stones.' },
    recipeRef: { example: 'bridge' }, validation: checked('868cbeb5'), fixed: ['pl', 'pr'] },
  { id: 'branchScale', collection: 'geometry', difficulty: 2, tags: ['lever'], title: { ko: '가지 저울', en: 'Branch scale' },
    description: { ko: '고정한 좁은 돌 위에 가지를 걸치고 양 끝에 돌을 얹은 저울.', en: 'A branch on a narrow fixed stone, a stone near each end.' },
    recipeRef: { example: 'branchScale' }, validation: checked('aada40c1', 'holds-nudge'), fixed: ['f'] },
];

export type PresetId = string;
export const presetById = (id: string): PresetEntry | undefined => PRESETS.find((p) => p.id === id);
export const presetsIn = (collection: Collection): PresetEntry[] => PRESETS.filter((p) => p.collection === collection);
/** The first-visit piece. */
export const DEFAULT_PRESET = 'natureQuietTower';

/** The recipe of a preset (a fresh copy each call). Null for an unknown id or asset. */
export function presetRecipe(id: string): StoneBalanceRecipe | null {
  const p = presetById(id);
  if (!p) return null;
  if ('example' in p.recipeRef) return EXAMPLES[p.recipeRef.example]();
  const stones: StoneSpec[] = [];
  for (const [sid, asset, scale, mirror, x, y, angle] of p.recipeRef.placements) {
    const a = naturalAsset(asset);
    const s = a && naturalStone(sid, { id: asset, version: a.version, scale, mirror });
    if (!s) return null;
    stones.push({ ...s, x, y, angle, fixed: p.fixed?.includes(sid) ?? false });
  }
  return recipe(stones, p.title.en);
}
