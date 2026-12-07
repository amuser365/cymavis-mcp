import { parseRatio } from './ratio-curve';
import { parseSandParams, sandQuery } from './sand-table';
import type { ShowcaseLocale } from './showcase';
import { LIGHTSTICK_FONT_ID } from './lightstick/charset.generated';
import { LIGHTSTICK_ENGINE, lightstickDocument } from './lightstick/settings';

type Copy = { title: string; note: string; prompt: string; alt: string; message?: string };
export interface StudioStudy {
  kind: 'studio-study';
  id: string;
  toolId: 'ratio-visualizer' | 'sand-table' | 'riemann-zeta' | 'lightstick';
  settings: Record<string, string | number>;
  variation: Record<string, string | number>;
  en: Copy;
  ko: Copy;
}
export const STUDIO_COLLECTION_ID = 'ratios-into-paths-v1';
export const STUDIO_STUDIES: readonly StudioStudy[] = [
  {
    kind: 'studio-study',
    id: 'lightstick-christmas-v1',
    toolId: 'lightstick',
    settings: {
      engine: LIGHTSTICK_ENGINE,
      fontId: LIGHTSTICK_FONT_ID,
      preset: 'starlight-cheer',
      aspect: '1:1',
      seed: 43172,
      time: 6,
      speed: 'slow',
      effect: 'twinkle',
      palette: '#236b4b,#c33845,#e0c98a',
      messageColor: '#fff5dc',
    },
    variation: {
      engine: LIGHTSTICK_ENGINE,
      fontId: LIGHTSTICK_FONT_ID,
      preset: 'crowd-wave',
      aspect: '1:1',
      seed: 59117,
      time: 6,
      speed: 'slow',
      effect: 'sweep',
      palette: '#3b74bd,#64cfbd,#c2d6ef',
      messageColor: '#ffffff',
    },
    en: {
      title: 'Christmas in lights',
      message: 'MERRY\nCHRISTMAS',
      note: 'MERRY CHRISTMAS glows above a red, green and warm-gold crowd. An English greeting and a Korean greeting each have their own readable layout.',
      prompt:
        'Write a short greeting for someone, change the colours, or add your own music from this device. Save the image or a short video. No music is included in this study.',
      alt: 'MERRY CHRISTMAS written in warm white lights above a red and green crowd',
    },
    ko: {
      title: '크리스마스의 빛',
      message: '메리\n크리스마스',
      note: '붉은빛·초록빛·따뜻한 금빛 위에 메리 크리스마스 인사가 빛납니다. 한글과 영문 문구는 각각 읽기 좋은 배치로 준비했습니다.',
      prompt:
        '누군가에게 전할 짧은 인사로 바꾸고, 색이나 기기의 음악을 더해 보세요. 이미지나 짧은 영상으로 보관할 수 있습니다. 이 예시에는 음악이 포함되지 않습니다.',
      alt: '붉은빛과 초록빛 관중석 위에 따뜻한 흰빛으로 쓴 메리 크리스마스',
    },
  },
  {
    kind: 'studio-study',
    id: 'lightstick-new-year-v1',
    toolId: 'lightstick',
    settings: {
      engine: LIGHTSTICK_ENGINE,
      fontId: LIGHTSTICK_FONT_ID,
      preset: 'color-finale',
      aspect: '16:9',
      seed: 67291,
      time: 8,
      speed: 'slow',
      effect: 'sweep',
      palette: '#e8b54a,#557bc8,#af83d7',
      messageColor: '#fff3ca',
    },
    variation: {
      engine: LIGHTSTICK_ENGINE,
      fontId: LIGHTSTICK_FONT_ID,
      preset: 'starlight-cheer',
      aspect: '16:9',
      seed: 92421,
      time: 8,
      speed: 'slow',
      effect: 'pulse',
      palette: '#2e7a7e,#51a8b5,#9ddfc9',
      messageColor: '#ffffff',
    },
    en: {
      title: 'First light of the year',
      message: 'HAPPY\nNEW YEAR',
      note: 'HAPPY NEW YEAR in a wide field of gold, blue and violet lights. There is no fixed year, so you can reuse the greeting or add your own.',
      prompt:
        'Keep the greeting, add a year, or write a wish for the person receiving it. A wider frame gives longer messages room to breathe.',
      alt: 'HAPPY NEW YEAR glowing across a wide gold, blue and violet field of lights',
    },
    ko: {
      title: '새해의 첫 빛',
      message: '새해 복 많이\n받으세요',
      note: '금빛·푸른빛·보랏빛 위로 새해 복 많이 받으세요 인사를 전합니다. 긴 한글 인사를 위해 가로 화면을 골랐고, 특정 연도는 넣지 않았습니다.',
      prompt:
        '받는 사람에게 전할 소망이나 연도를 더해 보세요. 긴 문구는 두 줄로 나누거나 가로 화면을 활용하면 읽기 좋습니다.',
      alt: '금빛과 푸른빛이 어우러진 가로 관중석에 빛나는 새해 복 많이 받으세요 문구',
    },
  },
  {
    kind: 'studio-study',
    id: 'zeta-beside-origin-v1',
    toolId: 'riemann-zeta',
    settings: { scene: 'curve', t: 49.8, sigma: 0.5, color: 'cyan', speed: 2 },
    variation: { scene: 'curve', t: 49.8, sigma: 0.65, color: 'gold', speed: 2 },
    en: {
      title: 'Beside the origin',
      note: 'On σ = ½, the zeta curve draws a series of loops and returns close to the origin at this position. The image keeps the path up to t = 49.8.',
      prompt:
        'Keep t fixed and move σ to 0.65. Watch how the path changes around the origin, then listen to its distance as a tone.',
      alt: 'A cyan zeta curve on the critical line, ending close to the origin after several loops',
    },
    ko: {
      title: '원점 곁에서',
      note: 'σ = ½ 위에서 제타 곡선이 여러 고리를 그린 뒤 원점 가까이 돌아온 순간입니다. t = 49.8까지의 길을 한 장에 담았습니다.',
      prompt:
        't를 고정하고 σ를 0.65로 옮겨 보세요. 원점 둘레의 길이 어떻게 달라지는지 본 뒤, 거리를 음높이로도 들어 보세요.',
      alt: '여러 고리를 그린 뒤 원점 가까이에 멈춘 임계선 위의 청록색 제타 곡선',
    },
  },
  {
    kind: 'studio-study',
    id: 'zeta-shifted-line-v1',
    toolId: 'riemann-zeta',
    settings: { scene: 'curve', t: 75, sigma: 0.7, color: 'gold', speed: 2 },
    variation: { scene: 'curve', t: 75, sigma: 0.5, color: 'cyan', speed: 2 },
    en: {
      title: 'Shift the line',
      note: 'Move the real part to σ = 0.70 and follow the curve to t = 75. The loops shift around the marked origin as a different path emerges.',
      prompt:
        'Return σ to ½ at the same t, or choose an earlier position. Compare both shapes without letting playback move your viewpoint.',
      alt: 'A gold zeta curve at sigma 0.70 with layered loops around the marked origin',
    },
    ko: {
      title: '선을 옮기면',
      note: '실수부를 σ = 0.70으로 옮기고 t = 75까지 따라갔습니다. 고리가 원점 둘레에서 자리를 바꾸며 또 다른 길을 만듭니다.',
      prompt: '같은 t에서 σ를 ½로 되돌리거나 더 이른 시점을 골라 보세요. 재생을 멈춘 채 두 모양을 비교할 수 있습니다.',
      alt: 'σ 0.70에서 원점 표시 둘레에 여러 고리를 겹쳐 그린 금빛 제타 곡선',
    },
  },
  {
    kind: 'studio-study',
    id: 'ratio-fifteen-petals-v1',
    toolId: 'ratio-visualizer',
    settings: { k: '22-7', color: 'cyan', speed: 0.5, turns: 7 },
    variation: { k: '355-113', color: 'gold', speed: 0.5, turns: 113 },
    en: {
      title: 'Fifteen petals',
      note: 'The ratio 22 : 7 closes after seven turns with fifteen-fold symmetry. Two turning circles leave a single repeated line.',
      prompt:
        'Compare 22 : 7 with 355 : 113. A closer approximation to π changes the density of the drawing, not just its colour.',
      alt: 'A cyan fifteen-fold ratio curve on a dark background',
    },
    ko: {
      title: '열다섯 꽃잎',
      note: '22 : 7 비율은 일곱 바퀴 뒤 닫히며 열다섯 겹 대칭을 만듭니다. 두 원의 회전이 하나의 반복되는 선으로 남습니다.',
      prompt: '22 : 7과 355 : 113을 비교해 보세요. π에 가까운 비율은 색뿐 아니라 선의 촘촘함을 바꿉니다.',
      alt: '어두운 바탕에 청록색 선으로 그린 열다섯 겹 대칭 곡선',
    },
  },
  {
    kind: 'studio-study',
    id: 'ratio-unfinished-gold-v1',
    toolId: 'ratio-visualizer',
    settings: { k: 'phi', color: 'gold', speed: 0.3, turns: 34 },
    variation: { k: 'sqrt2', color: 'cyan', speed: 0.3, turns: 29 },
    en: {
      title: 'Unfinished gold',
      note: 'Thirty-four turns of the golden ratio gather into a fine mesh. The picture stops here; the irrational ratio itself never closes.',
      prompt:
        'Trade the golden ratio for √2, or continue drawing. Decide when an unfinished path becomes your finished picture.',
      alt: 'A fine gold mesh drawn by two circles turning at the golden ratio',
    },
    ko: {
      title: '끝나지 않은 금빛',
      note: '황금비로 서른네 바퀴를 돌면 가느다란 망이 생깁니다. 그림은 여기서 멈췄지만 무리수 비율 자체는 끝내 닫히지 않습니다.',
      prompt:
        '황금비를 √2로 바꾸거나 선을 더 그려 보세요. 끝나지 않는 길의 어느 순간을 나의 완성으로 삼을지 정해 보세요.',
      alt: '황금비 회전으로 그린 가느다란 금빛 곡선의 망',
    },
  },
  {
    kind: 'studio-study',
    id: 'sand-ten-ripples-v1',
    toolId: 'sand-table',
    settings: { p: 'ripple', hz: 440, rings: 16, depth: 0.35 },
    variation: { p: 'ripple', hz: 528, rings: 20, depth: 0.45 },
    en: {
      title: 'Ten ripples',
      note: 'A 440 Hz tone becomes ten lobes per ring through the studio’s artistic mapping. A ball carves the path, covering older marks as it passes.',
      prompt:
        'Try 528 Hz, fewer rings or deeper waves. Download the .thr path if you want to explore it on a compatible sand table.',
      alt: 'A simulated sand table with ten-lobed ripples carved around its centre',
    },
    ko: {
      title: '열 갈래 물결',
      note: '440Hz를 스튜디오의 예술적 대응으로 바꾸면 한 바퀴에 물결 열 개가 생깁니다. 공은 앞선 자국을 덮으며 길을 팝니다.',
      prompt:
        '528Hz, 더 적은 바퀴 수, 더 깊은 물결을 시험해 보세요. 호환 샌드 테이블이 있다면 .thr 경로도 내려받을 수 있습니다.',
      alt: '열 갈래 물결을 중심 둘레에 새긴 가상 샌드 테이블',
    },
  },
  {
    kind: 'studio-study',
    id: 'sand-drifting-rose-v1',
    toolId: 'sand-table',
    settings: { p: 'rose', petals: 7, twist: 0.04 },
    variation: { p: 'rose', petals: 11, twist: 0.08 },
    en: {
      title: 'Drifting rose',
      note: 'Seven petals drift as the track moves outwards. The sand preview shows the grooves that survive, rather than every line drawn at once.',
      prompt: 'Change the petal count and drift together. See when a flower becomes a woven surface.',
      alt: 'A seven-petal rose path with a gentle outward drift in simulated sand',
    },
    ko: {
      title: '흘러가는 장미',
      note: '길이 바깥으로 나아가며 일곱 꽃잎이 조금씩 틀어집니다. 모래 미리보기는 모든 선이 아니라 마지막에 남은 홈을 보여 줍니다.',
      prompt: '꽃잎 수와 틀어짐을 함께 바꿔 보세요. 꽃이 어느 순간 엮인 표면처럼 보이는지 살펴보세요.',
      alt: '조금씩 바깥으로 틀어지는 일곱 꽃잎의 가상 모래 경로',
    },
  },
];
export function findStudioStudy(id: string | null | undefined) {
  return STUDIO_STUDIES.find((work) => work.id === id);
}
export function studioSource(q: URLSearchParams, toolId: StudioStudy['toolId']) {
  const study = findStudioStudy(q.get('study_origin'));
  if (toolId === 'riemann-zeta' && q.has('scene') && q.get('scene') !== 'curve') return null;
  return study?.toolId === toolId ? study : null;
}
export function studyQuery(settings: Record<string, string | number>, sourceId: string) {
  const q = new URLSearchParams(Object.entries(settings).map(([key, value]) => [key, String(value)]));
  const source = findStudioStudy(sourceId);
  if (!source) throw new Error('Unknown studio source');
  if (source.toolId === 'lightstick') throw new Error('Lightstick messages use local JSON, not query settings.');
  q.set('study_origin', source.id);
  return q.toString();
}
export function studioStudyUrl(work: StudioStudy, locale: ShowcaseLocale, remix = false) {
  if (work.toolId === 'lightstick')
    return `${locale === 'ko' ? '/ko' : ''}/lightstick?study_origin=${work.id}&variant=${remix ? 'remix' : 'original'}`;
  return `${locale === 'ko' ? '/ko' : ''}/${work.toolId}?${studyQuery(remix ? work.variation : work.settings, work.id)}`;
}
export function studioStudyAsset(
  work: StudioStudy,
  locale: ShowcaseLocale,
  extension: 'webp' | 'settings.json' | 'thr',
) {
  return `/showcase-assets/${STUDIO_COLLECTION_ID}/${work.id}.${locale}.${extension}`;
}
export function studyParameters(work: StudioStudy, locale: ShowcaseLocale, remix = false) {
  const settings = remix ? work.variation : work.settings;
  return work.toolId === 'lightstick' ? { ...settings, message: work[locale].message || '' } : { ...settings };
}
export function studioSettings(work: StudioStudy, locale: ShowcaseLocale, settings = studyParameters(work, locale)) {
  if (work.toolId === 'lightstick') return lightstickDocument(settings, locale, work.id);
  return {
    format: 'cymavis-studio-settings-v1',
    toolId: work.toolId,
    sourceId: work.id,
    locale,
    settings,
    reopenUrl: `https://cymavis.com${locale === 'ko' ? '/ko' : ''}/${work.toolId}?${studyQuery(settings, work.id)}`,
    reproduction:
      work.toolId === 'sand-table'
        ? 'Track settings and ordered points, not lighting or a pixel-identical sand surface.'
        : work.toolId === 'riemann-zeta'
          ? 'Complex-plane curve settings (sigma, t, palette and playback speed), not exact pixels or recorded sound.'
          : 'Ratio, palette and number of turns, not a pixel-identical frame.',
    mcp:
      work.toolId === 'sand-table'
        ? { tool: 'sand_track', arguments: sandMcpArgs(settings) }
        : { generatesPng: false, method: 'Open reopenUrl in the browser and export PNG.' },
  };
}
export function sandMcpArgs(settings: Record<string, string | number>) {
  const p = parseSandParams(
    new URLSearchParams(Object.entries(settings).map(([key, value]) => [key, String(value)])).toString(),
  );
  const { p: pattern, ...rest } = Object.fromEntries(new URLSearchParams(sandQuery(p)));
  return {
    pattern,
    ...Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, key === 'k' ? value : Number(value)])),
  };
}
export function ratioSettings(q: URLSearchParams) {
  const ratio = parseRatio(q.get('k'));
  const turns = Number(q.get('turns'));
  return { ratio, turns: q.has('turns') && Number.isFinite(turns) && turns >= 0 && turns <= 240 ? turns : null };
}
export function studioToolName(toolId: StudioStudy['toolId'], locale: ShowcaseLocale) {
  const names = {
    'ratio-visualizer': { en: 'Ratio Visualizer', ko: 'π 곡선' },
    'sand-table': { en: 'Sand Table', ko: '샌드 테이블' },
    'riemann-zeta': { en: 'Riemann Zeta', ko: '리만 제타' },
    lightstick: { en: 'Lightstick Studio', ko: '응원빛' },
  };
  return names[toolId][locale];
}
