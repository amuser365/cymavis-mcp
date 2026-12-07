/**
 * Drone light show maker: shapes become a fixed fleet of lights that fly between formations.
 * Everything here is pure (no DOM), so it can be checked in Node. Shapes arrive as small masks
 * drawn by the page; photos never leave the browser and only the mask is kept.
 */

/** Formation box in world units; the page fits it into the sky. y grows downwards. */
export const BOX_W = 1.5;
export const BOX_H = 1;
export const MASK_W = 300;
export const MASK_H = 200;
/** Closest two lights may sit, in mask pixels. */
export const MIN_SPACING = 3.4;

export interface ShapeMask {
  /** 1 where a light may sit, MASK_W × MASK_H. */
  on: Uint8Array;
  /** Light colour per mask pixel, 3 bytes each. */
  rgb: Uint8Array;
  /** Interior lattice step as a multiple of the outline spacing: 1 = solid, larger = sparser fill. */
  fillGap: number;
}

export interface Formation {
  count: number;
  x: Float32Array;
  y: Float32Array;
  rgb: Uint8Array;
  /** Distance between neighbouring lights, in mask pixels. */
  spacing: number;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Outline pixels (an on pixel with an off 4-neighbour) and interior pixels, in raster order. */
function splitMask(on: Uint8Array) {
  const edge: number[] = [],
    inner: number[] = [];
  for (let y = 0; y < MASK_H; y++)
    for (let x = 0; x < MASK_W; x++) {
      const k = y * MASK_W + x;
      if (!on[k]) continue;
      const open =
        x === 0 || y === 0 || x === MASK_W - 1 || y === MASK_H - 1 || !on[k - 1] || !on[k + 1] || !on[k - MASK_W] || !on[k + MASK_W];
      (open ? edge : inner).push(k);
    }
  return { edge, inner };
}

/** Outline first, then a staggered interior lattice, keeping lights at least `s` pixels apart. */
function place(edge: number[], inner: number[], s: number, fillGap: number, limit: number) {
  const cell = Math.max(1, s),
    cols = Math.ceil(MASK_W / cell) + 1,
    grid = new Map<number, number[]>(),
    picked: number[] = [],
    s2 = s * s;
  const free = (px: number, py: number, d2: number) => {
    const gx = Math.floor(px / cell),
      gy = Math.floor(py / cell);
    for (let j = gy - 1; j <= gy + 1; j++)
      for (let i = gx - 1; i <= gx + 1; i++) {
        const list = grid.get(j * cols + i);
        if (!list) continue;
        for (const k of list) {
          const dx = (k % MASK_W) - px,
            dy = Math.floor(k / MASK_W) - py;
          if (dx * dx + dy * dy < d2) return false;
        }
      }
    return true;
  };
  const add = (k: number, px: number, py: number) => {
    const key = Math.floor(py / cell) * cols + Math.floor(px / cell);
    const list = grid.get(key);
    if (list) list.push(k);
    else grid.set(key, [k]);
    picked.push(k);
  };
  for (const k of edge) {
    const px = k % MASK_W,
      py = Math.floor(k / MASK_W);
    if (free(px, py, s2)) add(k, px, py);
    if (picked.length > limit) return picked;
  }
  const step = Math.max(1, Math.round(s * fillGap)),
    inner2 = (s * 0.85) ** 2;
  for (const k of inner) {
    const px = k % MASK_W,
      py = Math.floor(k / MASK_W),
      row = Math.floor(py / step);
    if (py % step !== 0 || (px + (row % 2 ? step >> 1 : 0)) % step !== 0) continue;
    if (free(px, py, inner2)) add(k, px, py);
    if (picked.length > limit) return picked;
  }
  return picked;
}

/** The densest even spread of at most `maxCount` lights over the mask. */
export function sampleFormation(mask: ShapeMask, maxCount: number): Formation {
  const { edge, inner } = splitMask(mask.on);
  // Lights never sit closer than MIN_SPACING, as in a real show: thin shapes such as lines or
  // drawings use fewer drones (the rest stay dark) instead of fusing into a solid stroke.
  const dense = place(edge, inner, MIN_SPACING, mask.fillGap, maxCount);
  let lo = MIN_SPACING,
    hi = 48,
    best = place(edge, inner, hi, mask.fillGap, maxCount),
    bestS = hi;
  if (best.length > maxCount) best = best.slice(0, maxCount);
  if (dense.length <= maxCount) {
    best = dense;
    bestS = MIN_SPACING;
  } else for (let i = 0; i < 16; i++) {
    const s = (lo + hi) / 2,
      got = place(edge, inner, s, mask.fillGap, maxCount);
    if (got.length > maxCount) lo = s;
    else {
      hi = s;
      best = got;
      bestS = s;
    }
  }
  const count = best.length,
    x = new Float32Array(count),
    y = new Float32Array(count),
    rgb = new Uint8Array(count * 3);
  best.forEach((k, i) => {
    x[i] = (((k % MASK_W) + 0.5) / MASK_W) * BOX_W;
    y[i] = ((Math.floor(k / MASK_W) + 0.5) / MASK_H) * BOX_H;
    rgb.set(mask.rgb.subarray(k * 3, k * 3 + 3), i * 3);
  });
  return { count, x, y, rgb, spacing: bestS };
}

/** Index along a Hilbert curve, so nearby points get nearby ranks. */
function hilbert(px: number, py: number, n = 1024) {
  let x = px,
    y = py,
    d = 0;
  for (let s = n >> 1; s > 0; s >>= 1) {
    const rx = (x & s) > 0 ? 1 : 0,
      ry = (y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = n - 1 - x;
        y = n - 1 - y;
      }
      const t = x;
      x = y;
      y = t;
    }
  }
  return d;
}

