/** Sound Orbit centre-frequency range. Presets stay as quick picks; any whole Hz inside the range is allowed. */
export const ORBIT_FREQUENCY_MIN = 174;
export const ORBIT_FREQUENCY_MAX = 963;
export const ORBIT_FREQUENCY_PRESETS = [432, 528, 741] as const;

export function clampOrbitFrequency(value: unknown, fallback = 528) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.round(Math.min(ORBIT_FREQUENCY_MAX, Math.max(ORBIT_FREQUENCY_MIN, number)));
}
