/**
 * Environment catalogue (RB4-S4). Pure data: no React, no page, no routing, so a later app can reuse it.
 * An environment is a UI setting only. It is not part of recipe v3 and never touches physics, poses, undo or grades.
 *
 * Pictures: service WebP copies made by scripts/rb4/build-env-images.mjs from the Owner originals.
 * anchor = row of the visual resting surface (fraction from the picture's top), where the physics floor line is drawn.
 *   Rule: the far edge of the rock platform against the water (`edge`, from scripts/rb4/env-anchor.mjs and checked by eye
 *   on the grid sheets) plus one third of the platform's visible depth: anchor = edge + (1 − edge) / 3.
 * focusX = column kept in the middle when the picture is wider than the screen (texture-weighted centre of the platform).
 */

import type { AmbientProfileId } from './sound/assets';

export type EnvironmentId = 'river-sanctuary' | 'ocean-silence' | 'mountain-stillness' | 'rain-forest' | 'moonlit-balance' | 'classic';

export interface EnvironmentPicture {
  src: string;
  width: number;
  height: number;
  /** Far edge of the platform (measured), kept for the record and the checks. */
  edge: number;
  anchor: number;
  focusX: number;
}

/**
 * Object lighting for a setting (RB4-S6-A). Display only: it colours the stones and wood so they sit in the picture's
 * light. Never physics, poses, recipes or grades; never the tray thumbnails, outlines, guides or any UI.
 * Per channel: grey = luma; c = grey + saturation·(c − grey); c = c·brightness·tint/255; c = lift + c·(1 − lift/255).
 * Final values (Owner RB4-S6-A/B final approval): moonlit 0.70 / 0.72, the other settings as drafted in S6-A. No further tuning.
 */
export interface LightProfile {
  brightness: number;
  saturation: number;
  /** Colour temperature as a multiply colour (255,255,255 = neutral). */
  tint: readonly [number, number, number];
  /** Raises the darkest tones (0–255) so dark basalt and wood edges stay readable on a dark picture. */
  lift: number;
  /** Strength (0–1) of the floor contact shadow under objects that touch the ground. */
  shadow: number;
}

export interface EnvironmentEntry {
  id: EnvironmentId;
  /** Catalogue number in the RB4 plan (ENV-02 Zen Garden is left out). */
  code: string;
  name: { ko: string; en: string };
  /** null = the dark studio drawn by drawStones (Classic). */
  landscape: EnvironmentPicture | null;
  portrait: EnvironmentPicture | null;
  thumb: string | null;
  /** Picture brightness, for later tone work (S6): mean luma of the originals (S0 audit). */
  tone: 'bright' | 'mid' | 'dark';
  /** Ambient sound set (sound/assets.ts AMBIENT_PROFILES, RB4-S5); 'none' = stone and wood sounds only. */
  audioProfile: AmbientProfileId | 'none';
  access: 'free' | 'expansion' | 'classic';
  /** Object lighting (RB4-S6-A); null = objects drawn as they are (Classic keeps its pixels). */
  light: LightProfile | null;
  /** Shown in the web picker by default. Others only with ?envs=all (a review path, not access control). */
  web: boolean;
}

const anchorOf = (edge: number) => Math.round((edge + (1 - edge) / 3) * 1000) / 1000;
const BASE = '/rock-balancing/env/';
const pic = (slug: string, kind: 'landscape' | 'portrait', edge: number, focusX: number): EnvironmentPicture => ({
  src: `${BASE}${slug}-${kind}.webp`,
  width: kind === 'landscape' ? 1672 : 941,
  height: kind === 'landscape' ? 941 : 1672,
  edge,
  anchor: anchorOf(edge),
  focusX,
});

