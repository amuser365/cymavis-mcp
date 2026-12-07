export const NUMEROLOGY_METHOD = 'digit-sum-v1';
export type BirthError = 'format' | 'date' | 'range' | 'future';
export class BirthdayError extends Error {
  constructor(public code: BirthError) {
    super(code);
  }
}
/** Pure Gregorian date parsing. Only the UI supplies today's local calendar date. */
export function birthdayDigits(raw: string, today?: string): string {
  const text = raw.trim().normalize('NFKC');
  if (!/^(\d{8}|\d{4}-\d{2}-\d{2})$/.test(text)) throw new BirthdayError('format');
  const digits = text.replace(/-/g, ''),
    year = Number(digits.slice(0, 4)),
    month = Number(digits.slice(4, 6)),
    day = Number(digits.slice(6));
  if (year < 1900) throw new BirthdayError('range');
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > days[month - 1]) throw new BirthdayError('date');
  if (today && digits > birthdayDigits(today)) throw new BirthdayError('future');
  return digits;
}
export function reduction(total: number, preserveMaster: boolean) {
  if (!Number.isSafeInteger(total) || total <= 0) throw new Error('reduction');
  const trace = [total];
  let value = total;
  while (value > 9 && !(preserveMaster && [11, 22, 33].includes(value))) {
    value = [...String(value)].reduce((sum, digit) => sum + Number(digit), 0);
    trace.push(value);
  }
  return { value, trace };
}
export function birthdayMeaning(digits: string) {
  const source = birthdayDigits(digits);
  const total = [...source].reduce((sum, digit) => sum + Number(digit), 0);
  return { method: NUMEROLOGY_METHOD, ...reduction(total, true), root: reduction(total, false).value };
}
type Profile = {
  ko: { title: string; invitation: string };
  en: { title: string; invitation: string };
  layers: number;
  bend: number;
  theme: 'starlight' | 'lagoon' | 'copper';
  tail: 'short' | 'soft' | 'long';
};
/** CymaVis artistic suggestions, not personality readings or traditional music laws. */
export const SYMBOL_PROFILES: Record<number, Profile> = {
  1: {
    ko: {
      title: '첫 빛의 시작',
      invitation: '시작의 상징에서 한 줄을 꺼냈습니다. 천천히 그려지는 첫 곡선을 따라가 보세요.',
    },
    en: {
      title: 'The first light',
      invitation: 'A single line begins this study of beginnings. Follow the first curve as it grows.',
    },
    layers: 1,
    bend: 0.5,
    theme: 'starlight',
    tail: 'soft',
  },
  2: {
    ko: {
      title: '서로의 궤도',
      invitation: '연결의 상징을 두 겹의 선으로 옮겼습니다. 겹치는 곳과 멀어지는 곳을 찾아보세요.',
    },
    en: {
      title: 'Between orbits',
      invitation: 'Two layers explore the idea of connection. Notice where the lines meet and move apart.',
    },
    layers: 2,
    bend: 0.65,
    theme: 'lagoon',
    tail: 'soft',
  },
  3: {
    ko: {
      title: '세 갈래의 이야기',
      invitation: '표현이라는 주제로 세 겹의 변주를 제안합니다. 색을 바꾸며 다른 분위기를 찾아보세요.',
    },
    en: {
      title: 'Three unfolding stories',
      invitation: 'Three layers take expression as their starting point. Change the colours to find another mood.',
    },
    layers: 3,
    bend: 0.7,
    theme: 'copper',
    tail: 'short',
  },
  4: {
    ko: {
      title: '천천히 쌓이는 선',
      invitation: '기초라는 상징을 규칙적인 곡선으로 읽었습니다. 같은 박자가 만드는 구조를 들어보세요.',
    },
    en: {
      title: 'Lines built slowly',
      invitation: 'Regular curves borrow the theme of foundations. Listen to the structure made by an even pulse.',
    },
    layers: 2,
    bend: 0.35,
    theme: 'starlight',
    tail: 'short',
  },
  5: {
    ko: {
      title: '익숙한 원의 바깥',
      invitation: '변화의 상징에서 곡선의 깊이를 넓혔습니다. 휘어짐을 조절해 다른 길을 만들어보세요.',
    },
    en: {
      title: 'Beyond the familiar circle',
      invitation: 'Deeper curves borrow the idea of change. Adjust their bend to make another route.',
    },
    layers: 2,
    bend: 0.85,
    theme: 'copper',
    tail: 'soft',
  },
  6: {
    ko: {
      title: '겹쳐지는 온기',
      invitation: '돌봄의 상징을 포개지는 선으로 표현했습니다. 여운을 늘려 음 사이의 공간을 들어보세요.',
    },
    en: {
      title: 'Layers of warmth',
      invitation: 'Overlapping lines explore the symbol of care. Lengthen the resonance and listen between notes.',
    },
    layers: 2,
    bend: 0.65,
    theme: 'copper',
    tail: 'long',
  },
  7: {
    ko: {
      title: '안쪽으로 듣는 선',
      invitation: '성찰이라는 주제에서 느린 감상을 제안합니다. 한 음 뒤에 남는 여운을 따라가 보세요.',
    },
    en: {
      title: 'Listening inward',
      invitation: 'Reflection suggests an unhurried study. Follow the resonance left behind each note.',
    },
    layers: 1,
    bend: 0.8,
    theme: 'lagoon',
    tail: 'long',
  },
  8: {
    ko: {
      title: '이어지는 발걸음',
      invitation: '실행의 상징을 두 겹의 반복으로 옮겼습니다. 짧은 여운과 또렷한 선을 비교해보세요.',
    },
    en: {
      title: 'Steps carried onward',
      invitation: 'Two repeating layers explore the idea of making. Compare short resonance with a clear line.',
    },
    layers: 2,
    bend: 0.45,
    theme: 'starlight',
    tail: 'short',
  },
  9: {
    ko: {
      title: '다시 만나는 자리',
      invitation: '마무리의 상징에서 여러 선이 돌아오는 장면을 만들었습니다. 끝과 시작이 만나는 곳을 보세요.',
    },
    en: {
      title: 'Where lines return',
      invitation: 'Returning lines borrow the theme of completion. Watch the end meet the beginning.',
    },
    layers: 3,
    bend: 0.7,
    theme: 'lagoon',
    tail: 'long',
  },
  11: {
    ko: {
      title: '두 빛 사이의 영감',
      invitation: '11과 환원수 2를 구분해 두 겹의 곡선으로 제안합니다. 원문 선율은 그대로 흐릅니다.',
    },
    en: {
      title: 'Inspiration between lights',
      invitation: 'Two curve layers acknowledge 11 and its root 2 separately. The original digit melody stays intact.',
    },
    layers: 2,
    bend: 0.8,
    theme: 'lagoon',
    tail: 'long',
  },
  22: {
    ko: {
      title: '꿈을 잇는 구조',
      invitation: '22와 환원수 4에서 두 겹의 구조를 제안합니다. 원하는 굵기와 깊이로 다시 설계해보세요.',
    },
    en: {
      title: 'A structure for dreams',
      invitation: '22 and its root 4 suggest a two-layer structure. Redesign its depth and line width yourself.',
    },
    layers: 2,
    bend: 0.45,
    theme: 'starlight',
    tail: 'soft',
  },
  33: {
    ko: {
      title: '위로가 머무는 곡선',
      invitation: '33과 환원수 6을 큰 곡선과 두 겹의 세부선으로 표현했습니다. 이 상징을 나의 색으로 조율해보세요.',
    },
    en: {
      title: 'A curve to rest in',
      invitation:
        '33 and its root 6 suggest a broad curve with two layers of detail. Tune this symbol in your own colours.',
    },
    layers: 2,
    bend: 0.7,
    theme: 'copper',
    tail: 'long',
  },
};
