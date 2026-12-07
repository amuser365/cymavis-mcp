import { birthdayDigits, NUMEROLOGY_METHOD } from './numerology';
export const SCORE_FORMAT = 'cymavis-data-score-v3';
export const LEGACY_SCORE_FORMAT = 'cymavis-data-score-v1';
export const MAPPING = 'pentatonic-nine-v1';
export const INSTRUMENT = 'soft-mallet-v1';
export const SCORE_THEMES = ['starlight', 'lagoon', 'copper'] as const;
export const SCORE_TAILS = ['short', 'soft', 'long'] as const;
export type ScoreRecipe = {
  source: { kind: 'digits'; digits: string } | { kind: 'birthday'; digits: string; method: typeof NUMEROLOGY_METHOD };
  mapping: typeof MAPPING;
  instrument: typeof INSTRUMENT;
  bpm: number;
  volume: number;
  theme: (typeof SCORE_THEMES)[number];
  tail: (typeof SCORE_TAILS)[number];
  lineWidth: number;
  loop: boolean;
  zero: 'rest' | 'breath';
  visual: {
    style: 'lines' | 'curves' | 'symbolic';
    bend: number;
    layers: number;
    family: 'classic' | 'auto' | 'petals' | 'orbits' | 'weave';
    detail: number;
    symmetry: 1 | 3 | 9;
  };
};
export type ScoreEvent = { step: number; digit: number; frequency: number | null; from: number | null };
export type ScoreDocument = { format: typeof SCORE_FORMAT; recipe: ScoreRecipe; position: number };
export const DEFAULT_SCORE: ScoreRecipe = {
  source: { kind: 'digits', digits: '31415926' },
  mapping: MAPPING,
  instrument: INSTRUMENT,
  bpm: 60,
  volume: 0.55,
  theme: 'starlight',
  tail: 'soft',
  lineWidth: 1.8,
  loop: true,
  zero: 'rest',
  visual: { style: 'lines', bend: 0.6, layers: 1, family: 'auto', detail: 0.65, symmetry: 3 },
};
export const DEFAULT_BIRTHDAY_SCORE: ScoreRecipe = {
  ...DEFAULT_SCORE,
  source: { kind: 'birthday', digits: '20000229', method: NUMEROLOGY_METHOD },
  zero: 'breath',
  visual: { style: 'symbolic', bend: 0.65, layers: 2, family: 'auto', detail: 0.65, symmetry: 1 },
};
export function normalizeDigits(input: string): string {
  const normalized = input.normalize('NFKC');
  if (!/^[0-9\s./-]*$/.test(normalized)) throw new Error('characters');
  const digits = normalized.replace(/[\s./-]/g, '');
  if (digits.length < 4 || digits.length > 16) throw new Error('length');
  return digits;
}
const OFFSETS = [0, 2, 4, 7, 9, 12, 14, 16, 19];
export function digitFrequency(digit: number): number | null {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) throw new Error('digit');
  return digit === 0 ? null : 196 * 2 ** (OFFSETS[digit - 1] / 12);
}
export function scoreEvents(recipe: ScoreRecipe, cycle = 0): ScoreEvent[] {
  const digits = [...recipe.source.digits].map(Number);
  let previous: number | null = cycle > 0 && recipe.loop ? ([...digits].reverse().find((d) => d !== 0) ?? null) : null;
  return digits.map((digit, step) => {
    const event = { step, digit, frequency: digitFrequency(digit), from: digit === 0 ? null : previous };
    if (digit) previous = digit;
    return event;
  });
}
export function scoreTimeline(recipe: ScoreRecipe) {
  const durations = [...recipe.source.digits].map((d) => (d === '0' && recipe.zero === 'breath' ? 0.25 : 1));
  const starts: number[] = [];
  let beats = 0;
  for (const duration of durations) {
    starts.push(beats);
    beats += duration;
  }
  return { durations, starts, beats };
}
export function scorePosition(recipe: ScoreRecipe, beat: number) {
  const length = recipe.source.digits.length;
  const timeline = scoreTimeline(recipe);
  const bounded = Math.max(0, recipe.loop ? beat : Math.min(timeline.beats, beat));
  const ended = !recipe.loop && bounded >= timeline.beats;
  const cycle = Math.floor(bounded / timeline.beats),
    within = bounded % timeline.beats;
  let slot = ended ? length - 1 : 0;
  if (!ended) for (let i = 1; i < length; i++) if (timeline.starts[i] <= within) slot = i;
  return {
    beat: bounded,
    cycle,
    slot,
    progress: ended ? 1 : (within - timeline.starts[slot]) / timeline.durations[slot],
    ended,
  };
}
export function nextScoreSlot(recipe: ScoreRecipe, beat: number) {
  const at = scorePosition(recipe, beat);
  return at.ended
    ? recipe.source.digits.length
    : at.cycle * recipe.source.digits.length + at.slot + (at.progress > 1e-8 ? 1 : 0);
}
function exactKeys(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((k) => !keys.includes(k)))
    throw new Error('format');
}
export function parseScoreRecipe(value: unknown, version: 1 | 2 | 3 = 3, today?: string): ScoreRecipe {
  const legacy = version === 1;
  exactKeys(value, [
    'source',
    'mapping',
    'instrument',
    'bpm',
    'volume',
    'theme',
    'tail',
    'lineWidth',
    'loop',
    ...(legacy ? [] : ['visual']),
    ...(version === 3 ? ['zero'] : []),
  ]);
  exactKeys(value.source, ['kind', 'digits', ...(legacy ? [] : ['method'])]);
  const s = value.source;
  if (typeof s.digits !== 'string' || !/^[0-9]{4,16}$/.test(s.digits)) throw new Error('source');
  if (s.kind === 'birthday' && !legacy) {
    if (s.method !== NUMEROLOGY_METHOD) throw new Error('method');
    birthdayDigits(s.digits, today);
  } else if (s.kind !== 'digits' || s.method !== undefined) throw new Error('source');
  if (value.mapping !== MAPPING || value.instrument !== INSTRUMENT) throw new Error('version');
  const finite = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  if (!finite(value.bpm, 48, 96) || !finite(value.volume, 0, 1) || !finite(value.lineWidth, 0.8, 3))
    throw new Error('range');
  if (
    !SCORE_THEMES.includes(value.theme as ScoreRecipe['theme']) ||
    !SCORE_TAILS.includes(value.tail as ScoreRecipe['tail']) ||
    typeof value.loop !== 'boolean'
  )
    throw new Error('choice');
  const oldVisual = legacy ? { style: 'lines', bend: 0.6, layers: 1 } : value.visual;
  exactKeys(oldVisual, ['style', 'bend', 'layers', ...(version === 3 ? ['family', 'detail', 'symmetry'] : [])]);
  const visual = version === 3 ? oldVisual : { ...oldVisual, family: 'classic', detail: 0.1, symmetry: 1 };
  if (
    !['lines', 'curves', 'symbolic'].includes(String(visual.style)) ||
    !finite(visual.bend, 0.1, 1) ||
    !finite(visual.layers, 1, 3) ||
    !Number.isInteger(visual.layers) ||
    (visual.style === 'symbolic' && s.kind !== 'birthday')
  )
    throw new Error('visual');
  if (
    !['classic', 'auto', 'petals', 'orbits', 'weave'].includes(String(visual.family)) ||
    !finite(visual.detail, 0, 1) ||
    ![1, 3, 9].includes(Number(visual.symmetry)) ||
    typeof visual.symmetry !== 'number'
  )
    throw new Error('visual');
  const zero = version === 3 ? value.zero : 'rest';
  if (zero !== 'rest' && zero !== 'breath') throw new Error('zero');
  return {
    source:
      s.kind === 'birthday'
        ? { kind: 'birthday', digits: s.digits, method: NUMEROLOGY_METHOD }
        : { kind: 'digits', digits: s.digits },
    mapping: MAPPING,
    instrument: INSTRUMENT,
    bpm: value.bpm as number,
    volume: value.volume as number,
    lineWidth: value.lineWidth as number,
    theme: value.theme as ScoreRecipe['theme'],
    tail: value.tail as ScoreRecipe['tail'],
    loop: value.loop,
    zero,
    visual: { ...visual } as ScoreRecipe['visual'],
  };
}
export function scoreDocument(recipe: ScoreRecipe, position = 0): ScoreDocument {
  const parsed = parseScoreRecipe(recipe);
  if (
    !Number.isFinite(position) ||
    position < 0 ||
    position > 1e6 ||
    (!parsed.loop && position > scoreTimeline(parsed).beats)
  )
    throw new Error('position');
  return { format: SCORE_FORMAT, recipe: parsed, position };
}
export function parseScoreDocument(value: unknown, today?: string): ScoreDocument {
  exactKeys(value, ['format', 'recipe', 'position']);
  if (
    ![SCORE_FORMAT, 'cymavis-data-score-v2', LEGACY_SCORE_FORMAT].includes(String(value.format)) ||
    typeof value.position !== 'number'
  )
    throw new Error('version');
  return scoreDocument(
    parseScoreRecipe(
      value.recipe,
      value.format === LEGACY_SCORE_FORMAT ? 1 : value.format === 'cymavis-data-score-v2' ? 2 : 3,
      today,
    ),
    value.position,
  );
}

export function scoreSummary(recipe: ScoreRecipe) {
  const digits = [...recipe.source.digits].map(Number),
    counts = Array.from({ length: 10 }, (_, d) => digits.filter((n) => n === d).length);
  const notes = digits.filter((d) => d !== 0);
  return {
    slots: digits.length,
    notes: notes.length,
    rests: counts[0],
    distinct: new Set(notes).size,
    counts,
    repeated: counts.map((count, digit) => ({ digit, count })).filter((n) => n.digit > 0 && n.count > 1),
    low: notes.length ? Math.min(...notes) : null,
    high: notes.length ? Math.max(...notes) : null,
    seconds: (scoreTimeline(recipe).beats * 60) / recipe.bpm,
    restBeats: counts[0] * (recipe.zero === 'breath' ? 0.25 : 1),
  };
}
