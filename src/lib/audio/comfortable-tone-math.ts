export const PROTOTYPE_FREQUENCIES = [432, 528, 741] as const;
export const SCENE_SECONDS = 60;

export function foldToAnchor(frequency: number) {
  let anchor = Math.max(1, frequency);
  while (anchor > 330) anchor /= 2;
  while (anchor < 110) anchor *= 2;
  return anchor;
}

export function referenceGainFor(frequency: number) {
  if (frequency >= 900) return 0.12;
  if (frequency >= 700) return 0.15;
  if (frequency >= 500) return 0.18;
  return 0.21;
}

export function targetMarkerGain(frequency: number) {
  if (frequency >= 900) return 0.04;
  if (frequency >= 700) return 0.055;
  if (frequency >= 500) return 0.075;
  return 0.1;
}
