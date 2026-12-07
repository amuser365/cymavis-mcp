import type { TuningMode, ColorMode } from '@/lib/audio/constants';
import type { FaqItem } from '@/lib/faq';

export interface FrequencyPage {
  hz: number;
  /** Short label used in titles, e.g. "Solfeggio frequency" */
  tagline: string;
  /** One-sentence, answer-first summary (also the meta description) */
  summary: string;
  about: string[];
  look: string;
  mode: TuningMode;
  color: ColorMode;
  faq: FaqItem[];
}

const HEALTH_NOTE =
  'There is no reliable scientific evidence that listening to this frequency heals the body, repairs DNA or changes your mood beyond ordinary relaxation. Treat it as a musical tone and a beautiful pattern, not a treatment.';

export const FREQUENCIES: FrequencyPage[] = [
  {
    hz: 40,
    tagline: 'Gamma frequency',
    summary:
      '40 Hz is a very low bass tone that matches the brain’s gamma rhythm; on a vibrating plate it produces a few large, simple nodal regions.',
    about: [
      '40 Hz sits near the bottom of the human hearing range — you feel it as much as you hear it. It is lower than the lowest note of a standard bass guitar (E1, about 41.2 Hz), so it is close to the fundamental of that string.',
      'The number is also famous in neuroscience. Brain waves around 40 Hz are called gamma oscillations, and since 2016 researchers at MIT have studied whether flickering light and sound at 40 Hz affect Alzheimer’s-related changes in mice. Early human trials are under way, but results are preliminary and 40 Hz audio is not an approved treatment.',
    ],
    look: 'At such a low frequency the plate vibrates in its simplest shapes, so expect a small number of broad cells rather than fine lines. Polar mode shows this well as a few wide rings.',
    mode: 'polar',
    color: 'cyan',
    faq: [
      {
        q: 'Can you hear 40 Hz?',
        a: 'Yes, most people can hear 40 Hz, but small speakers and phone speakers often cannot reproduce it. Use headphones or a subwoofer for the real sound.',
      },
      {
        q: 'Does 40 Hz sound help with Alzheimer’s?',
        a: 'It is an active research area. Studies in mice are promising and human trials are running, but there is not yet enough evidence to use 40 Hz sound as a treatment.',
      },
    ],
  },
  {
    hz: 100,
    tagline: 'Deep bass tone',
    summary:
      '100 Hz is a deep bass tone — close to G2 — often used in speaker cymatics demos because it moves water and sand strongly.',
    about: [
      '100 Hz is a classic test tone for subwoofers and a favorite for DIY cymatics: it is low enough to make a speaker cone move visibly, which shakes water, salt or sand into clear patterns.',
      'You may also know it as hum. In countries with 50 Hz mains power, transformers and power supplies often buzz at 100 Hz, twice the mains frequency, because the magnetic forces peak twice per cycle.',
    ],
    look: 'On a plate, 100 Hz still gives large, bold regions. Grid mode shows the low-order standing wave as a coarse lattice.',
    mode: 'grid',
    color: 'earth',
    faq: [
      {
        q: 'What note is 100 Hz?',
        a: '100 Hz is between G2 (98 Hz) and G♯2 (103.8 Hz), about 35 cents above G2.',
      },
      {
        q: 'Why is 100 Hz good for water cymatics?',
        a: 'Low frequencies make a speaker cone move a long distance, so the vibration transfers strongly into water and produces large, easy-to-see ripples.',
      },
    ],
  },
  {
    hz: 256,
    tagline: 'Scientific pitch middle C',
    summary:
      '256 Hz is middle C in “scientific pitch,” a tuning where every C is a power of two; in standard tuning middle C is 261.6 Hz.',
    about: [
      'In scientific (or philosophical) pitch, C4 is set to exactly 256 Hz = 2⁸, so all Cs fall on neat powers of two (128, 256, 512 Hz…). It is convenient for physics, which is why many older textbooks and tuning forks use it.',
      'Tuning forks at 256 Hz and 512 Hz are still used by doctors for quick hearing and vibration-sense tests. Modern music, however, uses A4 = 440 Hz, which puts middle C at about 261.6 Hz — roughly a third of a semitone higher.',
    ],
    look: 'Harmonic mode layers several overtones on top of the fundamental, a good way to see why a “pure” C still has structure.',
    mode: 'harmonic',
    color: 'cyan',
    faq: [
      {
        q: 'Is middle C 256 Hz or 261.6 Hz?',
        a: 'Both are used. 261.6 Hz is middle C in standard A=440 tuning; 256 Hz is middle C in scientific pitch.',
      },
      {
        q: 'Why do tuning forks come in 256 Hz?',
        a: 'Because scientific pitch makes C a power of two, 256 Hz and 512 Hz forks became standard in physics labs and medical hearing tests.',
      },
    ],
  },
  {
    hz: 432,
    tagline: '“Verdi” tuning A',
    summary:
      '432 Hz is an alternative tuning for the note A (standard is 440 Hz); the two are only 1.8% apart, so their cymatics patterns look almost the same.',
    about: [
      'Some musicians prefer tuning A4 to 432 Hz instead of 440 Hz. The idea is linked to the composer Giuseppe Verdi, who in the 19th century supported a slightly lower A than was common at the time. Claims that 432 Hz is “mathematically aligned with the universe” or healthier to hear are not supported by evidence.',
      'The difference is small: 432 Hz is about 32 cents — a third of a semitone — below 440 Hz. Many listeners cannot tell the two apart without hearing them back to back.',
    ],
    look: 'Switch between 432 Hz and 440 Hz here and you will see the same basic figure: in the simulator’s Chladni mode both map to the same vibration mode. Real plates behave the same way — a 1.8% change rarely jumps to a new resonance.',
    mode: 'chladni',
    color: 'cyan',
    faq: [
      {
        q: 'Is 432 Hz better than 440 Hz?',
        a: 'There is no scientific evidence that 432 Hz is healthier or more natural. It is a matter of taste; the pitch difference is about a third of a semitone.',
      },
      {
        q: 'Do 432 Hz and 440 Hz make different cymatics patterns?',
        a: 'Barely. They are so close that they usually excite the same vibration mode, so the patterns look nearly identical.',
      },
    ],
  },
  {
    hz: 440,
    tagline: 'Concert pitch A4',
    summary: '440 Hz is the international standard pitch for the note A above middle C (A4), used to tune most modern instruments.',
    about: [
      'An international conference in London agreed on A = 440 Hz in 1939, and it was later adopted as the ISO 16 standard. Orchestras still vary a little — many tune to 442 Hz for a brighter sound — but 440 Hz is the reference built into tuners, phones and synthesizers.',
      'The dial tone in North America is also partly 440 Hz (mixed with 350 Hz), so it is one of the most familiar frequencies in daily life.',
    ],
    look: 'Classic Chladni mode at 440 Hz gives a clear, medium-density figure — a good starting point before sweeping up or down.',
    mode: 'chladni',
    color: 'rainbow',
    faq: [
      {
        q: 'Why is A tuned to 440 Hz?',
        a: 'It was chosen as an international compromise in 1939 to end wide differences in pitch between countries and orchestras, and later became the ISO 16 standard.',
      },
      {
        q: 'What is the wavelength of 440 Hz?',
        a: 'In air at room temperature (343 m/s), a 440 Hz sound wave is about 78 cm long.',
      },
    ],
  },
  {
    hz: 528,
    tagline: 'Solfeggio “love frequency”',
    summary:
      '528 Hz is the best-known Solfeggio frequency, nicknamed the “love” or “miracle” tone; musically it is a slightly sharp C5.',
    about: [
      '528 Hz corresponds to “Mi” in the modern Solfeggio list and is widely promoted with claims about DNA repair. Those claims come from books and websites, not from reproducible studies. ' + HEALTH_NOTE,
      'In standard tuning 528 Hz is about 16 cents above C5 (523.3 Hz). In a tuning based on A = 444 Hz, C5 lands almost exactly on 528 Hz, which is one reason the number is popular with alternative-tuning musicians.',
    ],
    look: 'Lissajous mode draws figure-eight style curves from two perpendicular vibrations and makes 528 Hz look especially intricate.',
    mode: 'lissajous',
    color: 'fire',
    faq: [
      {
        q: 'Does 528 Hz repair DNA?',
        a: 'No reliable scientific study has shown that listening to 528 Hz repairs DNA or heals the body.',
      },
      {
        q: 'What note is 528 Hz?',
        a: '528 Hz is a slightly sharp C5 (C5 is 523.3 Hz in standard tuning).',
      },
    ],
  },
];

