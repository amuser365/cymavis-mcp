import { drawArtwork } from '../../src/lib/artwork-render';
import { parseArtwork } from '../../src/lib/artwork-recipe';
import { LIGHTSTICK_FONT_FAMILY } from '../../src/lib/lightstick/charset.generated';

declare const __ARTWORK_FONT__: string;
declare global {
  interface Window {
    renderCymaVisArtwork: (value: unknown) => Promise<void>;
  }
}

window.renderCymaVisArtwork = async (value: unknown) => {
  const output = document.createElement('output');
  output.id = 'cymavis-png';
  try {
    const artwork = parseArtwork(value);
    const font = new FontFace(LIGHTSTICK_FONT_FAMILY, `url(data:font/woff2;base64,${__ARTWORK_FONT__})`, {
      weight: '700',
    });
    await font.load();
    document.fonts.add(font);
    const canvas = document.createElement('canvas');
    canvas.width = artwork.render.width;
    canvas.height = artwork.render.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    drawArtwork(ctx, artwork);
    output.textContent = canvas.toDataURL('image/png');
  } catch {
    output.textContent = 'RENDER_FAILED';
  }
  document.body.appendChild(output);
};
