// Christmas carols in the public domain, written out note by note and played by our own instruments
// (no recording is used). Pitches are MIDI numbers, lengths are in beats.
//   Jingle Bells: James Lord Pierpont, 1857 (the chorus)
//   Silent Night: Franz Xaver Gruber, 1818
//   We Wish You a Merry Christmas: traditional English
//   Deck the Halls: traditional Welsh
//   Good King Wenceslas: Piae Cantiones, 1582

export type CarolId = 'jingle' | 'silent' | 'wish' | 'deck' | 'wenceslas';
export const CAROL_IDS: readonly CarolId[] = ['jingle', 'silent', 'wish', 'deck', 'wenceslas'];

export interface Note {
  midi: number;
  beats: number;
}

export interface Carol {
  id: CarolId;
  title: { en: string; ko: string };
  credit: string;
  bpm: number;
  /** Beats in a bar */
  meter: number;
  /** Beats before the first full bar */
  pickup: number;
  /** Pitch class of the key note (0 = C, 7 = G) */
  key: number;
  /** Sleigh bells on the beat */
  bells?: boolean;
  notes: readonly Note[];
}

const B3 = 59, C4 = 60, D4 = 62, E4 = 64, F4 = 65, Fs4 = 66, G4 = 67, A4 = 69, B4 = 71;
const C5 = 72, D5 = 74, E5 = 76, F5 = 77;

const seq = (pairs: readonly (readonly [number, number])[]): Note[] => pairs.map(([midi, beats]) => ({ midi, beats }));

const JINGLE_HALF = (ending: readonly (readonly [number, number])[]) => [
  [E4, 1], [E4, 1], [E4, 2],
  [E4, 1], [E4, 1], [E4, 2],
  [E4, 1], [G4, 1], [C4, 1.5], [D4, 0.5],
  [E4, 4],
  [F4, 1], [F4, 1], [F4, 1.5], [F4, 0.5],
  [F4, 1], [E4, 1], [E4, 1], [E4, 0.5], [E4, 0.5],
  ...ending,
] as const;

const DECK_FALALA = [[D4, 0.5], [E4, 0.5], [F4, 0.5], [D4, 0.5], [E4, 1.5], [D4, 0.5], [C4, 1], [B3, 1], [C4, 2]] as const;
const DECK_LINE = [[G4, 1.5], [F4, 0.5], [E4, 1], [D4, 1], [C4, 1], [D4, 1], [E4, 1], [C4, 1]] as const;

const WISH_BODY = [
  [C5, 1], [C5, 0.5], [D5, 0.5], [C5, 0.5], [B4, 0.5],
  [A4, 1], [A4, 1], [A4, 1],
  [D5, 1], [D5, 0.5], [E5, 0.5], [D5, 0.5], [C5, 0.5],
  [B4, 1], [G4, 1], [G4, 1],
  [E5, 1], [E5, 0.5], [F5, 0.5], [E5, 0.5], [D5, 0.5],
  [C5, 1], [A4, 1], [G4, 0.5], [G4, 0.5],
  [A4, 1], [D5, 1], [B4, 1],
] as const;

const WENCESLAS_A = [
  [G4, 1], [G4, 1], [G4, 1], [A4, 1], [G4, 1], [G4, 1], [D4, 2],
  [E4, 1], [D4, 1], [E4, 1], [Fs4, 1], [G4, 2], [G4, 2],
] as const;