export const ENVIRONMENT_CATALOG: readonly EnvironmentEntry[] = [
  {
    id: 'river-sanctuary', code: 'ENV-01', name: { ko: '고요한 강가', en: 'Quiet river' },
    landscape: pic('river-sanctuary', 'landscape', 0.764, 0.47), portrait: pic('river-sanctuary', 'portrait', 0.737, 0.47),
    thumb: `${BASE}river-sanctuary-thumb.webp`, tone: 'mid', audioProfile: 'river', access: 'free', web: true,
    light: { brightness: 1, saturation: 0.96, tint: [255, 255, 255], lift: 0, shadow: 0.55 },
  },
  {
    id: 'ocean-silence', code: 'ENV-03', name: { ko: '고요한 해안', en: 'Ocean silence' },
    landscape: pic('ocean-silence', 'landscape', 0.8, 0.49), portrait: pic('ocean-silence', 'portrait', 0.744, 0.48),
    thumb: `${BASE}ocean-silence-thumb.webp`, tone: 'bright', audioProfile: 'ocean', access: 'expansion', web: false,
    light: { brightness: 1.03, saturation: 0.98, tint: [255, 241, 224], lift: 0, shadow: 0.5 },
  },
  {
    id: 'mountain-stillness', code: 'ENV-04', name: { ko: '산의 고요', en: 'Mountain stillness' },
    landscape: pic('mountain-stillness', 'landscape', 0.782, 0.46), portrait: pic('mountain-stillness', 'portrait', 0.732, 0.48),
    thumb: `${BASE}mountain-stillness-thumb.webp`, tone: 'mid', audioProfile: 'mountain', access: 'expansion', web: false,
    light: { brightness: 1, saturation: 0.95, tint: [247, 250, 255], lift: 0, shadow: 0.55 },
  },
  {
    id: 'rain-forest', code: 'ENV-05', name: { ko: '비 내리는 숲', en: 'Rain forest' },
    landscape: pic('rain-forest', 'landscape', 0.747, 0.45), portrait: pic('rain-forest', 'portrait', 0.704, 0.49),
    thumb: `${BASE}rain-forest-thumb.webp`, tone: 'mid', audioProfile: 'rain', access: 'expansion', web: false,
    light: { brightness: 0.86, saturation: 0.85, tint: [238, 245, 255], lift: 0, shadow: 0.6 },
  },
  {
    id: 'moonlit-balance', code: 'ENV-06', name: { ko: '달빛의 균형', en: 'Moonlit balance' },
    landscape: pic('moonlit-balance', 'landscape', 0.698, 0.46), portrait: pic('moonlit-balance', 'portrait', 0.709, 0.5),
    thumb: `${BASE}moonlit-balance-thumb.webp`, tone: 'dark', audioProfile: 'moon', access: 'expansion', web: false,
    light: { brightness: 0.7, saturation: 0.72, tint: [228, 235, 252], lift: 16, shadow: 0.6 }, // Owner S6-A/B final approval §1 (was 0.62 / 0.65)
  },
  {
    id: 'classic', code: 'Classic', name: { ko: '어두운 작업실', en: 'Dark studio' },
    landscape: null, portrait: null, thumb: null, tone: 'dark', audioProfile: 'none', access: 'classic', web: true, // Owner S6-D approval: no nature bed, stones only
    light: null,
  },
];

export const DEFAULT_ENVIRONMENT: EnvironmentId = 'river-sanctuary';

/** The environments a picker shows: the web list, or every one on the review path (?envs=all). */
export function visibleEnvironments(all: boolean): EnvironmentEntry[] {
  return ENVIRONMENT_CATALOG.filter((e) => all || e.web);
}

/**
 * The environment to use for a stored or requested id: the id itself when it is in the visible list, otherwise the
 * default (a stored expansion id with the web list, an unknown or removed id, or nothing stored).
 */
export function resolveEnvironment(id: string | null | undefined, all: boolean): EnvironmentEntry {
  const list = visibleEnvironments(all);
  return list.find((e) => e.id === id) ?? list.find((e) => e.id === DEFAULT_ENVIRONMENT) ?? list[0];
}

export const ENVIRONMENT_STORAGE_KEY = 'rock-balancing.env.v1';
