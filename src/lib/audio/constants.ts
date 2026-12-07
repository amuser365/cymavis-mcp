// Physics constants from the original CymaticWave project
export const PHYSICS = {
  PARTICLE_COUNT: 2000,
  PARTICLE_COUNT_MOBILE: 800,
  VELOCITY_DAMPING: 0.95,
  BOUNCE_DAMPING: -0.7,
  SETTLEMENT_THRESHOLD: 0.15,
  FORCE_MULTIPLIER: 6.0,
  GRADIENT_EPSILON: 2,
  SETTLEMENT_VELOCITY_DAMPING: 0.8,
  SETTLEMENT_INTENSITY_RATE: 0.03,
  SETTLEMENT_ENERGY_RATE: 0.02,
  DECAY_INTENSITY_RATE: 0.01,
  DECAY_ENERGY_RATE: 0.01,
} as const;

export const AUDIO = {
  FFT_SIZE: 2048,
  SMOOTHING_TIME_CONSTANT: 0.8,
  DEFAULT_FREQUENCY: 440,
  MIN_FREQUENCY: 20,
  MAX_FREQUENCY: 20000,
  MIN_AMPLITUDE: 0,
  MAX_AMPLITUDE: 1,
  SAMPLE_RATE: 44100,
} as const;

// Common frequency presets for educational purposes
export const FREQUENCY_PRESETS = [
  { label: '60 Hz', value: 60, description: 'Low bass' },
  { label: '120 Hz', value: 120, description: 'Bass' },
  { label: '220 Hz', value: 220, description: 'A3 note' },
  { label: '440 Hz', value: 440, description: 'A4 note (Concert pitch)' },
  { label: '528 Hz', value: 528, description: 'Solfeggio frequency (near C5)' },
  { label: '880 Hz', value: 880, description: 'A5 note' },
  { label: '1760 Hz', value: 1760, description: 'A6 note' },
  { label: '3520 Hz', value: 3520, description: 'A7 note' },
  { label: '7040 Hz', value: 7040, description: 'A8 note' },
] as const;

export type TuningMode = 'chladni' | 'grid' | 'polar' | 'harmonic' | 'star' | 'spiral' | 'hexagonal' | 'voronoi' | 'lissajous';
export type { ColorMode } from '@/lib/palettes';
