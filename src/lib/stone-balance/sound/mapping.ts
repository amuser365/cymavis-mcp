// Rock Balancing sound (RB3) — pure rules from a physics reading to a sound decision.
// The numbers are listening-tuned starting values, not acoustics: real rock does not have
// one "stone sound", and nothing here claims a measured resonance.

import type { Material } from '../recipe';

export type SoundMaterial = 'stone' | 'wood';
/** The ground has no gravel yet, so it sounds as packed stone (RB3 addendum: gravel waits). */
export const GROUND: SoundMaterial = 'stone';

export function soundMaterial(m: Material): SoundMaterial {
  return m === 'wood' ? 'wood' : 'stone';
}

export type PairKind = 'stone-stone' | 'stone-wood' | 'wood-wood';

/** Order does not matter: stone×wood and wood×stone pick the same sounds. */
export function pairKind(a: SoundMaterial, b: SoundMaterial): PairKind {
  if (a === b) return a === 'stone' ? 'stone-stone' : 'wood-wood';
  return 'stone-wood';
}

/** Closing speed at which a hit plays at full level (m/s); about a 7 cm drop. */
export const FULL_SPEED = 1.2;

/** 0..1 from closing speed. */
export function intensity(speed: number): number {
  return Math.max(0, Math.min(1, speed / FULL_SPEED));
}

export type Strength = 'soft' | 'medium' | 'hard';
export function strength(speed: number): Strength {
  return speed < 0.3 ? 'soft' : speed < 0.7 ? 'medium' : 'hard';
}

/** gain = base × intensity^0.6 (RB3 §9.2 starting curve). */
export function impactGain(baseGain: number, speed: number): number {
  return baseGain * intensity(speed) ** 0.6;
}

/** Small playback-rate spread so one recording does not repeat exactly (RB3 §9.3). */
export function playbackRate(random: () => number): number {
  return 0.94 + random() * 0.12;
}

/** Left/right from the screen position, kept away from the extremes (RB3 §12). */
export function panFromScreen(screenX: number, width: number): number {
  if (!(width > 0)) return 0;
  const p = (screenX / width) * 2 - 1;
  return Math.max(-1, Math.min(1, p)) * 0.6;
}

/**
 * Suppression (RB3 §10): the same pair cannot ring again within `cooldown` seconds,
 * at most `maxVoices` hits sound at once, and when full only a harder hit replaces the softest.
 */
export class ImpactGate {
  private readonly lastByPair = new Map<string, number>();
  private voices: { end: number; speed: number }[] = [];

  private readonly cooldown: number;
  private readonly maxVoices: number;

  constructor(cooldown = 0.12, maxVoices = 8) {
    this.cooldown = cooldown;
    this.maxVoices = maxVoices;
  }

  admit(pair: string, now: number, speed: number, length: number): boolean {
    const last = this.lastByPair.get(pair);
    if (last !== undefined && now - last < this.cooldown) return false;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= this.maxVoices) {
      let softest = 0;
      for (let i = 1; i < this.voices.length; i += 1) if (this.voices[i].speed < this.voices[softest].speed) softest = i;
      if (this.voices[softest].speed >= speed) return false;
      this.voices.splice(softest, 1);
    }
    this.lastByPair.set(pair, now);
    this.voices.push({ end: now + length, speed });
    return true;
  }

  reset() {
    this.lastByPair.clear();
    this.voices = [];
  }
}

/** Sliding level 0..1 from sliding speed (m/s); full at 0.25 m/s. */
export function slideLevel(speed: number): number {
  return Math.max(0, Math.min(1, speed / 0.25));
}