/**
 * Which drone takes which light: Hilbert-order matching, then pair swaps that lower the summed
 * squared distance (the optimum of that cost has no crossing straight paths).
 * Returns the target index per drone, or -1 for a drone that turns its light off and waits.
 */
export function assignDrones(dx: Float32Array, dy: Float32Array, form: Formation, rand: () => number): Int32Array {
  const n = dx.length,
    m = Math.min(n, form.count),
    slot = new Int32Array(n).fill(-1);
  if (m === 0) return slot;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  for (let i = 0; i < n; i++) grow(dx[i], dy[i]);
  for (let j = 0; j < m; j++) grow(form.x[j], form.y[j]);
  const span = Math.max(maxX - minX, maxY - minY, 1e-6),
    key = (x: number, y: number) => hilbert(Math.floor(((x - minX) / span) * 1023), Math.floor(((y - minY) / span) * 1023));
  const drones = Array.from({ length: n }, (_, i) => i).sort((a, b) => key(dx[a], dy[a]) - key(dx[b], dy[b]));
  const targets = Array.from({ length: m }, (_, j) => j).sort((a, b) => key(form.x[a], form.y[a]) - key(form.x[b], form.y[b]));
  targets.forEach((t, j) => {
    slot[drones[Math.min(n - 1, Math.round(((j + 0.5) * n) / m - 0.5))]] = t;
  });
  const cost = (i: number, t: number) => (t < 0 ? 0 : (dx[i] - form.x[t]) ** 2 + (dy[i] - form.y[t]) ** 2);
  const rank = new Int32Array(n);
  drones.forEach((d, r) => (rank[d] = r));
  for (let it = 0; it < n * 90; it++) {
    const a = Math.floor(rand() * n),
      b = rand() < 0.7 ? drones[Math.min(n - 1, Math.max(0, rank[a] + Math.round((rand() - 0.5) * 40)))] : Math.floor(rand() * n);
    if (a === b || (slot[a] < 0 && slot[b] < 0)) continue;
    if (cost(a, slot[b]) + cost(b, slot[a]) < cost(a, slot[a]) + cost(b, slot[b])) {
      const t = slot[a];
      slot[a] = slot[b];
      slot[b] = t;
    }
  }
  return slot;
}

