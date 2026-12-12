import { placePolygon, rng, type Pose, type Vec } from '@/lib/stone-balance/geometry';
import type { Material, StoneSpec } from '@/lib/stone-balance/recipe';
import { naturalAsset } from '@/lib/stone-balance/natural';
import { naturalImage } from './naturalImages';
import type { Frame, Placement } from './immersive';
import type { LightProfile } from '@/lib/stone-balance/environments';
import { litCss, litImage } from './lighting';
import type { RingCue } from '@/lib/stone-balance/sound/resonance-rings';

export interface Camera {
  scale: number;
  cx: number;
  floorY: number;
}

/** World extent to show: ±halfWidth around x = 0, and this much height above the floor (metres). */
export interface View {
  halfWidth: number;
  height: number;
}

/**
 * The smallest view (at least 0.6 m × 0.5 m, as before) that holds every stone with some air,
 * grown in 5 cm steps so it does not twitch with every small move.
 */
export function fitView(stones: StoneSpec[], poses?: readonly Pose[]): View {
  let halfWidth = 0.3;
  let height = 0.5;
  stones.forEach((s, k) => {
    const at = poses?.[k] ?? s;
    // Result poses (RB4-S3 D3): only stones still inside the work area are framed; one that left it
    // waits to be recovered and is not chased off-screen. The view stays within the area's reach.
    if (poses && (Math.abs(at.x) > AREA_X || at.y > AREA_Y)) return;
    for (const [x, y] of placePolygon(s.vertices, at)) {
      halfWidth = Math.max(halfWidth, Math.min(MAX_HALF_WIDTH, Math.abs(x) + 0.03));
      height = Math.max(height, Math.min(MAX_HEIGHT, y + 0.06));
    }
  });
  const step = (v: number) => Math.ceil(v / 0.05 - 1e-9) * 0.05;
  return { halfWidth: step(halfWidth), height: step(height) };
}

/** The editor's work area (editor.ts poseFits): a stone whose centre is beyond it waits to be recovered. */
const AREA_X = 0.6;
const AREA_Y = 1.2;
/** Largest view: the work area and a stone's reach past its edge. */
const MAX_HALF_WIDTH = 0.8;
const MAX_HEIGHT = 1.45;

/** A view holding both (the camera only grows during a replay, so it never jumps inward mid-fall). */
export const unionView = (a: View, b: View): View => ({ halfWidth: Math.max(a.halfWidth, b.halfWidth), height: Math.max(a.height, b.height) });

export function stoneCamera(width: number, height: number, view: View = { halfWidth: 0.3, height: 0.5 }, frame?: Frame | null): Camera {
  // Immersive workspace (RB4-S3.1): the canvas fills the screen and the stones are fitted into the frame the
  // floating panels leave free; the floor is drawn at the frame's floor line.
  if (frame) {
    const scale = Math.min((frame.right - frame.left) / (2 * view.halfWidth), ((frame.floorY - frame.top) * 0.97) / view.height);
    return { scale, cx: (frame.left + frame.right) / 2, floorY: frame.floorY };
  }
  const scale = Math.min(width / (2 * view.halfWidth), (height * 0.86) / view.height);
  return { scale, cx: width / 2, floorY: height - height * 0.12 };
}

export const toScreen = (cam: Camera, [x, y]: Vec): Vec => [cam.cx + x * cam.scale, cam.floorY - y * cam.scale];
export const toWorld = (cam: Camera, sx: number, sy: number): Vec => [(sx - cam.cx) / cam.scale, (cam.floorY - sy) / cam.scale];

const MATERIAL: Record<Material, { light: string; mid: string; dark: string; fleck: string }> = {
  basalt: { light: '#6b7079', mid: '#3c4048', dark: '#1d2026', fleck: 'rgba(200,210,225,0.13)' },
  granite: { light: '#b9b3a8', mid: '#86807a', dark: '#4b4642', fleck: 'rgba(30,28,26,0.28)' },
  sandstone: { light: '#d9b98e', mid: '#a9835a', dark: '#5f4630', fleck: 'rgba(255,240,215,0.18)' },
  wood: { light: '#a77a4c', mid: '#6f4a2a', dark: '#3a2414', fleck: 'rgba(30,16,6,0.45)' },
};

