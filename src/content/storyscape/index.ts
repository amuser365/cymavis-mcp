import text from './forest-letter.json';
import narration from './narration.json';
import englishNarration from './narration-en.json';
import { storyCues, validateTimeline, type StorySegment } from '@/lib/storyscape/plan';

export type StoryLocale = 'ko' | 'en';
function buildStory(audio: typeof narration | typeof englishNarration) {
  const segments = audio.segments as StorySegment[];
  validateTimeline(audio.duration, segments);
  if (
    segments.length !== text.segments.length ||
    segments.some((segment, index) => segment.scene !== text.segments[index].scene)
  )
    throw new Error('Story text and narration do not match.');
  return {
    ...text,
    textSegments: text.segments,
    engineVersion: 'storyscape-1',
    narration: audio,
    segments,
    cues: storyCues(segments),
  };
}
const STORIES = { ko: buildStory(narration), en: buildStory(englishNarration) };
export const storyForLocale = (locale: StoryLocale) => STORIES[locale];
export type Story = ReturnType<typeof storyForLocale>;
