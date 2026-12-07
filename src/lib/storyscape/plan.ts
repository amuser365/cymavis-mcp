export const STORY_SCENES = ['forest', 'campfire', 'night-sky'] as const;
export type StoryScene = (typeof STORY_SCENES)[number];
export interface StoryCue {
  at: number;
  scene: StoryScene;
}
export interface StorySegment extends StoryCue {
  end: number;
}

export function validateTimeline(duration: number, segments: readonly StorySegment[]) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 180 || segments.length === 0)
    throw new Error('Invalid story duration.');
  let previousEnd = 0;
  for (const segment of segments) {
    if (
      !STORY_SCENES.includes(segment.scene) ||
      !Number.isFinite(segment.at) ||
      !Number.isFinite(segment.end) ||
      segment.at < previousEnd ||
      segment.end <= segment.at ||
      segment.end > duration
    )
      throw new Error('Invalid story segment.');
    previousEnd = segment.end;
  }
}

export function storyCues(segments: readonly StorySegment[]): StoryCue[] {
  return segments
    .filter((segment, index) => index === 0 || segment.scene !== segments[index - 1].scene)
    .map((segment, index) => ({ at: index === 0 ? 0 : segment.at, scene: segment.scene }));
}

export function storyFrame(cues: readonly StoryCue[], time: number, transition = 3) {
  const seconds = Number.isFinite(time) ? Math.max(0, time) : 0;
  let index = 0;
  for (let i = 1; i < cues.length; i++) if (seconds >= cues[i].at) index = i;
  const progress = index === 0 ? 1 : Math.min(1, (seconds - cues[index].at) / Math.max(0.001, transition));
  return {
    index,
    scene: cues[index].scene,
    previous: cues[Math.max(0, index - 1)].scene,
    mix: progress * progress * (3 - 2 * progress),
  };
}

export function subtitleIndex(segments: readonly StorySegment[], time: number) {
  return segments.findIndex((segment) => time >= segment.at && time <= segment.end + 0.65);
}

export function storyTime(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}
