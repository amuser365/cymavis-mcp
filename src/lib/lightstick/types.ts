import type { FrameSpec } from './frames';

export type PresetId = 'starlight-cheer' | 'crowd-wave' | 'color-finale';
export type MotionMode = 'full' | 'reduced';
export const MESSAGE_EFFECTS = ['steady', 'pulse', 'twinkle', 'sweep'] as const;
export type MessageEffect = (typeof MESSAGE_EFFECTS)[number];

export interface LightDot {
  /** Logical centre and core radius in the frame's units (see FrameSpec). */
  x: number;
  y: number;
  r: number;
  /** Grid cell the message mask is sampled from. */
  col: number;
  row: number;
  /** Position across / down the crowd, 0..1. */
  u: number;
  v: number;
  /** Stable per-dot random numbers in 0..1, from the layout seed and the dot index. */
  a: number;
  b: number;
}

export interface CrowdLayout {
  seed: number;
  /** The output shape; every position is in its logical units, scaled to any canvas when drawn. */
  spec: FrameSpec;
  cols: number;
  rows: number;
  dots: LightDot[];
}

/** Brightness per grid cell, 0..1, row-major (cols × rows). */
export type TextMask = Float32Array;

/**
 * Normalised sound features. Stage 1 renders silence (all zero); later stages fill these
 * from the music file with time-based attack/release, so the renderer never reads an analyser.
 */
export interface AudioFeatures {
  level: number;
  bass: number;
  mid: number;
  high: number;
}

export const SILENCE: AudioFeatures = { level: 0, bass: 0, mid: 0, high: 0 };

export type Rgb = readonly [number, number, number];

export interface LookState {
  preset: PresetId;
  /** Crowd colours; the message uses `messageColor`. */
  palette: readonly Rgb[];
  messageColor: Rgb;
}

/** Everything one frame depends on. Same input, same picture, whatever the canvas size. */
export interface FrameState {
  time: number;
  messageEffect?: MessageEffect;
  look: LookState;
  /** Previous look and how far the crossfade to `look` has gone (1 = done). */
  fromLook?: LookState;
  lookMix?: number;
  mask: TextMask | null;
  fromMask?: TextMask | null;
  maskMix?: number;
  features: AudioFeatures;
  motion: MotionMode;
}