export interface Fleet {
  n: number;
  /** Current position, colour (0-255) and light (0-1). */
  x: Float32Array;
  y: Float32Array;
  rgb: Float32Array;
  light: Float32Array;
  fx: Float32Array;
  fy: Float32Array;
  cx: Float32Array;
  cy: Float32Array;
  tx: Float32Array;
  ty: Float32Array;
  frgb: Float32Array;
  trgb: Float32Array;
  fl: Float32Array;
  tl: Float32Array;
  delay: Float32Array;
  phase: Float32Array;
  /** 1 once a lit drone has reached its light in the current move. */
  done: Uint8Array;
}

/** Drones parked in rows just above the horizon, lights dimmed, before the first formation. */
export function createFleet(n: number, seed = 7): Fleet {
  const rand = mulberry32(seed),
    f = () => new Float32Array(n),
    fleet: Fleet = {
      n,
      x: f(),
      y: f(),
      rgb: new Float32Array(n * 3),
      light: f(),
      fx: f(),
      fy: f(),
      cx: f(),
      cy: f(),
      tx: f(),
      ty: f(),
      frgb: new Float32Array(n * 3),
      trgb: new Float32Array(n * 3),
      fl: f(),
      tl: f(),
      delay: f(),
      phase: f(),
      done: new Uint8Array(n).fill(1),
    };
  const rows = 4,
    perRow = Math.ceil(n / rows);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow),
      col = i % perRow;
    fleet.x[i] = fleet.fx[i] = fleet.tx[i] = -0.2 + ((col + 0.5) / perRow) * (BOX_W + 0.4);
    fleet.y[i] = fleet.fy[i] = fleet.ty[i] = BOX_H + 0.1 + row * 0.018;
    fleet.light[i] = fleet.fl[i] = fleet.tl[i] = 0.16;
    for (let c = 0; c < 3; c++) fleet.rgb[i * 3 + c] = fleet.frgb[i * 3 + c] = fleet.trgb[i * 3 + c] = [190, 215, 255][c];
    fleet.phase[i] = rand() * Math.PI * 2;
  }
  return fleet;
}

/**
 * Start flying from where the drones are now to `form`. `scatter` (0-1) bows each path outwards
 * from the box centre, so the old shape blooms apart before the new one gathers.
 */
