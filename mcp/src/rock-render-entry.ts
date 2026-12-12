// Browser side of cymavis_rock_preview: draws a validated recipe with the website's own renderer (drawStones).
import { drawStones, fitView, stoneCamera, toScreen } from '../../src/components/stone-balance/drawStones';
import type { StoneSpec } from '../../src/lib/stone-balance/recipe';
import { loadPhotos } from './rock-photos';

declare global {
  interface Window {
    renderRockPreview: (job: { stones: StoneSpec[]; photos: Record<string, string>; size: number }) => Promise<void>;
  }
}

window.renderRockPreview = async ({ stones, photos, size }) => {
  const output = document.createElement('output');
  output.id = 'cymavis-rock';
  try {
    await loadPhotos(photos);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const view = fitView(stones);
    // The whole scene at its recipe poses; no selection, guides or result poses, so the picture says nothing about balance.
    drawStones(ctx, size, size, { stones, selected: null, guide: 0, ko: false, view, floorShadow: 0.55 });
    const cam = stoneCamera(size, size, view);
    output.textContent = JSON.stringify({
      jpeg: canvas.toDataURL('image/jpeg', 0.88).split(',')[1],
      centres: stones.map((s) => toScreen(cam, [s.x, s.y]).map(Math.round)),
    });
  } catch {
    output.textContent = 'RENDER_FAILED';
  }
  document.body.appendChild(output);
};
