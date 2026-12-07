import type { TuningMode } from '@/lib/audio/constants';
import { COLOR_MODES, type ColorMode } from '@/lib/palettes';
import { SITE_URL } from '@/lib/site-url';

export const TUNING_MODES: TuningMode[] = [
  'chladni', 'grid', 'polar', 'harmonic', 'star', 'spiral', 'hexagonal', 'voronoi', 'lissajous',
];
export { COLOR_MODES };

export const MIN_FREQ = 20;
export const MAX_FREQ = 5000;

export interface PatternState {
  frequency: number;
  mode: TuningMode;
  color: ColorMode;
}

/** Read ?f=528&mode=polar&color=fire, ignoring anything invalid. */
export function parsePatternParams(search: string): Partial<PatternState> {
  const q = new URLSearchParams(search);
  const out: Partial<PatternState> = {};
  const f = Number(q.get('f'));
  if (Number.isFinite(f) && f >= MIN_FREQ && f <= MAX_FREQ) out.frequency = Math.round(f);
  const mode = q.get('mode') as TuningMode | null;
  if (mode && TUNING_MODES.includes(mode)) out.mode = mode;
  const color = q.get('color') as ColorMode | null;
  if (color && COLOR_MODES.includes(color)) out.color = color;
  return out;
}

export function patternQuery({ frequency, mode, color }: PatternState): string {
  return new URLSearchParams({ f: String(frequency), mode, color }).toString();
}

export function embedUrl(state: PatternState): string {
  return `${SITE_URL}/embed?${patternQuery(state)}`;
}

export function embedCode(state: PatternState): string {
  return `<iframe src="${embedUrl(state)}" width="640" height="560" style="border:0;border-radius:12px;max-width:100%" title="CymaVis cymatics simulator" loading="lazy" allow="autoplay; fullscreen"></iframe>`;
}
