// Rock Balancing — RB5 S3: the thin rings that show the "Sound of balance" phrase on the canvas.
// Pure timing only: given the phrases that are sounding and how far into each one the audio clock is,
// which stones ring now, how loud (0..1) and how far the ring has spread (0..1). Drawing is in
// drawStones.ts; the audio clock comes from RockSoundEngine.resonanceVisual().
//
// The ring follows the same envelope as the voice's fundamental (resonance-synth.ts): a 30 ms attack,
// then a fall of 60 dB over decayS. It is a picture of the sound we play, not of any real vibration.

import type { ResonanceDescriptor } from './resonance';
import { ATTACK_S, TAU_PER_DECAY } from './resonance-synth';

/** At most this many rings at once (RB5 S0 §2.3, the same cap as voices in a group). */
export const MAX_RINGS = 8;
/** A ring below this level is not drawn. */
export const RING_FLOOR = 0.02;
/** The spread reaches ~95 % at this share of the voice's decay. */
const SPREAD_SHARE = 0.6;

/** One phrase on the audio clock, as the engine reports it. */
export interface RingSource {
  descriptor: ResonanceDescriptor;
  /** Seconds since the phrase's t0 on the audio clock (negative = not started yet). */
  elapsedS: number;
  /** 0..1 fader level of the playback (1, or falling during a stop fade). */
  level: number;
}

export interface RingCue {
  objectId: string;
  /** Seconds since this voice's onset. */
  ageS: number;
  /** 0..1: brightness, the voice's envelope (eased so the tail stays visible) × playback level. */
  level: number;
  /** 0..1: how far the ring has travelled out from the stone (eased, never shrinks). */
  spread: number;
}

/** The fundamental's envelope at `age` seconds after onset, 0..1 (exactly what the synth schedules). */
export function envelopeAt(ageS: number, decayS: number): number {
  if (!(ageS >= 0) || !(decayS > 0)) return 0;
  if (ageS < ATTACK_S) return ageS / ATTACK_S;
  if (ageS > ATTACK_S + decayS) return 0;
  return Math.exp(-(ageS - ATTACK_S) / (decayS * TAU_PER_DECAY));
}

/**
 * The rings to draw now: one per voice that is sounding, newest first, at most MAX_RINGS.
 * Pure: the same sources give the same cues.
 */
export function ringsAt(sources: readonly RingSource[]): RingCue[] {
  const all: RingCue[] = [];
  for (const src of sources) {
    const level = Math.max(0, Math.min(1, Number.isFinite(src.level) ? src.level : 0));
    if (level <= 0 || !Number.isFinite(src.elapsedS)) continue;
    for (const v of src.descriptor.voices) {
      const age = src.elapsedS - v.onsetS;
      const env = envelopeAt(age, v.decayS);
      // A square root keeps the ring readable while the sound tails off (−60 dB would be invisible too soon).
      const shown = Math.sqrt(env) * level;
      if (shown < RING_FLOOR) continue;
      const spread = 1 - Math.exp(-(3 * age) / (v.decayS * SPREAD_SHARE));
      all.push({ objectId: v.objectId, ageS: age, level: shown, spread: Math.max(0, Math.min(1, spread)) });
    }
  }
  // Newest onset first (the smallest age), then id, so the cap keeps the voices just struck.
  all.sort((a, b) => a.ageS - b.ageS || (a.objectId < b.objectId ? -1 : a.objectId > b.objectId ? 1 : 0));
  return all.slice(0, MAX_RINGS);
}

/** The visitor's choice to show the rings (the effect can be turned off; RB5 S0 §2.3). Default on. */
export const RINGS_KEY = 'rock-balancing.resonance-rings.v1';

export function readRingsOn(): boolean {
  try { return typeof localStorage === 'undefined' || localStorage.getItem(RINGS_KEY) !== 'off'; } catch { return true; }
}

export function writeRingsOn(on: boolean) {
  try { localStorage.setItem(RINGS_KEY, on ? 'on' : 'off'); } catch { /* private mode: the choice lasts this visit */ }
}