export const frequencySlug = (hz: number) => `${hz}-hz`;

export function getFrequencyPage(slug: string): FrequencyPage | undefined {
  return FREQUENCIES.find((f) => frequencySlug(f.hz) === slug);
}

const NOTE_NAMES = ['A', 'A♯', 'B', 'C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯'];
const SPEED_OF_SOUND = 343; // m/s in air at about 20 °C

/**
 * The tone a frequency is best compared with by ear: the other tuning for 432/440,
 * otherwise the nearest note of standard tuning (A4 = 440 Hz).
 */
export function comparePartner(hz: number): { hz: number; note: string; isTuning: boolean } {
  if (hz === 432) return { hz: 440, note: 'A4', isTuning: true };
  if (hz === 440) return { hz: 432, note: 'A4', isTuning: true };
  const semis = Math.round(12 * Math.log2(hz / 440));
  const name = NOTE_NAMES[((semis % 12) + 12) % 12];
  const octave = 4 + Math.floor((semis + 9) / 12);
  return { hz: Math.round(440 * 2 ** (semis / 12) * 100) / 100, note: `${name}${octave}`, isTuning: false };
}

/** Pitch distance in cents between two frequencies (positive when a is higher). */
export const centsBetween = (a: number, b: number) => Math.round(1200 * Math.log2(a / b) * 10) / 10;

/** Objective facts computed from the frequency itself */
import { squareFigureForFrequency } from '@/lib/cymatics/plate-modes';

export function frequencyFacts(hz: number) {
  const semis = 12 * Math.log2(hz / 440);
  const nearest = Math.round(semis);
  const cents = Math.round((semis - nearest) * 100);
  const name = NOTE_NAMES[((nearest % 12) + 12) % 12];
  // A4 is semitone 0; octave number changes at C (3 semitones above A)
  const octave = 4 + Math.floor((nearest + 9) / 12);
  const noteHz = 440 * 2 ** (nearest / 12);
  const figure = squareFigureForFrequency(hz);
  return {
    note: `${name}${octave}`,
    noteHz: Math.round(noteHz * 10) / 10,
    cents,
    wavelengthCm: Math.round((SPEED_OF_SOUND / hz) * 1000) / 10,
    periodMs: Math.round((1000 / hz) * 100) / 100,
    chladniMode: `(${figure.m}, ${figure.n}) ${figure.s > 0 ? '+' : '−'}`,
  };
}
