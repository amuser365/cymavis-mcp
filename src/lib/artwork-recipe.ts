import {
  DEFAULT_LINEUP,
  LINEUP_CONNECTIONS,
  LINEUP_FAMILIES,
  LINEUP_LAYOUTS,
  lineupQuery,
  type LineupRecipe,
} from './interlock-lineup';
import { LIGHTSTICK_FONT_ID } from './lightstick/charset.generated';

export const ARTWORK_SCHEMA_VERSION = 1;
export const LINEUP_RENDERER_VERSION = 'lineup-canvas-v1';
export const ARTWORK_STORAGE_KEY = 'cymavis-artworks-v1';
export const ARTWORK_LIMIT = 12;
export const ARTWORK_MAX_BYTES = 16000;
export const ARTWORK_FRAMES = [
  { width: 1080, height: 1080, label: '1:1' },
  { width: 1080, height: 1350, label: '4:5' },
  { width: 1600, height: 1000, label: '8:5' },
] as const;
export interface ArtworkRecipe {
  schemaVersion: 1;
  toolId: 'interlock';
  scene: 'lineup';
  rendererVersion: typeof LINEUP_RENDERER_VERSION;
  params: LineupRecipe;
  timeline: { phase: number };
  render: { width: number; height: number; locale: 'en' | 'ko'; motion: 'full' | 'reduced'; fontId: string };
  id?: string;
  title?: string;
  parentId?: string;
}
export class ArtworkError extends Error {}
function object(value: unknown, keys: readonly string[], name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ArtworkError(`${name} must be an object.`);
  if (Object.keys(value).some((key) => !keys.includes(key))) throw new ArtworkError(`Unknown field in ${name}.`);
  return value as Record<string, unknown>;
}
function number(value: unknown, min: number, max: number, name: string, integer = false): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    (integer && !Number.isInteger(value))
  )
    throw new ArtworkError(`Invalid ${name} (${min}..${max}${integer ? ', integer' : ''}).`);
  return value;
}
function member<T extends string>(value: unknown, values: readonly T[], name: string): T {
  if (typeof value !== 'string' || !values.includes(value as T)) throw new ArtworkError(`Invalid ${name}.`);
  return value as T;
}
export function parseArtwork(value: unknown): ArtworkRecipe {
  if (JSON.stringify(value)?.length > ARTWORK_MAX_BYTES) throw new ArtworkError('Artwork recipe is too large.');
  const a = object(
    value,
    ['schemaVersion', 'toolId', 'scene', 'rendererVersion', 'params', 'timeline', 'render', 'id', 'title', 'parentId'],
    'artwork',
  );
  if (
    a.schemaVersion !== 1 ||
    a.toolId !== 'interlock' ||
    a.scene !== 'lineup' ||
    a.rendererVersion !== LINEUP_RENDERER_VERSION
  )
    throw new ArtworkError('Unsupported artwork or renderer version.');
  const p = object(a.params, Object.keys(DEFAULT_LINEUP), 'params');
  if (p.version !== 1) throw new ArtworkError('Unsupported Line-up version.');
  const timeline = object(a.timeline, ['phase'], 'timeline');
  const phase = number(timeline.phase, 0, 1, 'phase');
  if (phase === 1) throw new ArtworkError('phase must be less than 1.');
  const r = object(a.render, ['width', 'height', 'locale', 'motion', 'fontId'], 'render');
  if (r.fontId !== LIGHTSTICK_FONT_ID) throw new ArtworkError('Unsupported font version.');
  const result: ArtworkRecipe = {
    schemaVersion: 1,
    toolId: 'interlock',
    scene: 'lineup',
    rendererVersion: LINEUP_RENDERER_VERSION,
    params: {
      version: 1,
      seed: number(p.seed, 1, 0xffffffff, 'seed', true),
      count: number(p.count, 4, 24, 'count', true),
      family: member(p.family, LINEUP_FAMILIES, 'family'),
      connection: member(p.connection, LINEUP_CONNECTIONS, 'connection'),
      layout: member(p.layout, LINEUP_LAYOUTS, 'layout'),
      trail: number(p.trail, 0, 1, 'trail'),
      speed: number(p.speed, -2, 2, 'speed'),
    },
    timeline: { phase },
    render: {
      width: number(r.width, 256, 2048, 'width', true),
      height: number(r.height, 256, 2048, 'height', true),
      locale: member(r.locale, ['en', 'ko'], 'locale'),
      motion: member(r.motion, ['full', 'reduced'], 'motion'),
      fontId: LIGHTSTICK_FONT_ID,
    },
  };
  for (const key of ['id', 'parentId'] as const) {
    if (a[key] !== undefined) {
      if (typeof a[key] !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(a[key]))
        throw new ArtworkError(`Invalid ${key}.`);
      result[key] = a[key];
    }
  }
  if (a.title !== undefined) {
    if (typeof a.title !== 'string' || [...a.title].length > 64 || /[\u0000-\u001f]/.test(a.title))
      throw new ArtworkError('Invalid title (max 64 characters).');
    result.title = a.title;
  }
  return result;
}
export function createLineupArtwork(
  params: LineupRecipe = DEFAULT_LINEUP,
  phase = 0,
  render: Partial<ArtworkRecipe['render']> = {},
): ArtworkRecipe {
  return parseArtwork({
    schemaVersion: 1,
    toolId: 'interlock',
    scene: 'lineup',
    rendererVersion: LINEUP_RENDERER_VERSION,
    params: { ...params },
    timeline: { phase: phase >= 0 && phase < 1 ? phase : ((phase % 1) + 1) % 1 },
    render: { width: 1080, height: 1080, locale: 'en', motion: 'full', fontId: LIGHTSTICK_FONT_ID, ...render },
  });
}
export function artworkQuery(value: ArtworkRecipe): string {
  const a = parseArtwork(value),
    q = new URLSearchParams(lineupQuery(a.params));
  // Preserve valid imported precision; legacy settings links round their sliders.
  q.set('trail', String(a.params.trail));
  q.set('speed', String(a.params.speed));
  const fields = {
    av: '1',
    phase: String(a.timeline.phase),
    width: String(a.render.width),
    height: String(a.render.height),
    lang: a.render.locale,
    motion: a.render.motion,
  };
  for (const [key, val] of Object.entries(fields)) q.set(key, val);
  return q.toString(); // Titles, identity and provenance stay out of URLs and analytics.
}
export function artworkFromQuery(q: URLSearchParams): ArtworkRecipe | null {
  if (!q.has('av')) return null;
  if (q.get('av') !== '1' || q.get('v') !== '1' || q.get('scene') !== 'lineup')
    throw new ArtworkError('Unsupported artwork link.');
  const n = (key: string) => {
    const value = q.get(key);
    return value === null || !value.trim() ? NaN : Number(value);
  };
  return parseArtwork({
    ...createLineupArtwork(),
    params: {
      version: 1,
      seed: n('seed'),
      count: n('count'),
      family: q.get('family'),
      connection: q.get('connection'),
      layout: q.get('layout'),
      trail: n('trail'),
      speed: n('speed'),
    },
    timeline: { phase: n('phase') },
    render: {
      width: n('width'),
      height: n('height'),
      locale: q.get('lang'),
      motion: q.get('motion'),
      fontId: LIGHTSTICK_FONT_ID,
    },
  });
}
export interface SavedArtwork {
  savedAt: string;
  artwork: ArtworkRecipe & { id: string };
}
export function readArtworks(raw: string | null): SavedArtwork[] {
  try {
    if (!raw || raw.length > ARTWORK_MAX_BYTES * ARTWORK_LIMIT) return [];
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    return items.slice(0, ARTWORK_LIMIT).flatMap((item) => {
      try {
        const entry = object(item, ['savedAt', 'artwork'], 'saved artwork');
        const artwork = parseArtwork(entry.artwork);
        if (!artwork.id || typeof entry.savedAt !== 'string') return [];
        return [{ savedAt: entry.savedAt, artwork: artwork as SavedArtwork['artwork'] }];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}
