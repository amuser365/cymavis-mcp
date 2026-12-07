// Classical pieces in the public domain, written out and played by our own instruments (no recording).
//   Prelude in C major, BWV 846: Johann Sebastian Bach, The Well-Tempered Clavier I, 1722
//   Canon in D: Johann Pachelbel, about 1680 (the ground bass, its chords and the first three voices)
// Same shape as the carols: MIDI pitches, lengths in beats, chords as voices and a bass.

import type { TimedChord, TimedNote } from './carols';

export type ClassicId = 'bach' | 'canon';
export const CLASSIC_IDS: readonly ClassicId[] = ['bach', 'canon'];

export interface Classic {
  id: ClassicId;
  title: { en: string; ko: string };
  credit: string;
  bpm: number;
}

export const CLASSICS: Record<ClassicId, Classic> = {
  bach: { id: 'bach', title: { en: 'Bach: Prelude in C', ko: '바흐: 전주곡 C장조' }, credit: 'J. S. Bach, 1722', bpm: 66 },
  canon: { id: 'canon', title: { en: 'Pachelbel: Canon in D', ko: '파헬벨: 캐논' }, credit: 'Johann Pachelbel, c. 1680', bpm: 60 },
};

const N: Record<string, number> = {};
['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].forEach((name, i) => {
  for (let o = 1; o <= 6; o++) N[`${name}${o}`] = 12 * (o + 1) + i;
});
const n = (s: string) => {
  const v = N[s];
  if (v === undefined) throw new Error(`note ${s}`);
  return v;
};

// The prelude is one figure per bar: five notes, rising, the top three again, the whole bar twice.
const BACH_BARS = [
  'C4 E4 G4 C5 E5', 'C4 D4 A4 D5 F5', 'B3 D4 G4 D5 F5', 'C4 E4 G4 C5 E5',
  'C4 E4 A4 E5 A5', 'C4 D4 F#4 A4 D5', 'B3 D4 G4 D5 G5', 'B3 C4 E4 G4 C5',
  'A3 C4 E4 G4 C5', 'D3 A3 D4 F#4 C5', 'G3 B3 D4 G4 B4', 'G3 Bb3 E4 G4 C#5',
  'F3 A3 D4 A4 D5', 'F3 Ab3 D4 F4 B4', 'E3 G3 C4 G4 C5', 'E3 F3 A3 C4 F4',
  'D3 F3 A3 C4 F4', 'G2 D3 G3 B3 F4', 'C3 E3 G3 C4 E4', 'C3 G3 Bb3 C4 E4',
  'F2 F3 A3 C4 E4', 'F#2 C3 A3 C4 Eb4', 'Ab2 F3 B3 C4 D4', 'G2 F3 G3 B3 D4',
  'G2 E3 G3 C4 E4', 'G2 D3 G3 C4 F4', 'G2 D3 G3 B3 F4', 'G2 Eb3 A3 C4 F#4',
  'G2 E3 G3 C4 G4', 'G2 D3 G3 C4 F4', 'G2 D3 G3 B3 F4', 'C2 C3 G3 Bb3 E4',
];

function bach(beat: number): { notes: TimedNote[]; chords: TimedChord[]; length: number } {
  const notes: TimedNote[] = [];
  let t = 0;
  const s = beat / 4; // sixteenths
  for (const bar of BACH_BARS) {
    const [a, b, c, d, e] = bar.split(' ').map(n);
    for (let half = 0; half < 2; half++) {
      [a, b, c, d, e, c, d, e].forEach((m, i) => {
        // The two lowest notes are held through the half bar
        const hold = i === 0 ? 8 : i === 1 ? 7 : 1;
        notes.push({ midi: m, beats: hold / 4, start: t + i * s, duration: hold * s });
      });
      t += 8 * s;
    }
  }
  // Final chord, held
  for (const m of ['C2', 'C3', 'E3', 'G3', 'C4', 'E4'].map(n)) notes.push({ midi: m, beats: 4, start: t, duration: 4 * beat });
  return { notes, chords: [], length: t + 4 * beat };
}

// The canon: a ground of eight notes, two beats each, under chords; the voices enter one after another.
const GROUND = ['D3', 'A2', 'B2', 'F#2', 'G2', 'D2', 'G2', 'A2'].map(n);
const CHORDS = ['D4 F#4 A4', 'C#4 E4 A4', 'D4 F#4 B4', 'C#4 F#4 A4', 'D4 G4 B4', 'D4 F#4 A4', 'D4 G4 B4', 'C#4 E4 A4'];
const VOICES: [string[], number][] = [
  [['F#5', 'E5', 'D5', 'C#5', 'B4', 'A4', 'B4', 'C#5'], 2],
  [['D5', 'C#5', 'B4', 'A4', 'G4', 'F#4', 'G4', 'E4'], 2],
  [['D4', 'F#4', 'A4', 'G4', 'F#4', 'D4', 'F#4', 'E4', 'D4', 'B3', 'D4', 'A4', 'G4', 'B4', 'A4', 'G4'], 1],
];

function canon(beat: number): { notes: TimedNote[]; chords: TimedChord[]; length: number } {
  const notes: TimedNote[] = [];
  const chords: TimedChord[] = [];
  // Ground alone, then each voice in turn, then the voices again an octave up
  const plan: (number | null)[] = [null, 0, 1, 2, 0, 1, 2];
  let t = 0;
  plan.forEach((v, cycle) => {
    GROUND.forEach((bass, i) => {
      chords.push({ start: t + i * 2 * beat, duration: 2 * beat, voices: CHORDS[i].split(' ').map(n), bass });
    });
    if (v !== null) {
      const [line, len] = VOICES[v];
      const up = cycle > 3 ? 12 : 0;
      line.forEach((name, i) => notes.push({ midi: n(name) + up, beats: len, start: t + i * len * beat, duration: len * beat }));
    }
    t += 16 * beat;
  });
  return { notes, chords, length: t };
}

/** The piece with its times: notes, chords and length in seconds. It is played again when it ends. */
export function classicTimeline(id: ClassicId) {
  const beat = 60 / CLASSICS[id].bpm;
  const body = id === 'bach' ? bach(beat) : canon(beat);
  return { ...body, beat };
}
