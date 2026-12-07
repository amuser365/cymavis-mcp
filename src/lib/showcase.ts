import {
  ArtworkError,
  artworkFromQuery,
  artworkQuery,
  createLineupArtwork,
  parseArtwork,
  type ArtworkRecipe,
} from './artwork-recipe';
import { DEFAULT_LINEUP, lineupModel, type LineupRecipe } from './interlock-lineup';
import { STUDIO_STUDIES, studioStudyAsset, type StudioStudy } from './studio-studies';
import { SCORE_STUDIES, scoreStudyAsset, type ScoreStudy } from './data-score/studies';

export type ShowcaseLocale = 'en' | 'ko';
export const EXHIBITION_ID = 'between-meetings-v1';
export const SHOWCASE_UPDATED = '2026-12-04';
type Copy = { title: string; note: string; prompt: string; alt: string };
export interface ShowcaseWork {
  id: string;
  params: LineupRecipe;
  offset: number;
  en: Copy;
  ko: Copy;
}
// Published identities are immutable. A changed drawing gets a new work ID and keeps its old source available.
export const SHOWCASE_WORKS: readonly ShowcaseWork[] = [
  {
    id: 'lineup-first-light-v1',
    params: { ...DEFAULT_LINEUP, seed: 365, trail: 0.6 },
    offset: 0.012,
    en: {
      title: 'First light',
      note: 'Twelve different speeds almost gather into one ray. A small distance from the meeting opens a fan of lines.',
      prompt: 'Move the position slightly, then change the number of dots. How quickly does a single ray unfold?',
      alt: 'Twelve dots unfolding into a narrow fan just after an alignment',
    },
    ko: {
      title: '첫 빛',
      note: '서로 다른 속도의 점 열둘이 한 줄에서 조금씩 벌어집니다. 같은 방향으로 만난 직후, 선이 부채처럼 펼쳐지는 순간입니다.',
      prompt: '시점을 조금 움직인 뒤 점 개수를 바꿔 보세요. 한 줄이 얼마나 빨리 펼쳐지나요?',
      alt: '정렬 직후 좁은 부채꼴로 펼쳐지는 열두 점과 연결선',
    },
  },
  {
    id: 'lineup-counterpoint-v1',
    params: { ...DEFAULT_LINEUP, seed: 7821, family: 'counter', count: 16, layout: 'outer', trail: 0.4 },
    offset: 0.071,
    en: {
      title: 'Counterpoint',
      note: 'Neighbours turn in opposite directions. Their connecting line folds across the centre, while the outer dots stay far apart.',
      prompt:
        'Compare counter-rotation with consecutive speeds at the same position. Keep the sound off first, then listen to the inner three dots.',
      alt: 'Sixteen counter-rotating dots making crossed lines across a circular field',
    },
    ko: {
      title: '서로 다른 방향',
      note: '이웃한 점이 반대 방향으로 돕니다. 바깥 점들이 멀리 떨어진 사이, 연결선은 중심을 가로지르며 접힙니다.',
      prompt:
        '같은 시점에서 엇갈린 회전과 연속 정수를 비교해 보세요. 먼저 눈으로 보고, 소리를 켜 안쪽 세 점의 박자도 들어 보세요.',
      alt: '원 안에서 서로 교차하는 연결선을 만드는 열여섯 점',
    },
  },
  {
    id: 'lineup-odd-compass-v1',
    params: {
      ...DEFAULT_LINEUP,
      seed: 2048,
      family: 'odd',
      count: 9,
      connection: 'spokes',
      layout: 'inner',
      trail: 0.3,
    },
    offset: 0.125,
    en: {
      title: 'Odd compass',
      note: 'Odd-numbered speeds spread spokes around the centre. They meet twice in a full cycle; a meeting is a direction, not a permanent resting place.',
      prompt:
        'Switch from spokes to radius-order lines. The dots keep their motion, but the way you read their relationships changes.',
      alt: 'Nine odd-speed dots connected to the centre by radial spokes',
    },
    ko: {
      title: '홀수의 나침반',
      note: '홀수 속도의 점들이 중심에서 뻗은 선을 나눕니다. 한 주기에 두 번 만나지만, 만남은 잠시 같은 방향을 보는 순간입니다.',
      prompt: '중심 연결을 반지름 순서 연결로 바꿔 보세요. 점의 운동이 같아도 관계를 읽는 모양은 달라집니다.',
      alt: '중심에서 뻗는 선으로 연결한 홀수 속도의 아홉 점',
    },
  },
  {
    id: 'lineup-woven-time-v1',
    params: { ...DEFAULT_LINEUP, seed: 4521, family: 'stepped', count: 18, trail: 0.7 },
    offset: 0.093,
    en: {
      title: 'Woven time',
      note: 'A skipped integer after every third dot interrupts the regular sequence. Eighteen moving points weave a frame that exists only at this position.',
      prompt:
        'Shorten the trails to separate the structure from its recent motion. Then compare a slower playback without changing the saved position.',
      alt: 'Eighteen stepped-speed dots weaving a dense angular pattern with curved trails',
    },
    ko: {
      title: '시간을 엮다',
      note: '세 점마다 속도의 정수를 하나 건너뜁니다. 열여덟 점의 연결선과 잔상이 겹쳐, 이 시점에만 있는 틀을 엮습니다.',
      prompt: '잔상을 줄여 선의 구조와 지나온 움직임을 나눠 보세요. 같은 시점을 유지한 채 재생 속도도 낮춰 보세요.',
      alt: '연결선과 굽은 잔상이 촘촘한 도형을 엮는 열여덟 점',
    },
  },
  {
    id: 'lineup-quiet-orbits-v1',
    params: { ...DEFAULT_LINEUP, seed: 17, count: 8, connection: 'none', layout: 'outer', trail: 0.9, speed: -1 },
    offset: 0.163,
    en: {
      title: 'Quiet orbits',
      note: 'Without connecting lines, eight dots leave separate arcs. The longer trails suggest where each point has travelled without making the paths accumulate forever.',
      prompt:
        'Bring the radius spacing inward, or restore the connecting lines. Decide how much of the motion you want the image to remember.',
      alt: 'Eight separate coloured arcs on a dark field without connecting lines',
    },
    ko: {
      title: '조용한 궤도',
      note: '연결선을 걷어내면 여덟 점의 원호가 남습니다. 긴 잔상은 지나온 길을 보여 주지만, 흔적이 끝없이 쌓이지는 않습니다.',
      prompt: '반지름 간격을 안쪽으로 모으거나 연결선을 되돌려 보세요. 움직임을 얼마나 남길지 직접 정해 보세요.',
      alt: '연결선 없이 어두운 바탕 위에 따로 남은 여덟 색 원호',
    },
  },
  {
    id: 'lineup-before-we-meet-v1',
    params: { ...DEFAULT_LINEUP, seed: 991, family: 'counter', count: 20, layout: 'inner', trail: 0.5 },
    offset: -0.018,
    en: {
      title: 'Before we meet',
      note: 'Twenty dots approach a shared direction from both sides. The dense centre opens into longer outer lines just before the meeting.',
      prompt: 'Press Play to cross the meeting, then pause at your own moment. Save that frame as a new work.',
      alt: 'Twenty dots approaching an alignment from opposite directions with a dense centre',
    },
    ko: {
      title: '만나기 직전',
      note: '스무 점이 양쪽에서 같은 방향을 향해 다가옵니다. 만나기 직전, 촘촘한 중심에서 바깥쪽 긴 선들이 열립니다.',
      prompt: '재생을 눌러 만남을 지나간 뒤, 마음에 드는 순간에 멈춰 보세요. 그 시점을 새 작품으로 보관해 보세요.',
      alt: '중심에 모이고 바깥으로 벌어지며 정렬에 다가가는 스무 점',
    },
  },
];

