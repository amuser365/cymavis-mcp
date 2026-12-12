// Rock Balancing Studio — natural objects (RB2): photo-like stones and driftwood whose collider
// is traced from the image. Pure module (no DOM, no React): the web page, the checks and later
// MCP or a standalone app share it. The traced outlines live in natural-assets.generated.ts
// (scripts/build-rock-assets.mjs); this file turns them into recipe stones.
//
// The visual category (river stone, flat stone, …) is separate from the physical material:
// each asset maps to one of the existing materials (basalt, granite, sandstone, wood).

import { convexHull, polygonArea, quantise, type Vec } from './geometry';
import { NATURAL_ASSET_DATA } from './natural-assets.generated';
import { NATURAL_COMPOUND_DATA } from './natural-compound.generated';
import type { Material } from './recipe';

export type NaturalCategory = 'river' | 'flat' | 'rough' | 'branch';
export const NATURAL_CATEGORIES: NaturalCategory[] = ['river', 'flat', 'rough', 'branch'];

export interface NaturalAssetData {
  id: string;
  version: number;
  category: NaturalCategory;
  material: Material;
  name: { ko: string; en: string };
  /** Object area / convex hull area (1 = convex). Absent for compound objects. */
  convexity?: number;
  /** Largest size (10% steps, ≤ SCALE_MAX) at which a hollow hides at most 5 mm under the collider. */
  maxScale: number;
  /** How far a 2.5 cm stone could sink below the collider into a real hollow at size 1 (mm). */
  gapMm?: number;
  /**
   * RB2-F3 compound object: convex collider parts (same frame as the outline, counter-clockwise).
   * The outline is then concave and the mass comes from it, not from the parts.
   */
  parts?: [number, number][][];
  /** Collider outline at scale 1: metres, area centroid at the origin, y up, counter-clockwise (convex unless `parts`). */
  outline: [number, number][];
  image: {
    src: string;
    thumb: string;
    /** Size of the traced crop in source pixels (the render file may be smaller; draw at this size). */
    width: number;
    height: number;
    /** The outline's centroid in crop pixels (x right, y down). */
    origin: [number, number];
    metresPerPixel: number;
  };
  /** Crop size in metres at scale 1. */
  sizeM: [number, number];
  source: string;
}

/** How a recipe stone refers to its natural object. The outline is derived from these three. */
export interface AssetRef {
  id: string;
  version: number;
  /** Size factor, same range as tray stones. */
  scale: number;
  /** Mirrored left to right (a stone turned around). */
  mirror: boolean;
}

/** Size range a person (or agent) may scale a stone by (tray stones and natural objects alike). */
export const SCALE_MIN = 0.7;
export const SCALE_MAX = 1.4;

export const NATURAL_ASSETS: readonly NaturalAssetData[] = NATURAL_ASSET_DATA;

/**
 * Compound objects (RB2-F3) are known to recipes and physics but not offered in the tray until the
 * editor handles concave shapes (F3-3).
 */
export const NATURAL_COMPOUND_ASSETS: readonly NaturalAssetData[] = NATURAL_COMPOUND_DATA;

const byId = new Map([...NATURAL_ASSETS, ...NATURAL_COMPOUND_ASSETS].map((a) => [a.id, a]));
export const naturalAsset = (id: string): NaturalAssetData | undefined => byId.get(id);

/** Size limit of one natural object (its maxScale), or the general SCALE_MAX for anything else. */
export const maxScaleOf = (id?: string) => (id && byId.get(id)?.maxScale) || SCALE_MAX;

export const clampScale = (scale: number, max = SCALE_MAX) => Math.min(max, Math.max(SCALE_MIN, Math.round(scale * 100) / 100));

/**
 * The collider outline of a natural object at a size and facing: the traced outline scaled,
 * mirrored if asked, on the 0.1 mm grid, convex and counter-clockwise. The same ref always
 * gives the same points, so a recipe can be checked against its asset.
 */
export function naturalOutline(ref: AssetRef): Vec[] | null {
  const asset = byId.get(ref.id);
  if (!asset || asset.version !== ref.version) return null;
  const k = ref.scale;
  const sx = ref.mirror ? -k : k;
  if (asset.parts) return placeOutline(asset.outline, sx, k, ref.mirror);
  const pts = asset.outline.map(([x, y]) => [quantise(x * sx), quantise(y * k)] as Vec);
  const hull = convexHull(pts);
  // Drop points closer than 2 mm to the previous one (as procedural stones do: tiny edges only add contact noise).
  const out: Vec[] = [];
  for (const p of hull) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.002) out.push(p);
  }
  if (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.002) out.pop();
  return polygonArea(out) > 0 ? out : null;
}

/** Same outline, point for point (0.1 mm grid). */
export function sameOutline(a: Vec[], b: Vec[]): boolean {
  return a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) < 1e-9 && Math.abs(p[1] - b[i][1]) < 1e-9);
}

/** Scale and mirror a counter-clockwise outline as it is (no hull), on the 0.1 mm grid; mirroring reverses the order to stay counter-clockwise. */
function placeOutline(points: [number, number][], sx: number, k: number, mirror: boolean): Vec[] {
  const out = points.map(([x, y]) => [quantise(x * sx), quantise(y * k)] as Vec);
  return mirror ? out.reverse() : out;
}

/** Convex collider parts of a compound natural object at a size and facing, or null for a single-convex object. */
export function naturalParts(ref: AssetRef): Vec[][] | null {
  const asset = byId.get(ref.id);
  if (!asset?.parts || asset.version !== ref.version) return null;
  const sx = ref.mirror ? -ref.scale : ref.scale;
  return asset.parts.map((p) => placeOutline(p, sx, ref.scale, ref.mirror));
}
