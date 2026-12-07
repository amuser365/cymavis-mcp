import { ASPECT_IDS, type AspectId } from './frames';
import { LIGHTSTICK_FONT_ID } from './charset.generated';
import { checkMessage } from './message';
import { PRESET_IDS } from './presets';
import { MESSAGE_EFFECTS, type MessageEffect, type PresetId } from './types';

export const LIGHTSTICK_ENGINE = 'lightstick-canvas-v1';
export const LIGHTSTICK_SETTINGS_MAX_BYTES = 16000;
export type LightstickSettings = {
  engine: typeof LIGHTSTICK_ENGINE;
  fontId: string;
  message: string;
  preset: PresetId;
  aspect: AspectId;
  seed: number;
  time: number;
  speed: 'slow' | 'normal';
  effect: MessageEffect;
  palette: string;
  messageColor: string;
};
export function parseLightstickSettings(value: unknown): LightstickSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid lightstick settings.');
  const p = value as Record<string, unknown>;
  const keys = [
    'engine',
    'fontId',
    'message',
    'preset',
    'aspect',
    'seed',
    'time',
    'speed',
    'effect',
    'palette',
    'messageColor',
  ];
  if (Object.keys(p).some((key) => !keys.includes(key))) throw new Error('Unknown settings field.');
  if (p.engine !== LIGHTSTICK_ENGINE || p.fontId !== LIGHTSTICK_FONT_ID)
    throw new Error('Unsupported lightstick engine or font.');
  if (typeof p.message !== 'string' || p.message.length > 512 || checkMessage(p.message).problems.length)
    throw new Error('Unsupported message.');
  if (
    !PRESET_IDS.includes(p.preset as PresetId) ||
    !ASPECT_IDS.includes(p.aspect as AspectId) ||
    !MESSAGE_EFFECTS.includes(p.effect as MessageEffect) ||
    !['slow', 'normal'].includes(String(p.speed))
  )
    throw new Error('Invalid lightstick choice.');
  if (typeof p.seed !== 'number' || !Number.isInteger(p.seed) || p.seed < 1 || p.seed > 0xffffffff)
    throw new Error('Invalid layout seed.');
  if (typeof p.time !== 'number' || !Number.isFinite(p.time) || p.time < 0 || p.time > 86400)
    throw new Error('Invalid artwork time.');
  if (
    typeof p.palette !== 'string' ||
    !/^#[\da-fA-F]{6}(,#[\da-fA-F]{6}){0,3}$/.test(p.palette) ||
    typeof p.messageColor !== 'string' ||
    !/^#[\da-fA-F]{6}$/.test(p.messageColor)
  )
    throw new Error('Invalid colours.');
  return {
    engine: LIGHTSTICK_ENGINE,
    fontId: LIGHTSTICK_FONT_ID,
    message: p.message,
    preset: p.preset as PresetId,
    aspect: p.aspect as AspectId,
    seed: p.seed,
    time: p.time,
    speed: p.speed as LightstickSettings['speed'],
    effect: p.effect as MessageEffect,
    palette: p.palette.toLowerCase(),
    messageColor: p.messageColor.toLowerCase(),
  };
}
export function lightstickDocument(settings: unknown, locale: 'en' | 'ko', sourceId?: string) {
  return {
    format: 'cymavis-studio-settings-v1' as const,
    toolId: 'lightstick' as const,
    locale,
    ...(sourceId ? { sourceId } : {}),
    settings: parseLightstickSettings(settings),
    audioIncluded: false as const,
    restore: 'local-json-import' as const,
    mcp: {
      generatesPng: false as const,
      method: 'Import this settings file in Lightstick Studio, then export PNG or record video in the browser.',
    },
  };
}
export function parseLightstickDocument(value: unknown) {
  if (
    JSON.stringify(value)?.length > LIGHTSTICK_SETTINGS_MAX_BYTES ||
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  )
    throw new Error('Invalid settings file.');
  const d = value as Record<string, unknown>;
  if (
    Object.keys(d).some(
      (key) => !['format', 'toolId', 'locale', 'sourceId', 'settings', 'audioIncluded', 'restore', 'mcp'].includes(key),
    )
  )
    throw new Error('Unknown settings document field.');
  if (
    d.format !== 'cymavis-studio-settings-v1' ||
    d.toolId !== 'lightstick' ||
    d.audioIncluded !== false ||
    d.restore !== 'local-json-import' ||
    !['en', 'ko'].includes(String(d.locale))
  )
    throw new Error('Unsupported settings file.');
  if (d.sourceId !== undefined && (typeof d.sourceId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(d.sourceId)))
    throw new Error('Invalid source.');
  // Restore only validated drawing data. Never follow URLs or execute metadata from a file.
  return lightstickDocument(d.settings, d.locale as 'en' | 'ko', d.sourceId as string | undefined);
}
