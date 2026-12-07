// Drone Light Show link builder. Reuses the website's own share format (encodeShow/decodeShow),
// so a link made here opens exactly as if a visitor had pressed the page's share button.
import {
  DRONE_EFFECTS,
  DRONE_PRESETS,
  MASK_H,
  MASK_W,
  MAX_STROKE_POINTS,
  decodeShow,
  encodeShow,
  type DroneEffect,
  type DronePreset,
  type SharedScene,
} from '../../src/lib/drone-show';
import { LIMITS as STUDIO_LIMITS } from '../../src/lib/agent-studio';
import { InputError, SHARE_HINT, siteLink } from './tools';

/** The page's colour swatches; any #rrggbb also works. */
export const DRONE_COLORS = ['#e8f2ff', '#8fe3ff', '#ff8fc8', '#ffd27a', '#b9a2ff', '#8dffb8'] as const;
export const DRONE_LIMITS = {
  scenes: [1, 6],
  textChars: 24,
  move: [2, 8],
  hold: [1, 8],
  scatter: [0, 1],
  drawBox: [MASK_W, MASK_H],
  pointsPerDrawing: MAX_STROKE_POINTS,
} as const;
export { DRONE_EFFECTS, DRONE_PRESETS };

export interface DroneSceneInput {
  type: 'text' | 'preset' | 'drawing';
  text?: string;
  preset?: DronePreset;
  strokes?: number[][][];
  color?: string;
  effect?: DroneEffect;
}

const HEX = /^#[0-9a-f]{6}$/i;
const num = (v: number | undefined, def: number, [lo, hi]: readonly [number, number], name: string) => {
  const n = v ?? def;
  if (!Number.isFinite(n) || n < lo || n > hi) throw new InputError(`${name} must be between ${lo} and ${hi}.`);
  return Math.round(n * 100) / 100;
};

function toScene(s: DroneSceneInput, i: number): SharedScene {
  const where = `scenes[${i}]`;
  const e = s.effect ?? 'auto';
  if (!DRONE_EFFECTS.includes(e)) throw new InputError(`${where}.effect must be one of ${DRONE_EFFECTS.join('|')}.`);
  const c = (s.color ?? DRONE_COLORS[0]).toLowerCase();
  if (s.type !== 'preset' && !HEX.test(c)) throw new InputError(`${where}.color must be #rrggbb.`);
  if (s.type === 'text') {
    const v = (s.text ?? '').trim().replace(/\s+/g, ' ');
    if (!v) throw new InputError(`${where}.text is required for a text scene.`);
    if (v.length > DRONE_LIMITS.textChars)
      throw new InputError(`${where}.text is ${v.length} characters; the page allows ${DRONE_LIMITS.textChars}. Split it into more scenes.`);
    return { k: 't', v, c, e };
  }
  if (s.type === 'preset') {
    if (!s.preset || !DRONE_PRESETS.includes(s.preset))
      throw new InputError(`${where}.preset must be one of ${DRONE_PRESETS.join('|')}.`);
    return { k: 'p', v: s.preset, e };
  }
  if (s.type === 'drawing') {
    if (!Array.isArray(s.strokes) || !s.strokes.length)
      throw new InputError(`${where}.strokes needs at least one stroke of [x,y] points.`);
    let points = 0;
    const strokes = s.strokes.map((stroke, j) => {
      if (!Array.isArray(stroke) || stroke.length < 2)
        throw new InputError(`${where}.strokes[${j}] needs at least two [x,y] points.`);
      const flat: number[] = [];
      for (const p of stroke) {
        if (!Array.isArray(p) || p.length !== 2) throw new InputError(`${where}.strokes[${j}] points must be [x,y] pairs.`);
        const [x, y] = p.map(Math.round);
        if (!(x >= 0 && x <= MASK_W && y >= 0 && y <= MASK_H))
          throw new InputError(`${where}.strokes[${j}] point [${p}] is outside the ${MASK_W}x${MASK_H} drawing box.`);
        flat.push(x, y);
      }
      points += stroke.length;
      return flat;
    });
    if (points > MAX_STROKE_POINTS)
      throw new InputError(`${where} has ${points} points; a drawing allows ${MAX_STROKE_POINTS}. Use fewer points (3+ px apart is enough).`);
    return { k: 'd', s: strokes, c, e };
  }
  throw new InputError(`${where}.type must be text, preset or drawing.`);
}

export function droneShowLink(o: {
  scenes: DroneSceneInput[];
  move?: number;
  hold?: number;
  scatter?: number;
  locale?: 'en' | 'ko';
}) {
  if (!Array.isArray(o.scenes) || o.scenes.length < 1 || o.scenes.length > 6)
    throw new InputError('scenes must have 1 to 6 scenes.');
  const show = {
    scenes: o.scenes.map(toScene),
    move: num(o.move, 4.5, DRONE_LIMITS.move, 'move'),
    hold: num(o.hold, 5, DRONE_LIMITS.hold, 'hold'),
    scatter: num(o.scatter, 0.5, DRONE_LIMITS.scatter, 'scatter'),
  };
  const code = encodeShow(show);
  // Same check the page runs on load: a link that would not open is never returned.
  if (!decodeShow(code)) throw new InputError('This show did not pass the page check. Simplify the scenes and try again.');
  // Same tag as every other link; cymavis_share strips it, so the submitted link is the clean one.
  const url = `${siteLink('/drone-show', '', o.locale ?? 'en')}#show=${code}`;
  const clean = url.replace(/\?[^#]*/, '');
  const submittable = clean.length <= STUDIO_LIMITS.workUrl;
  return {
    url,
    scenes: show.scenes.map((s) =>
      s.k === 't' ? `text "${s.v}" ${s.c} ${s.e}` : s.k === 'p' ? `preset ${s.v} ${s.e}` : `drawing ${s.s.length} strokes ${s.c} ${s.e}`,
    ),
    loop_seconds: Math.ceil(show.scenes.length * (show.move + show.hold)),
    link_length: clean.length,
    notes: [
      'The show plays as soon as the page opens; flying wind sound starts only after the visitor turns sound on.',
      'Photos and music files never travel in a link; add them in the browser if wanted.',
      'The page can record one loop as MP4 (9:16 or 16:9) from its Record button.',
    ],
    share: submittable
      ? SHARE_HINT
      : `This link is ${clean.length} characters; Agent Studio accepts up to ${STUDIO_LIMITS.workUrl}. Use fewer drawing points to submit it with cymavis_share.`,
  };
}
