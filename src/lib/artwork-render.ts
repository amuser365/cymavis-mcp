import { drawLineup } from '../components/interlock/drawLineup';
import { lineupModel } from './interlock-lineup';
import { parseArtwork, type ArtworkRecipe } from './artwork-recipe';
import { LIGHTSTICK_FONT_FAMILY } from './lightstick/charset.generated';

/** Shared by the website and the offline MCP runner; no frame history or network requests. */
export function drawArtwork(ctx: CanvasRenderingContext2D, value: ArtworkRecipe): void {
  const a = parseArtwork(value);
  drawLineup(
    ctx,
    a.render.width,
    a.render.height,
    a.params,
    lineupModel(a.params),
    a.timeline.phase,
    a.render.locale === 'ko',
    a.render.motion === 'reduced',
    `"${LIGHTSTICK_FONT_FAMILY}"`,
  );
}
