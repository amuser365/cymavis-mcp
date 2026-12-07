import { DEFAULT_BIRTHDAY_SCORE, scoreDocument, type ScoreRecipe } from './score';
import { NUMEROLOGY_METHOD } from './numerology';

export const SCORE_COLLECTION_ID = 'numbers-into-light-v1';
type Copy = { title: string; note: string; prompt: string; alt: string };
export type ScoreStudy = { kind: 'score-study'; id: string; recipe: ScoreRecipe; en: Copy; ko: Copy };
const recipe = (digits: string, family: ScoreRecipe['visual']['family'], theme: ScoreRecipe['theme']): ScoreRecipe => ({
  ...DEFAULT_BIRTHDAY_SCORE,
  source: { kind: 'birthday', digits, method: NUMEROLOGY_METHOD },
  theme,
  visual: { ...DEFAULT_BIRTHDAY_SCORE.visual, family },
});
// Public fictional examples only. Published IDs keep their drawing settings.
export const SCORE_STUDIES: readonly ScoreStudy[] = [
  {
    kind: 'score-study',
    id: 'number-leap-orbits-v1',
    recipe: recipe('20000229', 'orbits', 'starlight'),
    en: {
      title: 'Leap day orbits',
      note: 'A fictional 29 February 2000 becomes life path 6, layered orbits and a melody with four short breaths. The date is a public example, not a visitor submission.',
      prompt:
        'Keep the date and compare Orbits with Weave. Then try your own birthday and listen to the original digits.',
      alt: 'Gold overlapping orbits drawn from a fictional leap-day birthday',
    },
    ko: {
      title: '윤일의 궤도',
      note: '가상 생일 2000년 2월 29일을 생명수 6의 겹친 궤도와 네 번의 짧은 숨이 있는 멜로디로 옮겼습니다. 방문자가 제출한 생일이 아닌 공개 예제입니다.',
      prompt:
        '생일을 유지하고 궤도와 직조를 비교해 보세요. 그다음 내 생일의 원문 숫자가 어떤 음으로 들리는지 들어 보세요.',
      alt: '가상 윤일 생일에서 만든 금빛의 겹친 궤도',
    },
  },
  {
    kind: 'score-study',
    id: 'number-june-breath-v1',
    recipe: recipe('20000603', 'weave', 'lagoon'),
    en: {
      title: 'A breath in June',
      note: 'The public example 3 June 2000 reduces to 11 / 2. Five zeros become quarter-beat breaths between three sounding digits, while two curve frequencies weave a teal pattern.',
      prompt: 'Compare a quarter-beat breath with a full-beat rest. The digits stay the same, but the rhythm changes.',
      alt: 'Teal interwoven curves from a fictional June birthday with short zero rests',
    },
    ko: {
      title: '6월의 짧은 숨',
      note: '공개 예제 2000년 6월 3일은 11 / 2로 환원됩니다. 다섯 개의 0은 세 음 사이의 ¼박 숨이 되고, 두 곡선 주기가 청록색 무늬를 엮습니다.',
      prompt: '¼박 숨과 한 박 쉼표를 비교해 보세요. 원문 숫자는 같아도 리듬이 달라집니다.',
      alt: '0의 짧은 쉼을 담은 가상 6월 생일의 청록색 직조 곡선',
    },
  },
  {
    kind: 'score-study',
    id: 'number-eight-petals-v1',
    recipe: recipe('19860929', 'petals', 'copper'),
    en: {
      title: 'Petals from eight',
      note: 'A fictional 29 September 1986 reduces through 44 to 8. Eight broad petals carry smaller changes from the ordered digits; the melody still reads all eight original slots.',
      prompt: 'Adjust Source detail, then try three-direction harmony. Visual copies add no extra notes.',
      alt: 'Warm copper petals with source-digit ripples around an eightfold motif',
    },
    ko: {
      title: '여덟의 꽃잎',
      note: '가상 생일 1986년 9월 29일은 44를 거쳐 8이 됩니다. 큰 꽃잎 여덟 개에 원문 순서의 잔물결이 남고, 멜로디는 원래 여덟 칸을 읽습니다.',
      prompt: '원문 숫자의 개성을 조율하고 3방향 회전 조화를 더해 보세요. 시각 복제는 음을 추가하지 않습니다.',
      alt: '원문 숫자의 잔물결이 남은 따뜻한 구리빛 여덟 꽃잎',
    },
  },
];
export function scoreStudyAsset(study: ScoreStudy, locale: 'en' | 'ko', extension: 'webp' | 'settings.json') {
  return `/showcase-assets/${SCORE_COLLECTION_ID}/${study.id}.${locale}.${extension}`;
}
export function scoreStudyUrl(study: ScoreStudy, locale: 'en' | 'ko', remix = false) {
  return `${locale === 'ko' ? '/ko' : ''}/data-score?study=${study.id}&intent=${remix ? 'remix' : 'view'}`;
}
export function scoreStudyDocument(study: ScoreStudy, remix = false) {
  const original = study.recipe;
  return scoreDocument(
    remix
      ? { ...original, visual: { ...original.visual, family: original.visual.family === 'weave' ? 'orbits' : 'weave' } }
      : original,
  );
}
export function readScoreStudyEntry(q: URLSearchParams) {
  if (!q.has('study') && !q.has('intent')) return null;
  const study = SCORE_STUDIES.find((s) => s.id === q.get('study'));
  if (
    !study ||
    q.getAll('study').length !== 1 ||
    q.getAll('intent').length !== 1 ||
    !['view', 'remix'].includes(q.get('intent') || '') ||
    [...q.keys()].some((k) => !['study', 'intent'].includes(k))
  )
    throw new Error('study');
  return { study, remix: q.get('intent') === 'remix' };
}
