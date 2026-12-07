import type { LookState, PresetId } from './types';

export const PRESET_IDS: readonly PresetId[] = ['starlight-cheer', 'crowd-wave', 'color-finale'];

/** Default looks. Users will pick colours in stage 2; these are the starting points. */
export const PRESET_LOOKS: Record<PresetId, LookState> = {
  'starlight-cheer': {
    preset: 'starlight-cheer',
    palette: [
      [168, 132, 255],
      [214, 200, 255],
      [140, 120, 235],
    ],
    messageColor: [240, 236, 255],
  },
  'crowd-wave': {
    preset: 'crowd-wave',
    palette: [
      [40, 120, 255],
      [40, 210, 230],
    ],
    messageColor: [225, 250, 255],
  },
  'color-finale': {
    preset: 'color-finale',
    palette: [
      [255, 90, 170],
      [170, 90, 255],
      [255, 190, 80],
    ],
    messageColor: [255, 248, 236],
  },
};

export const PRESET_LABELS: Record<PresetId, { ko: string; en: string }> = {
  'starlight-cheer': { ko: '별빛 응원', en: 'Starlight cheer' },
  'crowd-wave': { ko: '관중석 웨이브', en: 'Crowd wave' },
  'color-finale': { ko: '컬러 피날레', en: 'Colour finale' },
};