export function planMove(fleet: Fleet, form: Formation, scatter: number, rand: () => number) {
  const slot = assignDrones(fleet.x, fleet.y, form, rand),
    mx = BOX_W / 2,
    my = BOX_H / 2;
  for (let i = 0; i < fleet.n; i++) {
    const t = slot[i];
    fleet.fx[i] = fleet.x[i];
    fleet.fy[i] = fleet.y[i];
    fleet.fl[i] = fleet.light[i];
    for (let c = 0; c < 3; c++) fleet.frgb[i * 3 + c] = fleet.rgb[i * 3 + c];
    if (t < 0) {
      fleet.tx[i] = fleet.x[i];
      fleet.ty[i] = fleet.y[i];
      fleet.tl[i] = 0;
      for (let c = 0; c < 3; c++) fleet.trgb[i * 3 + c] = fleet.rgb[i * 3 + c];
    } else {
      fleet.tx[i] = form.x[t];
      fleet.ty[i] = form.y[t];
      fleet.tl[i] = 1;
      for (let c = 0; c < 3; c++) fleet.trgb[i * 3 + c] = form.rgb[t * 3 + c];
    }
    const ax = (fleet.fx[i] + fleet.tx[i]) / 2,
      ay = (fleet.fy[i] + fleet.ty[i]) / 2,
      ox = ax - mx,
      oy = ay - my,
      len = Math.hypot(ox, oy) || 1,
      bloom = scatter * (0.22 + 0.25 * rand());
    fleet.cx[i] = ax + (ox / len) * bloom + (rand() - 0.5) * scatter * 0.12;
    fleet.cy[i] = ay + (oy / len) * bloom * 0.8 + (rand() - 0.5) * scatter * 0.12;
    fleet.delay[i] = rand() * 0.18;
    fleet.done[i] = t < 0 ? 1 : 0;
  }
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

/**
 * Positions at move progress `u` (0-1); `clock` (seconds) drives the gentle hover once a drone
 * has arrived. Returns the share of lit targets that have arrived. Drones arriving in this step
 * push their height (0 top to 1 bottom of the box) to `arrivals`.
 */
export function stepFleet(fleet: Fleet, u: number, clock: number, arrivals?: number[]) {
  let lit = 0,
    arrived = 0;
  for (let i = 0; i < fleet.n; i++) {
    const p = Math.max(0, Math.min(1, (u - fleet.delay[i]) / (1 - 0.18))),
      e = ease(p),
      a = (1 - e) * (1 - e),
      b = 2 * (1 - e) * e,
      c = e * e,
      hover = 0.0022 * e;
    fleet.x[i] = a * fleet.fx[i] + b * fleet.cx[i] + c * fleet.tx[i] + hover * Math.sin(clock * 0.9 + fleet.phase[i]);
    fleet.y[i] = a * fleet.fy[i] + b * fleet.cy[i] + c * fleet.ty[i] + hover * Math.cos(clock * 0.7 + fleet.phase[i] * 1.3);
    // Lights going dark fade early; lights joining brighten as they settle.
    const lp = fleet.tl[i] < fleet.fl[i] ? Math.min(1, p * 3) : e;
    fleet.light[i] = fleet.fl[i] + (fleet.tl[i] - fleet.fl[i]) * lp;
    for (let k = 0; k < 3; k++) fleet.rgb[i * 3 + k] = fleet.frgb[i * 3 + k] + (fleet.trgb[i * 3 + k] - fleet.frgb[i * 3 + k]) * e;
    if (fleet.tl[i] > 0) {
      lit++;
      if (p >= 1) {
        arrived++;
        if (!fleet.done[i]) {
          fleet.done[i] = 1;
          arrivals?.push(fleet.ty[i] / BOX_H);
        }
      }
    }
  }
  return lit ? arrived / lit : 1;
}

/** Built-in scenes that suit the site: a Chladni figure, Saturn, a DNA helix and a heart. */
export const DRONE_PRESETS = ['chladni', 'saturn', 'dna', 'heart'] as const;
export type DronePreset = (typeof DRONE_PRESETS)[number];

/** Nodal lines of a square plate, cos(nπx)cos(mπy) − cos(mπx)cos(nπy) = 0, with even line width. */
export function chladniMask(n = 3, m = 5): ShapeMask {
  const on = new Uint8Array(MASK_W * MASK_H),
    rgb = new Uint8Array(MASK_W * MASK_H * 3),
    side = MASK_H * 0.84,
    x0 = (MASK_W - side) / 2,
    y0 = (MASK_H - side) / 2,
    f = (u: number, v: number) =>
      Math.cos(n * Math.PI * u) * Math.cos(m * Math.PI * v) - Math.cos(m * Math.PI * u) * Math.cos(n * Math.PI * v);
  for (let y = 0; y < MASK_H; y++)
    for (let x = 0; x < MASK_W; x++) {
      const u = (x - x0) / side,
        v = (y - y0) / side;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const h = 1e-3,
        val = f(u, v),
        gx = (f(u + h, v) - f(u - h, v)) / (2 * h),
        gy = (f(u, v + h) - f(u, v - h)) / (2 * h),
        dist = (Math.abs(val) / Math.max(1e-6, Math.hypot(gx, gy))) * side;
      const edge = Math.min(u, 1 - u, v, 1 - v) * side;
      if (dist < 1.6 || edge < 1.2) {
        const k = y * MASK_W + x,
          r = Math.hypot(u - 0.5, v - 0.5) / 0.71;
        on[k] = 1;
        rgb.set([Math.round(110 + 120 * r), Math.round(235 - 80 * r), 255], k * 3);
      }
    }
  return { on, rgb, fillGap: 1 };
}

/** What the page draws: a fleet, or a fleet with a formed-scene effect applied. */
export interface Lights {
  n: number;
  x: Float32Array;
  y: Float32Array;
  rgb: Float32Array;
  light: Float32Array;
}

export const createLights = (n: number): Lights => ({
  n,
  x: new Float32Array(n),
  y: new Float32Array(n),
  rgb: new Float32Array(n * 3),
  light: new Float32Array(n),
});

/** Effects played while a formed scene holds; 'auto' takes turns by scene position. */
export const DRONE_EFFECTS = ['auto', 'turn3d', 'blink', 'gradient', 'ripple', 'none'] as const;
export type DroneEffect = (typeof DRONE_EFFECTS)[number];
export type PlayedEffect = Exclude<DroneEffect, 'auto'>;
const AUTO_ORDER: PlayedEffect[] = ['turn3d', 'blink', 'gradient', 'ripple'];
export const resolveEffect = (effect: DroneEffect, index: number): PlayedEffect =>
  effect === 'auto' ? AUTO_ORDER[index % AUTO_ORDER.length] : effect;

const GRADIENT = [
  [110, 230, 255],
  [165, 140, 255],
  [255, 115, 200],
  [255, 210, 120],
];
const fract = (v: number) => v - Math.floor(v);

/**
 * Copies the fleet into `out` with an effect on top. `held` is seconds since the scene formed;
 * `env` (0-1) fades the effect in after forming and out before the next flight, so every flight
 * starts from the plain shape. Light may exceed 1 for a flash.
 */
export function applyEffect(fleet: Fleet, effect: PlayedEffect, held: number, env: number, out: Lights) {
  out.x.set(fleet.x);
  out.y.set(fleet.y);
  out.rgb.set(fleet.rgb);
  out.light.set(fleet.light);
  if (effect === 'none' || env <= 0) return out;
  const cx = BOX_W / 2,
    cy = BOX_H / 2;
  if (effect === 'turn3d') {
    // Swing about the vertical axis with a slight nod; nearer lights grow brighter.
    const a = env * 0.8 * Math.sin(held * 1.1),
      b = env * 0.2 * Math.sin(held * 0.55 + 1),
      ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(b),
      sb = Math.sin(b);
    for (let i = 0; i < fleet.n; i++) {
      const dx = fleet.x[i] - cx,
        dy = fleet.y[i] - cy,
        z = dx * sa,
        y2 = dy * cb - z * sb,
        z2 = dy * sb + z * cb,
        // Shrink a little while turning so the near side stays inside the sky.
        p = (1 - 0.14 * env * Math.abs(sa)) / (1 + z2 * 1.0);
      out.x[i] = cx + dx * ca * p;
      out.y[i] = cy + y2 * p;
      out.light[i] *= Math.min(1.4, 0.45 + 0.6 * p);
    }
  } else if (effect === 'blink') {
    // One part of the shape flashes as a roaming spot passes, plus a few lone sparkles.
    const sx = cx + 0.42 * Math.cos(held * 0.7),
      sy = cy + 0.22 * Math.sin(held * 1.1);
    for (let i = 0; i < fleet.n; i++) {
      const d = Math.hypot(fleet.x[i] - sx, fleet.y[i] - sy),
        inside = Math.min(1, Math.max(0, 1.4 - d / 0.22)),
        strobe = Math.max(0, Math.sin(held * Math.PI * 3 + fleet.phase[i] * 0.15)) ** 4 * inside,
        sparkle = fract(fleet.phase[i] * 157.3) < 0.04 ? Math.max(0, Math.sin(held * 3 + fleet.phase[i] * 50)) ** 24 : 0,
        flash = env * Math.max(strobe, sparkle);
      out.light[i] *= (1 - 0.35 * env * (1 - inside)) * (1 + 2 * flash);
      for (let k = 0; k < 3; k++) out.rgb[i * 3 + k] += (255 - out.rgb[i * 3 + k]) * flash * 0.8;
    }
  } else if (effect === 'gradient') {
    // A colour gradient slides across the shape with a soft bright band.
    for (let i = 0; i < fleet.n; i++) {
      const s = fract((fleet.x[i] / BOX_W) * 0.8 + (fleet.y[i] / BOX_H) * 0.4 - held * 0.3),
        f = s * GRADIENT.length,
        c0 = GRADIENT[Math.floor(f) % GRADIENT.length],
        c1 = GRADIENT[(Math.floor(f) + 1) % GRADIENT.length],
        m = fract(f);
      for (let k = 0; k < 3; k++) {
        const g = c0[k] + (c1[k] - c0[k]) * m;
        out.rgb[i * 3 + k] += (g - out.rgb[i * 3 + k]) * env;
      }
      out.light[i] *= 1 + env * 0.3 * Math.cos(Math.PI * 2 * s);
    }
  } else {
    // Rings run out from the centre, like a plate struck in the middle.
    for (let i = 0; i < fleet.n; i++) {
      const dx = fleet.x[i] - cx,
        dy = fleet.y[i] - cy,
        r = Math.hypot(dx, dy) || 1e-6,
        wave = Math.cos(r * 22 - held * 5),
        push = 0.012 * env * wave;
      out.x[i] += (dx / r) * push;
      out.y[i] += (dy / r) * push;
      out.light[i] *= Math.max(0.12, 1 + 0.85 * env * wave);
      if (wave > 0) for (let k = 0; k < 3; k++) out.rgb[i * 3 + k] += (255 - out.rgb[i * 3 + k]) * wave * env * 0.5;
    }
  }
  return out;
}

/** A scene that can travel in a share link; photos never do. Drawing strokes are mask pixels. */
export type SharedScene =
  | { k: 't'; v: string; c: string; e: DroneEffect }
  | { k: 'p'; v: DronePreset; e: DroneEffect }
  | { k: 'd'; s: number[][]; c: string; e: DroneEffect };
export interface SharedShow {
  scenes: SharedScene[];
  move: number;
  hold: number;
  scatter: number;
}
export const MAX_STROKE_POINTS = 900;
const HEX = /^#[0-9a-f]{6}$/i;
const inRange = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Base64url of UTF-8 JSON, for the #show= part of the address (never sent to the server). */
export function encodeShow(show: SharedShow): string {
  const bytes = new TextEncoder().encode(JSON.stringify(show));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Parses and checks a shared show; anything malformed gives null rather than a broken page. */
export function decodeShow(code: string): SharedShow | null {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
    if (!raw || !Array.isArray(raw.scenes) || raw.scenes.length < 1 || raw.scenes.length > 6) return null;
    if (!inRange(raw.move, 2, 8) || !inRange(raw.hold, 1, 8) || !inRange(raw.scatter, 0, 1)) return null;
    let points = 0;
    for (const s of raw.scenes) {
      if (!DRONE_EFFECTS.includes(s?.e)) return null;
      if (s.k === 't') {
        if (typeof s.v !== 'string' || !s.v.trim() || s.v.length > 24 || !HEX.test(s.c)) return null;
      } else if (s.k === 'p') {
        if (!DRONE_PRESETS.includes(s.v)) return null;
      } else if (s.k === 'd') {
        if (!HEX.test(s.c) || !Array.isArray(s.s) || !s.s.length) return null;
        for (const stroke of s.s) {
          if (!Array.isArray(stroke) || stroke.length < 2 || stroke.length % 2) return null;
          for (let i = 0; i < stroke.length; i += 2)
            if (!inRange(stroke[i], 0, MASK_W) || !inRange(stroke[i + 1], 0, MASK_H)) return null;
          points += stroke.length / 2;
        }
      } else return null;
    }
    if (points > MAX_STROKE_POINTS * 6) return null;
    return { scenes: raw.scenes, move: raw.move, hold: raw.hold, scatter: raw.scatter };
  } catch {
    return null;
  }
}
