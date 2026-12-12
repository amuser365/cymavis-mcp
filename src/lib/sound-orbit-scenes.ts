import { SOUNDSCAPE_IDS, type SoundscapeId } from './audio/comfortable-tone';

/**
 * Sound Orbit has its own scene list. The audio engine's soundscapes are shared with Meditate and
 * Audio Lab, so Orbit-only scenes must not be added there.
 */
export const ORBIT_SCENE_IDS = [...SOUNDSCAPE_IDS, 'black-hole', 'tesseract', 'fireworks', 'kaleidoscope', 'real-sky', 'tornado'] as const;

/** Daily picks keep the original eight so past dates still map to the same orbit. */
export const DAILY_ORBIT_SCENE_IDS = [...SOUNDSCAPE_IDS, 'black-hole', 'tesseract', 'fireworks', 'kaleidoscope'] as const;
export type OrbitSceneId = (typeof ORBIT_SCENE_IDS)[number];

export const DEFAULT_ORBIT_SCENE: OrbitSceneId = 'real-sky';
/** Keep legacy IDs/renderers readable for saved artworks, but hide the old synthetic sky. */
export const VISIBLE_ORBIT_SCENE_IDS = [
  DEFAULT_ORBIT_SCENE,
  ...ORBIT_SCENE_IDS.filter((id) => id !== 'night-sky' && id !== DEFAULT_ORBIT_SCENE),
] as const;

/** Upgrade new daily selections without rewriting saved artworks or changing the daily hash. */
export function currentDailyOrbitScene(scene: OrbitSceneId): OrbitSceneId {
  return scene === 'night-sky' ? DEFAULT_ORBIT_SCENE : scene;
}

/** Synthesized ambience that plays until the scene's recording has loaded (or if it fails). */
export const ORBIT_SYNTH_FALLBACK: Record<OrbitSceneId, SoundscapeId> = {
  'night-sky': 'night-sky',
  campfire: 'campfire',
  'deep-space': 'deep-space',
  'deep-sea': 'deep-sea',
  'black-hole': 'deep-space',
  tesseract: 'night-sky',
  fireworks: 'night-sky',
  kaleidoscope: 'deep-space',
  'real-sky': 'night-sky',
  tornado: 'deep-space', // playScene's wind override supplies the Orbit-only synthesized bed.
};

export function isOrbitSceneId(value: unknown): value is OrbitSceneId {
  return typeof value === 'string' && (ORBIT_SCENE_IDS as readonly string[]).includes(value);
}