export const CAROLS: Record<CarolId, Carol> = {
  jingle: {
    id: 'jingle',
    title: { en: 'Jingle Bells', ko: '징글벨' },
    credit: 'James Lord Pierpont, 1857',
    bpm: 132,
    meter: 4,
    pickup: 0,
    key: 0,
    bells: true,
    notes: seq([
      ...JINGLE_HALF([[E4, 1], [D4, 1], [D4, 1], [E4, 1], [D4, 2], [G4, 2]]),
      ...JINGLE_HALF([[G4, 1], [G4, 1], [F4, 1], [D4, 1], [C4, 4]]),
    ]),
  },
  silent: {
    id: 'silent',
    title: { en: 'Silent Night', ko: '고요한 밤' },
    credit: 'Franz Xaver Gruber, 1818',
    bpm: 84,
    meter: 3,
    pickup: 0,
    key: 0,
    notes: seq([
      [G4, 1.5], [A4, 0.5], [G4, 1], [E4, 3],
      [G4, 1.5], [A4, 0.5], [G4, 1], [E4, 3],
      [D5, 2], [D5, 1], [B4, 3],
      [C5, 2], [C5, 1], [G4, 3],
      [A4, 2], [A4, 1], [C5, 1.5], [B4, 0.5], [A4, 1],
      [G4, 1.5], [A4, 0.5], [G4, 1], [E4, 3],
      [A4, 2], [A4, 1], [C5, 1.5], [B4, 0.5], [A4, 1],
      [G4, 1.5], [A4, 0.5], [G4, 1], [E4, 3],
      [D5, 2], [D5, 1], [F5, 1.5], [D5, 0.5], [B4, 1],
      [C5, 3], [E5, 3],
      [C5, 1.5], [G4, 0.5], [E4, 1], [G4, 1.5], [F4, 0.5], [D4, 1],
      [C4, 6],
    ]),
  },
  wish: {
    id: 'wish',
    title: { en: 'We Wish You a Merry Christmas', ko: '위 위시 유 어 메리 크리스마스' },
    credit: 'Traditional English',
    bpm: 150,
    meter: 3,
    pickup: 1,
    key: 0,
    bells: true,
    // Twice through: the second time, the last bar gives a beat to the pickup
    notes: seq([[G4, 1], ...WISH_BODY, [C5, 2], [G4, 1], ...WISH_BODY, [C5, 3]]),
  },
  deck: {
    id: 'deck',
    title: { en: 'Deck the Halls', ko: '데크 더 홀스' },
    credit: 'Traditional Welsh',
    bpm: 120,
    meter: 4,
    pickup: 0,
    key: 0,
    notes: seq([
      ...DECK_LINE, ...DECK_FALALA,
      ...DECK_LINE, ...DECK_FALALA,
      [D4, 1.5], [E4, 0.5], [F4, 1], [D4, 1], [E4, 1.5], [F4, 0.5], [G4, 1], [D4, 1],
      [E4, 0.5], [F4, 0.5], [G4, 1], [A4, 0.5], [B4, 0.5], [C5, 1], [B4, 1], [A4, 1], [G4, 2],
      ...DECK_LINE,
      [A4, 0.5], [A4, 0.5], [A4, 0.5], [A4, 0.5], [G4, 1.5], [F4, 0.5], [E4, 1], [D4, 1], [C4, 2],
    ]),
  },
  wenceslas: {
    id: 'wenceslas',
    title: { en: 'Good King Wenceslas', ko: '착한 왕 벤체슬라스' },
    credit: 'Piae Cantiones, 1582',
    bpm: 108,
    meter: 4,
    pickup: 0,
    key: 7,
    notes: seq([
      ...WENCESLAS_A,
      ...WENCESLAS_A,
      [D5, 1], [C5, 1], [B4, 1], [A4, 1], [B4, 1], [A4, 1], [G4, 2],
      [E4, 1], [D4, 1], [E4, 1], [Fs4, 1], [G4, 2], [G4, 2],
      [D4, 1], [D4, 1], [E4, 1], [Fs4, 1], [G4, 1], [G4, 1], [A4, 2],
      [D5, 1], [C5, 1], [B4, 1], [A4, 1], [G4, 2], [C5, 2],
      [G4, 4],
    ]),
  },
};

export interface TimedNote extends Note {
  /** Seconds from the start of the song */
  start: number;
  duration: number;
}

export interface TimedChord {
  start: number;
  duration: number;
  /** Three voices around the octave below middle C, and the bass note */
  voices: number[];
  bass: number;
}

/** Triads of the major key, as scale steps above the key note; the first entries are preferred. */
const TRIADS: readonly [number, readonly number[], number][] = [
  [0, [0, 4, 7], 0.35], // I
  [5, [5, 9, 0], 0.25], // IV
  [7, [7, 11, 2], 0.25], // V
  [9, [9, 0, 4], 0.1], // vi
  [2, [2, 5, 9], 0.05], // ii
];

/**
 * A chord for every bar, picked from the key's main triads by how much of the bar's melody it holds
 * (the longer a note sounds, the more it counts). Plain hymn harmony, enough to carry the tune.
 */
function harmonise(carol: Carol, notes: TimedNote[], beat: number, length: number): TimedChord[] {
  const chords: TimedChord[] = [];
  const bars: [number, number][] = [];
  if (carol.pickup > 0) bars.push([0, carol.pickup * beat]);
  for (let t = carol.pickup * beat; t < length - 1e-6; t += carol.meter * beat) {
    bars.push([t, Math.min(length, t + carol.meter * beat)]);
  }
  bars.forEach(([from, to], b) => {
    let best = TRIADS[0];
    const last = b === bars.length - 1;
    if (!last && (b > 0 || carol.pickup === 0)) {
      let bestScore = -Infinity;
      for (const triad of TRIADS) {
        let score = triad[2];
        for (const n of notes) {
          const overlap = Math.min(to, n.start + n.duration) - Math.max(from, n.start);
          if (overlap <= 0) continue;
          const pc = (((n.midi - carol.key) % 12) + 12) % 12;
          score += (triad[1].includes(pc) ? 1 : -0.6) * (overlap / beat);
        }
        if (score > bestScore) {
          bestScore = score;
          best = triad;
        }
      }
    }
    const root = carol.key + best[0];
    // Close voicing from G2 upward, and the root an octave lower in the bass
    const voices = best[1].map((step) => 43 + ((((carol.key + step - 43) % 12) + 12) % 12)).sort((a, b) => a - b);
    const bass = 36 + ((((root - 36) % 12) + 12) % 12);
    chords.push({ start: from, duration: to - from, voices, bass });
  });
  return chords;
}

/** The notes and chords with their times, and the song's length in seconds. */
export function timeline(carol: Carol): { notes: TimedNote[]; chords: TimedChord[]; beat: number; length: number } {
  const beat = 60 / carol.bpm;
  let t = 0;
  const notes = carol.notes.map((n) => {
    const note = { ...n, start: t, duration: n.beats * beat };
    t += note.duration;
    return note;
  });
  return { notes, chords: harmonise(carol, notes, beat, t), beat, length: t };
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
