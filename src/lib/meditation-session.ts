/** Tones offered by /meditate; a ?hz= link must use one of them. */
export const MEDITATION_TONES = [174, 285, 396, 417, 432, 528, 639, 741, 852, 963];

export type BreathingPhase = 'inhale' | 'exhale';

export interface BreathingFrame {
  phase: BreathingPhase;
  progress: number;
  easedProgress: number;
}

export function remainingSessionSeconds(plannedDurationSec: number, elapsedSec: number) {
  if (plannedDurationSec <= 0) return null;
  return Math.max(0, plannedDurationSec - Math.max(0, elapsedSec));
}

export function formatSessionTime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function breathingFrame(
  elapsedSeconds: number,
  inhaleSeconds = 4,
  exhaleSeconds = 6,
): BreathingFrame {
  const inhale = Math.max(0.1, inhaleSeconds);
  const exhale = Math.max(0.1, exhaleSeconds);
  const cycle = inhale + exhale;
  const position = ((Math.max(0, elapsedSeconds) % cycle) + cycle) % cycle;
  const isInhale = position < inhale;
  const progress = isInhale ? position / inhale : 1 - (position - inhale) / exhale;
  return {
    phase: isInhale ? 'inhale' : 'exhale',
    progress,
    easedProgress: 0.5 - Math.cos(Math.PI * progress) / 2,
  };
}