export function findShowcaseWork(id: string | undefined | null) {
  return SHOWCASE_WORKS.find((work) => work.id === id);
}
export function showcaseArtwork(work: ShowcaseWork, locale: ShowcaseLocale): ArtworkRecipe {
  return parseArtwork({
    ...createLineupArtwork(work.params, lineupModel(work.params).goal + work.offset, { locale }),
    id: work.id,
    title: work[locale].title,
  });
}
export function showcaseSource(artwork: Pick<ArtworkRecipe, 'id' | 'parentId'>) {
  return findShowcaseWork(artwork.parentId) || findShowcaseWork(artwork.id);
}
export function remixArtwork(artwork: ArtworkRecipe, seed: number): ArtworkRecipe {
  const original = parseArtwork(artwork),
    source = showcaseSource(original);
  const parentId = source?.id || original.id || original.parentId;
  return parseArtwork({
    ...createLineupArtwork(
      { ...original.params, seed, count: original.params.count === 24 ? 23 : original.params.count + 1 },
      original.timeline.phase,
      original.render,
    ),
    ...(parentId ? { parentId } : {}),
  });
}
export function showcaseStudioUrl(work: ShowcaseWork, locale: ShowcaseLocale, remix = false) {
  return `${locale === 'ko' ? '/ko' : ''}/interlock?scene=lineup&work=${work.id}&intent=${remix ? 'remix' : 'view'}`;
}
export function artworkShareQuery(artwork: ArtworkRecipe) {
  const q = new URLSearchParams(artworkQuery(artwork)),
    source = showcaseSource(artwork);
  if (source) q.set('origin', source.id); // Only a public curated reference; never private IDs or titles.
  return q.toString();
}
export function readShowcaseEntry(
  q: URLSearchParams,
  locale: ShowcaseLocale,
): { artwork: ArtworkRecipe; remix: boolean } | null {
  if (q.has('work')) {
    const work = findShowcaseWork(q.get('work'));
    if (
      !work ||
      q.get('scene') !== 'lineup' ||
      !['view', 'remix'].includes(q.get('intent') || '') ||
      [
        'av',
        'origin',
        'seed',
        'count',
        'family',
        'connection',
        'layout',
        'trail',
        'speed',
        'phase',
        'width',
        'height',
        'lang',
        'motion',
        'v',
      ].some((key) => q.has(key))
    )
      throw new ArtworkError('Invalid exhibition entry.');
    return { artwork: showcaseArtwork(work, locale), remix: q.get('intent') === 'remix' };
  }
  if (q.has('origin') || q.has('intent')) {
    const source = findShowcaseWork(q.get('origin'));
    const artwork = artworkFromQuery(q);
    if (!source || !artwork || q.has('intent')) throw new ArtworkError('Invalid exhibition source.');
    return { artwork: { ...artwork, parentId: source.id }, remix: false };
  }
  return null;
}
export function showcaseAsset(work: ShowcaseWork, locale: ShowcaseLocale, extension: 'webp' | 'artwork.json') {
  return `/showcase-assets/${EXHIBITION_ID}/${work.id}.${locale}.${extension}`;
}

export type ExhibitWork = ShowcaseWork | StudioStudy | ScoreStudy;
export const EXHIBITION_WORKS: readonly ExhibitWork[] = [...SHOWCASE_WORKS, ...STUDIO_STUDIES, ...SCORE_STUDIES];
export function findExhibitWork(id: string) {
  return EXHIBITION_WORKS.find((work) => work.id === id);
}
export function exhibitPoster(work: ExhibitWork, locale: ShowcaseLocale) {
  if ('kind' in work && work.kind === 'score-study') return scoreStudyAsset(work, locale, 'webp');
  return 'kind' in work ? studioStudyAsset(work, locale, 'webp') : showcaseAsset(work, locale, 'webp');
}