export interface DrawState {
  stones: StoneSpec[];
  /** Poses to draw instead of the recipe poses (while showing a check run). */
  poses?: Pose[];
  selected: number | null;
  ghost?: Pose | null;
  /** 0..1 opacity of the selection outline and centre-of-mass guide. */
  guide: number;
  /** False in free mode: the selection outline only, no centre of mass or contacts. */
  helpers?: boolean;
  /** Where the selected object touches others (guide mode): supporting touches and the span they cover. */
  contacts?: {
    points: { x: number; y: number; support: boolean }[]; span: [number, number] | null; spanY: number;
    /** G2 (J0.1): while carried, the pose it would land in; points, span and the plumb line then describe that pose. */
    landing?: Pose | null;
    /** The centre of mass is not over the supporting span: the plumb line turns amber and gets this label. */
    comOutside?: boolean;
    outsideLabel?: string;
  } | null;
  ko: boolean;
  view?: View;
  /** Immersive workspace: the part of the canvas the stones are fitted into (see stoneCamera). */
  frame?: Frame | null;
  /** Immersive workspace: a background picture placed so its resting surface is on the floor line. */
  backdrop?: { image: CanvasImageSource; place: Placement } | null;
  /**
   * Environment lighting (RB4-S6-A): colours the objects only. null/undefined = the objects' own colours (Classic).
   */
  light?: LightProfile | null;
  /**
   * Floor contact shadows, kept apart from the lighting (Owner S6-A/B QA-4): a number = one shadow of this strength
   * under each object that touches the floor (every workspace setting, Classic and the plain page included);
   * null/undefined = one shadow under the whole stack (no caller since the S6-A/B final approval).
   */
  floorShadow?: number | null;
  /**
   * "Sound of balance" rings (RB5 S3): one thin ring per sounding voice hugging its object, behind the objects and
   * above the floor line only. `still` (reduced motion) keeps each ring at one radius and only lets it fade. Drawing only: no pose,
   * camera or floor line changes. null/undefined/empty = nothing drawn.
   */
  rings?: { cues: readonly RingCue[]; still: boolean } | null;
}

/**
 * A drawn ring, in canvas px (development hook and checks): a capsule = every point at distance r from the segment
 * (x1, y1)–(x2, y2). For a round object the segment is a point and the ring a circle; for a plank it is a pill.
 */
export interface DrawnRing { objectId: string; x1: number; y1: number; x2: number; y2: number; r: number; alpha: number }

/** Gap between an object's outline and its ring, px. */
export const RING_GAP = 4;
/** How far a moving ring travels past the gap: min(RING_TRAVEL_MAX, RING_TRAVEL_BASE + share × reach), px. */
export const RING_TRAVEL_BASE = 16;
export const RING_TRAVEL_SHARE = 0.35;
export const RING_TRAVEL_MAX = 44;
/** A still ring (reduced motion) sits this far out, px. */
export const RING_STILL_AT = 10;

/** Distance from point (px, py) to the segment (ax, ay)–(bx, by). */
function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * The capsule that just holds an object, in world metres: its long local axis (half-length = long half-extent −
 * short half-extent) through the centre of mass, and the farthest outline point's distance from that axis.
 */
function hugOf(vertices: readonly Vec[], pose: Pose): { a: Vec; b: Vec; reach: number } {
  let hx = 0, hy = 0;
  for (const [x, y] of vertices) { hx = Math.max(hx, Math.abs(x)); hy = Math.max(hy, Math.abs(y)); }
  const half = Math.abs(hx - hy);
  const local: [Vec, Vec] = hx >= hy ? [[-half, 0], [half, 0]] : [[0, -half], [0, half]];
  const [a, b] = placePolygon(local, pose);
  let reach = 0;
  for (const [x, y] of placePolygon(vertices as Vec[], pose)) reach = Math.max(reach, toSegment(x, y, a[0], a[1], b[0], b[1]));
  return { a, b, reach };
}

