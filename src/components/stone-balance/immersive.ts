/**
 * Immersive workspace layout (RB4-S3.1, prototype). Pure functions: where the scene sits on a full-screen
 * canvas and where the background picture goes so that its resting surface lines up with the physics floor.
 *
 * The canvas always fills the screen; panels float over it. Opening a panel never resizes the canvas: at most
 * the camera's frame moves (and never during a drag or a turn — the caller freezes it). World coordinates,
 * physics and recipes are untouched; this is display only.
 */

/** The part of the canvas the stones are fitted into (canvas pixels). The physics floor is drawn at floorY. */
export interface Frame {
  left: number;
  right: number;
  top: number;
  floorY: number;
}

import { ENVIRONMENT_CATALOG, type EnvironmentEntry } from '@/lib/stone-balance/environments';

/** One background picture. anchor = height of the visual resting surface, as a fraction from the picture's top. */
export interface BackdropImage {
  src: string;
  width: number;
  height: number;
  anchor: number;
  /** Column kept in the middle when the picture is wider than the screen (0–1). Default 0.5. */
  focusX?: number;
}

/** The catalogue (src/lib/stone-balance/environments.ts) is the single list; this keeps the old name for the view. */
export type Environment = EnvironmentEntry;
export const ENVIRONMENTS: readonly Environment[] = ENVIRONMENT_CATALOG;

/** The picture for the workspace's own shape (not the device orientation): taller than wide = portrait. */
export function pickBackdrop(env: Environment, width: number, height: number): BackdropImage | null {
  return width < height ? env.portrait : env.landscape;
}

export interface Placement {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where to draw the picture so its anchor row lands exactly on floorY and it covers the canvas down to coverTo.
 * Plain "cover" would put the anchor wherever the crop leaves it (stones floating on the water); here the scale
 * grows just enough that the picture still reaches the top above the anchor and coverTo below it. Below coverTo
 * (behind the bottom dock) the picture may end; the caller fills that part.
 */
export function placeBackdrop(width: number, height: number, img: BackdropImage, floorY: number, coverTo = height): Placement {
  const above = img.anchor * img.height;
  const below = (1 - img.anchor) * img.height;
  const scale = Math.max(width / img.width, floorY / above, (Math.max(coverTo, floorY) - floorY) / below);
  const w = img.width * scale;
  // Centre focusX, but never leave a gap at either side.
  const x = Math.min(0, Math.max(width - w, width / 2 - (img.focusX ?? 0.5) * w));
  return { x, y: floorY - above * scale, width: w, height: img.height * scale };
}

/** Insets measured from the floating UI (canvas pixels). */
export interface Chrome {
  /** Bottom edge of the top bar (0 when hidden). */
  top: number;
  /** Top edge of the bottom dock (= height when hidden or when the dock stands at the side). */
  dockTop: number;
  /** Wide screens: left edge of the side dock (= width when there is none). */
  dockLeft: number;
}

/** The stage never gets shorter than this share of the screen: a tall panel then covers the floor instead. */
export const MIN_STAGE = 0.22;

/**
 * The frame for the scene. The floor sits above the bottom dock, leaving a strip of ground for the status pill;
 * when a panel opens taller, the floor (and the picture with it) rises, but the stage keeps at least MIN_STAGE
 * of the screen — past that the panel simply covers the lower part.
 * Wide screens put the dock at the side: the stage is then the part left of it, full height.
 * Viewing mode (no chrome): the floor at 82 % of the height.
 */
export function sceneFrame(width: number, height: number, chrome: Chrome | null): Frame {
  const side = Math.min(24, width * 0.04);
  if (!chrome) return { left: side, right: width - side, top: height * 0.08, floorY: height * 0.82 };
  // Room under the stones for the status pill, on visible ground (the pill never covers the base stone).
  const gap = Math.min(80, Math.max(62, height * 0.08));
  const top = chrome.top + 12;
  const floorY = Math.min(height * 0.9, Math.max(chrome.dockTop - gap, top + height * MIN_STAGE));
  const right = chrome.dockLeft < width ? chrome.dockLeft - side : width - side;
  return { left: side, right, top, floorY };
}
