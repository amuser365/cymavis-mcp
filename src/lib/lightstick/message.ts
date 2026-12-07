import { LIGHTSTICK_HANGUL, LIGHTSTICK_OTHER } from './charset.generated';

export const MAX_LINES = 2;
export const MAX_GRAPHEMES = 24;

const drawable = new Set<string>([...LIGHTSTICK_HANGUL, ...LIGHTSTICK_OTHER]);

export type MessageProblem =
  | { kind: 'too-many-lines' }
  | { kind: 'too-long'; graphemes: number }
  | { kind: 'unsupported'; characters: string[] };

export interface MessageCheck {
  /** NFC lines, trimmed, empty lines dropped. Data only: never inserted as HTML. */
  lines: string[];
  graphemes: number;
  problems: MessageProblem[];
}

function graphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  }
  return [...text];
}

/** Splits, normalises and checks what the user typed. Nothing is cut off silently. */
export function checkMessage(input: string): MessageCheck {
  const lines = input
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const problems: MessageProblem[] = [];
  if (lines.length > MAX_LINES) problems.push({ kind: 'too-many-lines' });
  const all = lines.flatMap(graphemes);
  const count = all.filter((g) => g !== ' ').length;
  if (count > MAX_GRAPHEMES) problems.push({ kind: 'too-long', graphemes: count });
  const unsupported = [...new Set(all.filter((g) => g !== ' ' && !drawable.has(g)))];
  if (unsupported.length) problems.push({ kind: 'unsupported', characters: unsupported });
  return { lines, graphemes: count, problems };
}

/**
 * The lines as drawn: characters the font lacks are left out (the check names them to the user)
 * rather than drawn in some other face, which would differ on every device.
 */
export function drawableLines(lines: readonly string[]): string[] {
  return lines
    .map((line) =>
      graphemes(line)
        .filter((g) => g === ' ' || drawable.has(g))
        .join('')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}

/** Where a single line could break into two: every space, best balanced first. */
export function twoLineSplits(line: string): [string, string][] {
  const parts = line.split(' ');
  const splits: [string, string][] = [];
  for (let i = 1; i < parts.length; i++) splits.push([parts.slice(0, i).join(' '), parts.slice(i).join(' ')]);
  return splits.sort(
    (p, q) => Math.abs(p[0].length - p[1].length) - Math.abs(q[0].length - q[1].length),
  );
}

export function hasHangul(lines: readonly string[]): boolean {
  return lines.some((line) => /[ᄀ-ᇿ㄰-㆏가-힣]/.test(line));
}
