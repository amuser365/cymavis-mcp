// Color themes shared by the Chladni plate and the Riemann zeta tool (?color=).
// Each theme is one fill for the whole picture, so every mirrored grain takes the color of the place
// where it is drawn. The lower group follows the idea of LED modes on kinetic sand tables.

export const COLOR_MODES = [
  'cyan', 'rainbow', 'fire', 'earth',
  'white', 'gold', 'fade', 'spread', 'split', 'fan', 'ripples', 'comet',
] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

export const COLOR_LABELS: Record<'en' | 'ko', Record<ColorMode, string>> = {
  en: {
    cyan: 'Cyan', rainbow: 'Rainbow', fire: 'Fire', earth: 'Earth', white: 'White', gold: 'Gold',
    fade: 'Rho Fade', spread: 'Spread', split: 'Split', fan: 'Fan', ripples: 'Ripples', comet: 'Comet',
  },
  ko: {
    cyan: '시안', rainbow: '무지개', fire: '불꽃', earth: '대지', white: '화이트', gold: '골드',
    fade: '안팎 번짐', spread: '펼침', split: '두 가지 색', fan: '부채', ripples: '물결', comet: '혜성',
  },
};

/** CSS background for the swatch on each button. */
export const COLOR_SWATCH: Record<ColorMode, string> = {
  cyan: 'linear-gradient(90deg, #c9f7ff, #22d3ee)',
  rainbow: 'linear-gradient(90deg, #ff5e6c, #ffd166, #5be37a, #4cc9f0, #b388ff)',
  fire: 'linear-gradient(90deg, #ffe9a8, #ff8a3d, #e0312f)',
  earth: 'linear-gradient(90deg, #f5e6c4, #c89b62)',
  white: '#f1f5f9',
  gold: 'linear-gradient(90deg, #fff1c2, #f5b942)',
  fade: 'linear-gradient(90deg, #ff9ecb, #8f7bff, #22d3c5)',
  spread: 'linear-gradient(90deg, #4d96ff, #a678ff, #ff6b98, #ffbd5c, #4fe0b5)',
  split: 'linear-gradient(90deg, #4d9bff 50%, #ffb347 50%)',
  fan: 'linear-gradient(90deg, #22d3c5 33%, #9b6bff 33% 66%, #ff5e8a 66%)',
  ripples: 'repeating-linear-gradient(90deg, #7df0ff 0 5px, #5468ff 5px 10px)',
  comet: 'linear-gradient(90deg, #24365f, #7fb2ff, #ffffff)',
};

const TAU = Math.PI * 2;
type Stop = [number, string];

const RADIAL: Partial<Record<ColorMode, Stop[]>> = {
  cyan: [[0, '#d6faff'], [0.45, '#67e8f9'], [1, '#22b8ee']],
  fire: [[0, '#fff0b8'], [0.35, '#ffb648'], [0.7, '#ff6a2b'], [1, '#e5383b']],
  earth: [[0, '#f8ecd0'], [0.5, '#e3c795'], [1, '#c4955a']],
  gold: [[0, '#fff4cf'], [0.5, '#ffd36b'], [1, '#e8a72e']],
  fade: [[0, '#ffb3d1'], [0.45, '#9d86ff'], [1, '#22d3c5']],
};

const CONIC: Partial<Record<ColorMode, Stop[]>> = {
  rainbow: Array.from({ length: 13 }, (_, i): Stop => [i / 12, `hsl(${i * 30}, 92%, 66%)`]),
  spread: [[0, '#4d96ff'], [0.22, '#a678ff'], [0.44, '#ff6b98'], [0.64, '#ffbd5c'], [0.82, '#4fe0b5'], [1, '#4d96ff']],
  split: [[0, '#4d9bff'], [0.46, '#4d9bff'], [0.5, '#ffb347'], [0.96, '#ffb347'], [1, '#4d9bff']],
  fan: ['#22d3c5', '#9b6bff', '#ff5e8a', '#22d3c5', '#9b6bff', '#ff5e8a'].flatMap((c, i, all): Stop[] => [
    [i / all.length, c],
    [(i + 0.86) / all.length, c],
  ]).concat([[1, '#22d3c5']]),
  comet: [[0, '#ffffff'], [0.05, '#e3eeff'], [0.35, '#86b0ff'], [0.7, '#5577d6'], [0.97, '#5577d6'], [1, '#ffffff']],
};

/** Where conic gradients are missing, the theme's main color. */
const FLAT: Record<ColorMode, string> = {
  cyan: '#67e8f9', rainbow: '#9b6bff', fire: '#ff8a3d', earth: '#e3c795', white: '#f1f5f9', gold: '#ffd36b',
  fade: '#9d86ff', spread: '#9b6bff', split: '#4d9bff', fan: '#9b6bff', ripples: '#7df0ff', comet: '#9dbdff',
};

/**
 * The theme as a fill or stroke style, centered on (cx, cy) with the given radius.
 * Moving themes turn or travel slowly (a lap takes at least 20 s; no flicker in the 3–30 Hz range).
 */
export function paletteFill(
  ctx: CanvasRenderingContext2D,
  mode: ColorMode,
  cx: number,
  cy: number,
  radius: number,
  seconds: number,
): CanvasGradient | string {
  const add = (g: CanvasGradient, stops: Stop[]) => {
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    return g;
  };
  const radial = RADIAL[mode];
  if (radial) return add(ctx.createRadialGradient(cx, cy, 0, cx, cy, radius), radial);
  if (mode === 'ripples') {
    // Three soft rings moving outward; one ring spacing takes 8 s
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    for (let i = 0; i <= 36; i++) {
      const v = 0.5 + 0.5 * Math.cos(TAU * ((i / 36) * 3 - seconds / 8));
      g.addColorStop(i / 36, `hsl(${Math.round(232 - 46 * v)}, 95%, ${Math.round(62 + 14 * v)}%)`);
    }
    return g;
  }
  const conic = CONIC[mode];
  if (conic && typeof ctx.createConicGradient === 'function') {
    const turn = mode === 'rainbow' ? seconds / 40 : mode === 'comet' ? seconds / 20 : 0;
    const start = mode === 'spread' ? -Math.PI * 0.75 : -Math.PI / 2;
    return add(ctx.createConicGradient(start + (turn % 1) * TAU, cx, cy), conic);
  }
  return FLAT[mode];
}
