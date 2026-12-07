// Free sand table tracks shown in Sand Table Studio and listed in /data/sand-tracks.json.
// Kept out of the client component so server routes can read the values.
// Tracks with a query come from the studio; the others are made by scripts/make-sand-tracks.mjs
// (shapes the studio does not offer), with their run time measured there.
export type SandTrack = { id: string; query?: string; minutes?: number; tested: boolean; en: string; ko: string; noteEn: string; noteKo: string };

export const SAND_TRACKS: SandTrack[] = [
  { id: 'cymavis-ratio-3-2-2turns', query: 'p=ratio&k=3-2', tested: true, en: 'Perfect Fifth (3 : 2)', ko: '완전5도 (3 : 2)', noteEn: 'A short first test.', noteKo: '처음 시험하기 좋은 짧은 트랙.' },
  { id: 'cymavis-ripple-440hz', query: 'p=ripple&hz=440&rings=24&depth=0.35', tested: false, en: '440 Hz Ripple', ko: '440Hz 물결', noteEn: 'A wavy spiral from center to edge.', noteKo: '중심에서 가장자리로 나가는 물결 나선.' },
  { id: 'cymavis-rose-7', query: 'p=rose&petals=7&twist=0.04', tested: false, en: 'Seven-Petal Rose', ko: '일곱 꽃잎 장미', noteEn: 'Petals that slowly rotate.', noteKo: '조금씩 돌아가는 꽃잎.' },
  { id: 'cymavis-ratio-pi-60turns', query: 'p=ratio&k=pi&turns=60', tested: false, en: 'π, 60 Turns', ko: 'π 60바퀴', noteEn: 'A curve that never closes.', noteKo: '닫히지 않는 곡선.' },
  { id: 'cymavis-ratio-355-113-113turns', query: 'p=ratio&k=355-113', tested: true, en: 'Almost π (355 : 113)', ko: '거의 π (355 : 113)', noteEn: 'The longest one. See the photo below.', noteKo: '가장 긴 트랙. 아래 사진을 보세요.' },
  { id: 'cymavis-clean-sweep', minutes: 20, tested: false, en: 'Clean Sweep', ko: '모래 고르기', noteEn: 'Tight rings from edge to center. Run it to smooth the sand before a new track.', noteKo: '가장자리에서 중심까지 촘촘히 돌아 모래를 고릅니다. 새 트랙 전에 돌리기 좋습니다.' },
  { id: 'cymavis-spirograph-8-3', minutes: 19, tested: false, en: 'Spirograph 8 : 3', ko: '스피로그래프 8 : 3', noteEn: 'A rolling-circle curve, drawn twelve times as it turns.', noteKo: '굴러가는 원이 그리는 곡선을 조금씩 돌려 12번 겹칩니다.' },
  { id: 'cymavis-hexagon-vortex', minutes: 10, tested: false, en: 'Hexagon Vortex', ko: '육각 소용돌이', noteEn: 'Straight-edged hexagons that shrink and twist to the center.', noteKo: '곧은 변의 육각형이 작아지며 중심으로 비틀려 들어갑니다.' },
  { id: 'cymavis-star-vortex', minutes: 15, tested: false, en: 'Star Vortex', ko: '별 소용돌이', noteEn: 'Five-point stars that spin down into a spiral.', noteKo: '오각별이 돌면서 나선 모양으로 모입니다.' },
  { id: 'cymavis-harmonograph', minutes: 19, tested: false, en: 'Harmonograph', ko: '하모노그래프', noteEn: 'Two fading swings at nearly 3 : 2, like a pendulum drawing machine.', noteKo: '거의 3 : 2로 흔들리며 잦아드는 두 진자, 진자 그림 기계처럼.' },
  { id: 'cymavis-epicycloid-nest', minutes: 6, tested: false, en: 'Five-Cusp Nest', ko: '다섯 꼭지 둥지', noteEn: 'Nested epicycloids, each turned a little. A short one.', noteKo: '조금씩 돌린 외파선을 겹쳤습니다. 짧은 트랙.' },
  { id: 'cymavis-cymatic-mandala', minutes: 11, tested: false, en: 'Cymatic Mandala', ko: '사이매틱 만다라', noteEn: 'A spiral bent by a round-plate vibration mode (simplified).', noteKo: '원판 진동 모드(단순화)를 따라 휘어진 나선.' },
  { id: 'cymavis-beat-waves', minutes: 11, tested: false, en: 'Beat Waves', ko: '맥놀이 물결', noteEn: 'Two close tones beat, so the wobble swells and fades.', noteKo: '가까운 두 음이 맥놀이를 만들어 물결이 커졌다 작아집니다.' },
  { id: 'cymavis-gear-spiral', minutes: 9, tested: false, en: 'Gear Spiral', ko: '톱니 나선', noteEn: 'A spiral of square teeth, twelve per lap.', noteKo: '한 바퀴에 톱니 12개가 있는 나선.' },
  { id: 'cymavis-golden-arms', minutes: 9, tested: false, en: 'Golden Arms', ko: '황금각 나선팔', noteEn: 'Spiral arms out and in, each turned by the golden angle.', noteKo: '황금각만큼 돌려 가며 나갔다 들어오는 나선팔.' },
  { id: 'cymavis-zeta-rosette', minutes: 18, tested: true, en: 'Zeta Rosette', ko: '제타 장미창', noteEn: 'The zeta path from zero 1 to zero 5, repeated nine times around the center. The repetition is our design. In real sand the crossings wear away and it becomes a swirl.', noteKo: '첫 영점에서 다섯째 영점까지의 제타 경로를 중심에서 아홉 번 돌려 그립니다. 반복 배치는 저희 디자인입니다. 실제 모래에서는 교차점이 지워져 소용돌이가 됩니다.' },
  { id: 'cymavis-prime-waves', minutes: 8, tested: true, en: 'Prime Waves', ko: '소수의 파동', noteEn: 'Once round is 2 to 60. Each lap adds more zeta waves, from a smooth ring to bends that mark the primes. Run Clean Sweep first.', noteKo: '한 바퀴가 2부터 60입니다. 바깥으로 갈수록 제타 파동이 더해져, 매끈한 고리가 소수 자리에서 꺾입니다. 모래 고르기를 먼저 돌리세요.' },
];
