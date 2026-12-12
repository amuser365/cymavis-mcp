// Object lighting for the environments (RB4-S6-A). Display only.
//
// Each object is coloured once per light profile and the result is kept (an offscreen canvas per photo, turned into an
// <img> once decoded; a colour table for the drawn stones), so a frame costs no more than before. Colouring per object instead of compositing one stone
// layer keeps soft edges and the photos' own shadows exact: a multiply/saturation fill over a whole layer would mix the
// fill colour into every half-transparent edge pixel (a pale halo around each stone).
// Tray thumbnails (DOM images), outlines, guides and UI never pass through here.

import type { LightProfile } from '@/lib/stone-balance/environments';

/** One channel set through a profile (0–255 in, 0–255 out). Pure; exported for the checks. */
export function lightRgb(p: LightProfile, r: number, g: number, b: number): [number, number, number] {
  const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const out = [r, g, b].map((c, k) => {
    let v = grey + p.saturation * (c - grey);
    v = (v * p.brightness * p.tint[k]) / 255;
    v = p.lift + v * (1 - p.lift / 255);
    return Math.max(0, Math.min(255, Math.round(v)));
  });
  return out as [number, number, number];
}

const keyOf = (p: LightProfile) => `${p.brightness}|${p.saturation}|${p.tint.join(',')}|${p.lift}`;

const cssCache = new Map<string, string>();
/** A CSS colour ('#rrggbb' or 'rgba(r,g,b,a)') under a profile; other forms are returned as they are. */
export function litCss(p: LightProfile | null | undefined, css: string): string {
  if (!p) return css;
  const key = keyOf(p) + '#' + css;
  const hit = cssCache.get(key);
  if (hit) return hit;
  let out = css;
  const hex = /^#([0-9a-f]{6})$/i.exec(css);
  const rgba = /^rgba?\(([^)]+)\)$/i.exec(css);
  if (hex) {
    const n = parseInt(hex[1], 16);
    const [r, g, b] = lightRgb(p, (n >> 16) & 255, (n >> 8) & 255, n & 255);
    out = `rgb(${r},${g},${b})`;
  } else if (rgba) {
    const [r0, g0, b0, a = '1'] = rgba[1].split(',').map((s) => s.trim());
    const [r, g, b] = lightRgb(p, Number(r0), Number(g0), Number(b0));
    out = `rgba(${r},${g},${b},${a})`;
  }
  if (cssCache.size > 2000) cssCache.clear();
  cssCache.set(key, out);
  return out;
}

/**
 * A lit copy: the coloured canvas at once, then the same pixels as an <img> (PNG blob) once decoded. Chromium shrinks
 * an <img> with its smooth cached filtering but a canvas with plain bilinear filtering — drawn as a canvas the copy
 * looks about twice as grainy as the photo, and imageSmoothingQuality 'high' fixes that only at ~4.5× the draw cost
 * (probe-s6-a-resample, probe-s6-a-draw-source). As an <img> it draws exactly like the photo, at the photo's cost.
 */
interface Sprite { canvas: HTMLCanvasElement | null; img: HTMLImageElement | null; url: string | null; dropped: boolean }

/** Object URLs made here and not yet revoked (checks: must stay ≤ the lit photos held). */
let liveUrls = 0;
/** decode() refusals seen (checks). */
let decodeFailures = 0;
/** ms from colouring to the <img> being ready, last 64 (checks). */
const readyMs: number[] = [];
const revoke = (url: string) => { URL.revokeObjectURL(url); liveUrls--; };
/** A canvas no longer drawn gives its pixel memory back at once (not only when collected). */
const release = (s: Sprite) => { if (s.canvas) { s.canvas.width = 0; s.canvas.height = 0; s.canvas = null; } };

/** Lit copies of the photos: profile key → (src → sprite). Only the two most recent profiles are kept. */
const sprites = new Map<string, Map<string, Sprite | null>>();