function drawRings(ctx: CanvasRenderingContext2D, cam: Camera, width: number, stones: StoneSpec[], poses: readonly Pose[], rings: { cues: readonly RingCue[]; still: boolean }): DrawnRing[] {
  const drawn: DrawnRing[] = [];
  ctx.save();
  // Never below the floor line: the ring belongs to the space the object stands in.
  ctx.beginPath();
  ctx.rect(0, 0, width, cam.floorY);
  ctx.clip();
  ctx.lineWidth = rings.still ? 1.5 : 1.25;
  for (const cue of rings.cues) {
    const i = stones.findIndex((s) => s.id === cue.objectId);
    if (i < 0) continue; // the stone is gone (deleted since the phrase began)
    const hug = hugOf(stones[i].vertices, poses[i]);
    const [x1, y1] = toScreen(cam, hug.a);
    const [x2, y2] = toScreen(cam, hug.b);
    const reach = hug.reach * cam.scale;
    const r = rings.still
      ? reach + RING_STILL_AT
      : reach + RING_GAP + cue.spread * Math.min(RING_TRAVEL_MAX, RING_TRAVEL_BASE + RING_TRAVEL_SHARE * reach);
    const alpha = Math.max(0, Math.min(1, cue.level)) * (rings.still ? 0.5 : 0.6 * (1 - 0.5 * cue.spread));
    if (alpha < 0.01) continue;
    ctx.strokeStyle = `rgba(230,242,255,${alpha.toFixed(3)})`;
    ctx.beginPath();
    const th = Math.atan2(y2 - y1, x2 - x1);
    ctx.arc(x2, y2, r, th - Math.PI / 2, th + Math.PI / 2);
    ctx.arc(x1, y1, r, th + Math.PI / 2, th + (3 * Math.PI) / 2);
    ctx.closePath();
    ctx.stroke();
    drawn.push({ objectId: cue.objectId, x1, y1, x2, y2, r, alpha });
  }
  ctx.restore();
  return drawn;
}

/** An object whose lowest point is within this of the floor touches it (m). Higher up it gets no floor shadow. */
export const FLOOR_TOUCH = 0.003;

function softEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha: number) {
  if (rx <= 0 || ry <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`);
  g.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Floor contact shadows (RB4-S6-A): one per object that touches the floor, under that object only — so nothing is
 * drawn on the bare floor between two legs of an arch, and nothing under an object held above the floor.
 * A tight dark core where it touches, and a wider soft one under the part of the body that is close to the ground.
 */
export function floorShadows(ctx: CanvasRenderingContext2D, cam: Camera, polys: Vec[][], strength: number) {
  const core = clamp(0.004 * cam.scale, 2, 5);
  const soft = clamp(0.01 * cam.scale, 4, 12);
  for (const poly of polys) {
    let minY = Infinity;
    for (const v of poly) minY = Math.min(minY, v[1]);
    if (minY > FLOOR_TOUCH) continue;
    const near = poly.filter((v) => v[1] <= minY + 0.004).map((v) => v[0]);
    const body = poly.filter((v) => v[1] <= minY + 0.025).map((v) => v[0]);
    const [cl] = toScreen(cam, [Math.min(...near), 0]);
    const [cr] = toScreen(cam, [Math.max(...near), 0]);
    const [bl] = toScreen(cam, [Math.min(...body), 0]);
    const [br] = toScreen(cam, [Math.max(...body), 0]);
    softEllipse(ctx, (bl + br) / 2, cam.floorY + 1, (br - bl) / 2 + soft, soft, strength * 0.6);
    softEllipse(ctx, (cl + cr) / 2, cam.floorY, (cr - cl) / 2 + core * 1.5, core, strength);
  }
}

function pathOf(ctx: CanvasRenderingContext2D, cam: Camera, poly: Vec[]) {
  ctx.beginPath();
  poly.forEach((p, i) => {
    const [x, y] = toScreen(cam, p);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

export function drawStones(ctx: CanvasRenderingContext2D, width: number, height: number, state: DrawState) {
  const cam = stoneCamera(width, height, state.view, state.frame);
  if (state.backdrop) {
    // Layer 0 (RB4-S3.1): the environment picture, its resting surface on the floor line (placeBackdrop).
    const { image, place } = state.backdrop;
    ctx.fillStyle = '#121a15';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, place.x, place.y, place.width, place.height);
  } else {
    // Studio: dark backdrop, a soft pool of light, and the floor plane.
    const bg = ctx.createRadialGradient(width / 2, cam.floorY - height * 0.35, 10, width / 2, cam.floorY - height * 0.3, Math.max(width, height) * 0.8);
    bg.addColorStop(0, '#1a2430');
    bg.addColorStop(0.55, '#0b1118');
    bg.addColorStop(1, '#05080c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const floor = ctx.createLinearGradient(0, cam.floorY, 0, height);
    floor.addColorStop(0, '#141b22');
    floor.addColorStop(1, '#06090c');
    ctx.fillStyle = floor;
    ctx.fillRect(0, cam.floorY, width, height - cam.floorY);
    ctx.strokeStyle = 'rgba(160,190,215,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cam.floorY + 0.5);
    ctx.lineTo(width, cam.floorY + 0.5);
    ctx.stroke();
  }

  const poses = state.poses ?? state.stones;
  const light = state.light ?? null;
  const perObject = state.floorShadow != null;
  const polys = perObject ? state.stones.map((s, i) => placePolygon(s.vertices, poses[i])) : [];
  // Floor shadow: per object (RB4-S6-A; Classic since QA-4, the plain page since the final approval); else the old stack shadow.
  const xs = perObject ? [] : state.stones.flatMap((s, i) => placePolygon(s.vertices, poses[i]).filter((v) => v[1] < 0.02).map((v) => v[0]));
  if (perObject) floorShadows(ctx, cam, polys, state.floorShadow!);
  if (xs.length) {
    const [l] = toScreen(cam, [Math.min(...xs), 0]);
    const [r] = toScreen(cam, [Math.max(...xs), 0]);
    const sh = ctx.createRadialGradient((l + r) / 2, cam.floorY, 0, (l + r) / 2, cam.floorY, (r - l) * 0.9 + 20);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse((l + r) / 2, cam.floorY + 2, (r - l) * 0.75 + 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // RB5 S3: the rings sit behind the objects, so a wave from a lower stone passes behind the ones it holds up.
  const rings = state.rings?.cues.length ? drawRings(ctx, cam, width, state.stones, poses, state.rings) : [];
  state.stones.forEach((stone, i) => drawStone(ctx, cam, stone, poses[i], light, perObject ? polys[i].some((v) => v[1] <= FLOOR_TOUCH) : false));
  // Development only: what was just drawn, in canvas px, for the pixel-scope check (check-s6-a2-scope). Not in production.
  if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
    (window as unknown as { __rbDrawn?: unknown }).__rbDrawn = {
      floorY: cam.floorY,
      polys: state.stones.map((s, i) => placePolygon(s.vertices, poses[i]).map((v) => toScreen(cam, v))),
      rings,
    };
  }

  // Fixed stones: a visible mark on the ground under the part that touches it (nothing is held in secret).
  state.stones.forEach((stone, i) => {
    if (!stone.fixed) return;
    const foot = placePolygon(stone.vertices, poses[i]).filter((v) => v[1] < 0.003).map((v) => v[0]);
    if (foot.length === 0) return;
    const [l] = toScreen(cam, [Math.min(...foot), 0]);
    const [r] = toScreen(cam, [Math.max(...foot), 0]);
    ctx.save();
    ctx.strokeStyle = 'rgba(125,230,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l, cam.floorY + 3);
    ctx.lineTo(r, cam.floorY + 3);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (let x = l + 3; x < r; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, cam.floorY + 4);
      ctx.lineTo(x - 4, cam.floorY + 9);
      ctx.stroke();
    }
    ctx.restore();
  });

  if (state.ghost && state.selected !== null) {
    const stone = state.stones[state.selected];
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(125,230,255,0.85)';
    ctx.lineWidth = 1.5;
    pathOf(ctx, cam, placePolygon(stone.vertices, state.ghost));
    ctx.stroke();
    ctx.restore();
  }

  if (state.selected !== null && state.guide > 0.01 && !state.poses) {
    const stone = state.stones[state.selected];
    const pose = poses[state.selected];
    ctx.save();
    ctx.globalAlpha = state.guide;
    ctx.strokeStyle = 'rgba(125,230,255,0.9)';
    ctx.lineWidth = 2;
    pathOf(ctx, cam, placePolygon(stone.vertices, pose));
    ctx.stroke();
    if (state.helpers === false) { ctx.restore(); return; }
    const c = state.contacts;
    // G2 (J0.1): the landing outline (dashed) while carried; the guide below then describes that pose.
    const at = c?.landing ?? pose;
    if (c?.landing) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(125,230,255,0.7)';
      ctx.lineWidth = 1.5;
      pathOf(ctx, cam, placePolygon(stone.vertices, c.landing));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const outside = !!c?.comOutside;
    // Centre of mass and its plumb line to the floor.
    const [cx, cy] = toScreen(cam, [at.x, at.y]);
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = outside ? 'rgba(255,170,90,0.95)' : 'rgba(255,214,120,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cam.floorY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = outside ? '#ffaa5a' : '#ffd678';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.stroke();
    if (outside && c?.outsideLabel) {
      // Text as well as colour: the centre of mass is beyond what holds it up.
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(c.outsideLabel, cx + 9, cy);
      ctx.fillStyle = '#ffc48a';
      ctx.fillText(c.outsideLabel, cx + 9, cy);
    }
    // Contacts: supporting ones as upward triangles, side touches as hollow circles (shape, not only colour).
    if (c) {
      if (c.span) {
        const [l, y] = toScreen(cam, [c.span[0], c.spanY]);
        const [r] = toScreen(cam, [c.span[1], c.spanY]);
        ctx.strokeStyle = 'rgba(140,240,190,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(l, y + 6);
        ctx.lineTo(r, y + 6);
        ctx.stroke();
      }
      for (const p of c.points) {
        const [px, py] = toScreen(cam, [p.x, p.y]);
        ctx.beginPath();
        if (p.support) {
          ctx.moveTo(px, py - 4);
          ctx.lineTo(px + 4, py + 3);
          ctx.lineTo(px - 4, py + 3);
          ctx.closePath();
          ctx.fillStyle = 'rgba(140,240,190,0.95)';
          ctx.fill();
        } else {
          ctx.arc(px, py, 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,170,140,0.95)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
}

/**
 * A natural object: its photo on the same transform as its collider (the outline's centroid is
 * the pose origin), with a soft shadow where it meets what is below. False if the picture is not
 * ready, so the caller draws the procedural stone instead.
 */
function drawNatural(ctx: CanvasRenderingContext2D, cam: Camera, stone: StoneSpec, pose: Pose, light: LightProfile | null, onFloor: boolean): boolean {
  const asset = stone.asset && naturalAsset(stone.asset.id);
  if (!asset || !stone.asset) return false;
  const photo = naturalImage(asset.image.src);
  if (!photo) return false;
  const img = (light && litImage(light, asset.image.src, photo)) || photo;
  const { width, height, origin, metresPerPixel } = asset.image;
  const k = cam.scale * metresPerPixel * stone.asset.scale;
  const [sx, sy] = toScreen(cam, [pose.x, pose.y]);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-pose.angle);
  ctx.scale(stone.asset.mirror ? -k : k, k);
  // The photo's own soft shadow falls on what is below it. On the floor, where a per-object contact shadow already
  // does that (onFloor is only true then), this one is kept small and centred (no second, offset shadow on the ground).
  ctx.shadowColor = onFloor ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = onFloor ? 4 : 7;
  ctx.shadowOffsetY = onFloor ? 0 : 2;
  // A lit copy is a canvas only until its <img> is ready (in the page 0.1–0.7 s after a switch). Chromium shrinks a
  // canvas without smoothing, so for that short time it is drawn with 'high' (costly, but only for those few frames)
  // instead of showing a grainy stone that then sharpens.
  if (img !== photo && typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -origin[0], -origin[1], width, height);
  ctx.restore();
  return true;
}

function drawStone(ctx: CanvasRenderingContext2D, cam: Camera, stone: StoneSpec, pose: Pose, light: LightProfile | null = null, onFloor = false) {
  if (stone.asset && drawNatural(ctx, cam, stone, pose, light, onFloor)) return;
  const base = MATERIAL[stone.material];
  const m = light ? { light: litCss(light, base.light), mid: litCss(light, base.mid), dark: litCss(light, base.dark), fleck: litCss(light, base.fleck) } : base;
  const poly = placePolygon(stone.vertices, pose);
  const ys = poly.map((v) => v[1]);
  const top = toScreen(cam, [pose.x, Math.max(...ys)]);
  const bottom = toScreen(cam, [pose.x, Math.min(...ys)]);
  // World-fixed light from upper left: lighter top, darker underside.
  const grad = ctx.createLinearGradient(top[0] - 30, top[1], bottom[0] + 20, bottom[1]);
  grad.addColorStop(0, m.light);
  grad.addColorStop(0.45, m.mid);
  grad.addColorStop(1, m.dark);
  ctx.save();
  pathOf(ctx, cam, poly);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();
  // Speckle texture in the stone's own frame (seeded by id + shape), so it turns with the stone.
  const rand = rng(hash(stone.id + stone.kind + stone.vertices.length));
  const [sx, sy] = toScreen(cam, [pose.x, pose.y]);
  ctx.translate(sx, sy);
  ctx.rotate(-pose.angle);
  ctx.fillStyle = m.fleck;
  if (stone.material === 'wood') {
    // Wood grain: long wavy lines along the branch, a couple of small knots.
    const xs = stone.vertices.map(([vx]) => vx);
    const ys = stone.vertices.map(([, vy]) => vy);
    const [x0, x1] = [Math.min(...xs) * cam.scale, Math.max(...xs) * cam.scale];
    const [y0, y1] = [Math.min(...ys) * cam.scale, Math.max(...ys) * cam.scale];
    ctx.strokeStyle = m.fleck;
    ctx.lineWidth = 0.8;
    for (let k = 0; k < 6; k += 1) {
      const base = y0 + ((k + 0.5) / 6) * (y1 - y0);
      const amp = (0.5 + rand()) * 0.9;
      const freq = 0.03 + rand() * 0.04;
      const phase = rand() * Math.PI * 2;
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 3) {
        const y = base + Math.sin(x * freq + phase) * amp;
        if (x === x0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let k = 0; k < 2; k += 1) {
      ctx.beginPath();
      ctx.ellipse(x0 + (0.2 + rand() * 0.6) * (x1 - x0), (y0 + y1) / 2, 2.5 + rand() * 2, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawRim(ctx, cam, poly, light);
    return;
  }
  // Cover the whole stone (long stones reach past 0.2 m) at the same fleck density.
  const reach = Math.max(0.2, ...stone.vertices.map(([vx, vy]) => Math.max(Math.abs(vx), Math.abs(vy))));
  const r = reach * cam.scale;
  const flecks = Math.round(140 * (reach / 0.2) ** 2);
  for (let k = 0; k < flecks; k += 1) {
    const px = (rand() - 0.5) * 2 * r;
    const py = (rand() - 0.5) * 2 * r;
    ctx.beginPath();
    ctx.arc(px, py, 0.4 + rand() * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  drawRim(ctx, cam, poly, light);
}

/** Rim light on the upper edges, a faint dark outline on the rest. */
function drawRim(ctx: CanvasRenderingContext2D, cam: Camera, poly: Vec[], light: LightProfile | null = null) {
  ctx.save();
  ctx.lineWidth = 1.2;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const up = a[0] - b[0] > 0; // CCW: upper edges run right-to-left
    ctx.strokeStyle = up ? litCss(light, 'rgba(255,250,235,0.22)') : 'rgba(0,0,0,0.35)';
    const [ax, ay] = toScreen(cam, a);
    const [bx, by] = toScreen(cam, b);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Index of the topmost stone under a screen point, or null. */
export function hitStone(stones: StoneSpec[], cam: Camera, sx: number, sy: number): number | null {
  const [x, y] = toWorld(cam, sx, sy);
  for (let i = stones.length - 1; i >= 0; i -= 1) {
    const poly = placePolygon(stones[i].vertices, stones[i]);
    if (inside(poly, x, y)) return i;
  }
  return null;
}

function inside(poly: Vec[], x: number, y: number) {
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false;
  }
  return true;
}
