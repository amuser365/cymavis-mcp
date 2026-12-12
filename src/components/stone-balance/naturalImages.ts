// Image cache for natural objects (browser only). The page redraws every frame, so a picture
// that finishes loading simply appears on the next frame; until then (or if it fails) the stone
// is drawn the procedural way from its outline and material.

const cache = new Map<string, HTMLImageElement | 'failed'>();

export function naturalImage(src: string): HTMLImageElement | null {
  const hit = cache.get(src);
  if (hit === 'failed') return null;
  if (hit) return hit.complete && hit.naturalWidth > 0 ? hit : null;
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  img.onerror = () => cache.set(src, 'failed');
  img.src = src;
  cache.set(src, img);
  return null;
}