function drop(set: Map<string, Sprite | null>) {
  for (const s of set.values()) {
    if (!s) continue;
    s.dropped = true;
    release(s);
    if (s.url) revoke(s.url);
    s.url = null;
    s.img = null;
  }
}

function toImage(s: Sprite) {
  const t0 = performance.now();
  if (typeof URL === 'undefined' || !s.canvas?.toBlob) return;
  s.canvas.toBlob((blob) => {
    if (!blob || s.dropped) return;
    const url = URL.createObjectURL(blob);
    liveUrls++;
    const im = new Image();
    im.src = url;
    im.decode().then(
      () => {
        if (s.dropped) { revoke(url); return; }
        s.img = im;
        s.url = url;
        release(s); // the <img> is drawn from now on
        readyMs.push(Math.round(performance.now() - t0));
        if (readyMs.length > 64) readyMs.shift();
      },
      () => { decodeFailures++; revoke(url); }, // keep drawing the canvas
    );
  }, 'image/png');
}

/**
 * The photo under a profile (alpha kept exactly): the lit <img> when ready, the lit canvas until then, or null while
 * it cannot be made (no DOM, or a canvas that cannot be read) — the caller then draws the photo as it is.
 */
export function litImage(p: LightProfile, src: string, img: HTMLImageElement): HTMLCanvasElement | HTMLImageElement | null {
  const key = keyOf(p);
  let set = sprites.get(key);
  if (!set) {
    set = new Map();
    sprites.set(key, set);
    while (sprites.size > 2) {
      const oldest = sprites.keys().next().value!;
      drop(sprites.get(oldest)!);
      sprites.delete(oldest);
    }
  } else {
    // Recency.
    sprites.delete(key);
    sprites.set(key, set);
  }
  if (set.has(src)) {
    const s = set.get(src);
    return s ? s.img ?? s.canvas : null;
  }
  let out: HTMLCanvasElement | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cx = c.getContext('2d', { willReadFrequently: true });
    if (cx) {
      cx.drawImage(img, 0, 0);
      const data = cx.getImageData(0, 0, c.width, c.height);
      const d = data.data;
      // A table per channel would not hold (saturation mixes channels), so the pixels are done one by one, once.
      // Same steps as lightRgb, inlined (no allocation per pixel). Uint8ClampedArray rounds and clamps.
      const s = p.saturation, lift = p.lift, keep = 1 - lift / 255;
      const kr = (p.brightness * p.tint[0]) / 255, kg = (p.brightness * p.tint[1]) / 255, kb = (p.brightness * p.tint[2]) / 255;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        d[i] = lift + (grey + s * (r - grey)) * kr * keep;
        d[i + 1] = lift + (grey + s * (g - grey)) * kg * keep;
        d[i + 2] = lift + (grey + s * (b - grey)) * kb * keep;
      }
      cx.putImageData(data, 0, 0);
      out = c;
    }
  } catch {
    out = null;
  }
  const sprite: Sprite | null = out ? { canvas: out, img: null, url: null, dropped: false } : null;
  set.set(src, sprite);
  if (sprite) toImage(sprite);
  return out;
}

/** For the checks: how many lit photos are held, per profile. */
export function litCacheSize(): number[] {
  return [...sprites.values()].map((s) => s.size);
}

/** For the checks: how many held lit photos are already drawn as <img>, per profile. */
export function litImageReady(): number[] {
  return [...sprites.values()].map((s) => [...s.values()].filter((x) => x?.img).length);
}

/** For the checks: live object URLs and canvases still held (a canvas is held only until its <img> is ready). */
export function litStats() {
  const all = [...sprites.values()].flatMap((s) => [...s.values()]);
  return { profiles: sprites.size, held: litCacheSize(), ready: litImageReady(), canvases: all.filter((x) => x?.canvas).length, liveUrls, decodeFailures, readyMs: [...readyMs] };
}

// Development only: the browser checks read these (probe-s6-a2-memory). Never in the production build.
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  (window as unknown as { __rbLight?: unknown }).__rbLight = { litStats };
}
