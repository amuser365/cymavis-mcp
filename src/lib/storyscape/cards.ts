import type { StoryCue, StorySegment } from './plan';

export type CardLocale = 'ko' | 'en';
export interface CardStory {
  id: string;
  seed: number;
  title: Record<CardLocale, string>;
  textSegments: Record<CardLocale, string>[];
  segments: StorySegment[];
  cues: StoryCue[];
}
export const CARD_SIZE = { width: 1080, height: 1350 };
export const CARD_LABELS = {
  ko: ['짧은 이야기 한 편', '숲의 입구', '작은 불빛', '열린 밤하늘', '이야기의 여운'],
  en: ['A SHORT STORY', 'THE FOREST', 'A SMALL LIGHT', 'THE OPEN SKY', 'AFTER THE STORY'],
};

// Author-selected lines, rather than an automatic or model-generated summary.
export function storyCards(story: CardStory, locale: CardLocale) {
  const selected = [null, 0, 3, 7, 8] as const;
  const path = locale === 'ko' ? '/ko/story-lab' : '/story-lab';
  return selected.map((segment, index) => {
    const time = segment === null ? 8 : story.segments[segment].at + 3.5;
    return {
      index,
      time,
      label: CARD_LABELS[locale][index],
      text: segment === null ? story.title[locale] : story.textSegments[segment][locale],
      url: `https://cymavis.com${path}`,
      fileName: `storyscape-${story.id}-${locale}-${String(index + 1).padStart(2, '0')}.png`,
    };
  });
}

// Whole English words stay together; long words and Korean text can break by character.
export function wrapCardText(text: string, measure: (text: string) => number, maxWidth: number) {
  const tokens = text.match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*|\s+|[^A-Za-z0-9\s]/gu) ?? [];
  const lines: string[] = [];
  let line = '';
  const append = (token: string) => {
    if (line && measure(line + token) > maxWidth) {
      lines.push(line.trimEnd());
      line = token.trimStart();
    } else line += line ? token : token.trimStart();
  };
  for (const token of tokens) {
    if (measure(token) > maxWidth) for (const character of token) append(character);
    else append(token);
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}
