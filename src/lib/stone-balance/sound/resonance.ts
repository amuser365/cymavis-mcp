// Rock Balancing — RB5 "Sound of balance": a pure, deterministic descriptor that turns a
// sculpture (recipe v3) into a short phrase of voices.
//
// This is a creative, position-based mapping, not physics: it does not simulate or measure the
// resonance of real rock, it does not use contacts or who supports whom (that is a later step),
// and it never stands in for the balance verdict. Every number below is a musical design choice.
//
// Same stones (outline, material, asset, pose) + same mapping version → the same descriptor.
// Environment, screen size, language, selection, title, stone order and `fixed` do not count.

import type { Vec } from '../geometry';
import { massOf, PHYSICS } from '../physics';
import type { Material, StoneSpec } from '../recipe';

export const RESONANCE_MAPPING_VERSION = 'sb-resonance-1';

/** Owner-approved starting values (RB5 S0 §6, 2026-12-11). Tunable after listening. */
export const RESONANCE = {
  /** Pitch range: A2 … A5. */
  minHz: 110,
  maxHz: 880,
  /** Major pentatonic on A, in semitones above A. */
  scale: [0, 2, 4, 7, 9] as const,
  /** At most this many voices sound in one group; more are played as later groups, in order. */
  maxVoices: 8,
  /** One play-through lasts this long (seconds), loop is a separate, explicit option. */
  minDurationS: 6,
  maxDurationS: 12,
  /** Seconds between onsets (bottom to top), shrunk when the phrase would run past maxDurationS. */
  onsetStepS: 0.9,
  firstOnsetS: 0.15,
  /** Quiet tail after the last voice has rung out. */
  tailS: 0.6,
  /** Mass window for pitch (2D areal mass, kg/m); outside it the pitch stays at the edge. */
  massLo: 2,
  massHi: 200,
  /** Left/right from the stone's centre x (metres): ±panSpanM → ±panLimit. */
  panSpanM: 0.5,
  panLimit: 0.6,
  /** Per-voice gain ceiling, and the sum of one group's gains stays under groupGainSum. */
  maxVoiceGain: 0.25,
  groupGainSum: 0.9,
  /** Angle → brightness: a full lean of this many radians gives the most change. */
  angleFull: Math.PI / 4,
} as const;

export type ResonanceTimbre = 'stone' | 'sandstone' | 'wood';

export interface ResonancePartial {
  /** Frequency ratio to the voice's fundamental. */
  ratio: number;
  /** Relative level, 0..1 (the fundamental is 1). */
  gain: number;
}

export interface ResonanceVoice {
  objectId: string;
  material: Material;
  frequencyHz: number;
  /** Index into the scale ladder (0 = minHz), for reports and tests. */
  step: number;
  gain: number;
  pan: number;
  timbre: ResonanceTimbre;
  partials: ResonancePartial[];
  /** Seconds for the voice to fall about 60 dB. */
  decayS: number;
  onsetS: number;
  /** 0-based group; a group holds at most RESONANCE.maxVoices voices. */
  group: number;
}

export interface ResonanceDescriptor {
  version: typeof RESONANCE_MAPPING_VERSION;
  sceneFingerprint: string;
  voices: ResonanceVoice[];
  durationS: number;
  mapping: {
    basis: 'position';
    measured: false;
    note: string;
    /** Stones left out because a number in them was not finite or the outline was empty. */
    skipped: string[];
    /** The balance verdict, passed through untouched: it never changes the voices. */
    verdict?: string;
  };
}

/** The parts of a stone the mapping reads. A validated recipe v3 stone always has them. */
export type ResonanceStone = Pick<StoneSpec, 'id' | 'material' | 'vertices' | 'x' | 'y' | 'angle'> & Partial<Pick<StoneSpec, 'kind' | 'asset'>>;

const NOTE = 'Structure mapped to sound (creative, position-based). Not a measured resonance of real rock.';

/** Every note of the scale from minHz to maxHz inclusive (16 notes for A2…A5). */
export const LADDER: readonly number[] = (() => {
  const out: number[] = [];
  for (let octave = 0; ; octave += 1) {
    for (const s of RESONANCE.scale) {
      const hz = RESONANCE.minHz * 2 ** ((octave * 12 + s) / 12);
      if (hz > RESONANCE.maxHz + 1e-6) return out;
      out.push(Math.round(hz * 1000) / 1000);
    }
  }
})();

const TIMBRES: Record<ResonanceTimbre, { partials: ResonancePartial[]; decayS: number; brightPartial: number }> = {
  // Free-bar-like ratios for a hard, ringing stone; numbers are by ear, not measured.
  stone: { partials: [{ ratio: 1, gain: 1 }, { ratio: 2.76, gain: 0.32 }, { ratio: 5.4, gain: 0.1 }], decayS: 4.2, brightPartial: 2 },
  // Rounder: nearly harmonic, weaker upper partials, a little shorter.
  sandstone: { partials: [{ ratio: 1, gain: 1 }, { ratio: 2, gain: 0.22 }, { ratio: 3.01, gain: 0.06 }], decayS: 3.2, brightPartial: 2 },
  // Short and warm.
  wood: { partials: [{ ratio: 1, gain: 1 }, { ratio: 3.9, gain: 0.12 }], decayS: 1.3, brightPartial: 1 },
};

export function timbreOf(m: Material): ResonanceTimbre {
  return m === 'wood' ? 'wood' : m === 'sandstone' ? 'sandstone' : 'stone';
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (v: number, d = 1e4) => Math.round(v * d) / d || 0;
/** 0.1 mm and 0.001 rad grids for the fingerprint. */
const mm10 = (v: number) => Math.round(v * 1e4);
const mrad = (v: number) => Math.round(v * 1e3);

/** FNV-1a 32-bit, twice with different offsets → 16 hex characters. Same on every platform. */
function fingerprintOf(text: string): string {
  const run = (offset: number) => {
    let h = offset >>> 0;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  return run(0x811c9dc5) + run(0x050c5d1f);
}

/** The canonical text of the inputs that decide the sound. Stones by id; title, fixed, kind and order are out. */
export function canonicalScene(stones: readonly ResonanceStone[]): string {
  const rows = [...stones]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((s) => [
      s.id,
      s.material,
      s.asset ? `${s.asset.id}@${s.asset.version}x${mm10(s.asset.scale)}${s.asset.mirror ? 'm' : ''}` : '-',
      mm10(s.x), mm10(s.y), mrad(s.angle),
      s.vertices.map((v) => `${mm10(v[0])},${mm10(v[1])}`).join(' '),
    ].join('|'));
  return `${RESONANCE_MAPPING_VERSION}\n${rows.join('\n')}`;
}

/** Heavier → lower. Log of 2D mass inside [massLo, massHi] onto the ladder, top to bottom. */
export function stepForMass(mass: number): number {
  const lo = Math.log(RESONANCE.massLo), hi = Math.log(RESONANCE.massHi);
  const t = clamp((Math.log(Math.max(mass, 1e-9)) - lo) / (hi - lo), 0, 1);
  return clamp(Math.round((1 - t) * (LADDER.length - 1)), 0, LADDER.length - 1);
}

export function panForX(x: number): number {
  return round(clamp(x / RESONANCE.panSpanM, -1, 1) * RESONANCE.panLimit, 1e3);
}

/**
 * The descriptor for a scene. `options.verdict` is copied to metadata only.
 * Pure: no engine, no DOM, no randomness, no clock.
 */
export function resonanceOf(stones: readonly ResonanceStone[], options: { verdict?: string } = {}): ResonanceDescriptor {
  const skipped: string[] = [];
  const usable = stones.filter((s) => {
    const ok = typeof s.id === 'string' && finite(s.x) && finite(s.y) && finite(s.angle)
      && Array.isArray(s.vertices) && s.vertices.length >= 3 && s.vertices.every((v: Vec) => finite(v[0]) && finite(v[1]));
    if (!ok) skipped.push(String(s.id));
    return ok;
  });

  // Mass from the stored outline (for a compound natural object, its concave outline; massOf
  // handles any simple polygon). Density is the physics table, so wood is light and sounds higher.
  const measured = usable
    .map((s) => ({ s, mass: massOf(s.vertices, PHYSICS.density[s.material] ?? PHYSICS.density.basalt).mass }))
    .filter(({ s, mass }) => {
      const ok = finite(mass) && mass > 0;
      if (!ok) skipped.push(s.id);
      return ok;
    });

  // Play order: bottom to top (centre y), then left to right, then id. Independent of array order.
  measured.sort((a, b) => round(a.s.y) - round(b.s.y) || round(a.s.x) - round(b.s.x) || (a.s.id < b.s.id ? -1 : a.s.id > b.s.id ? 1 : 0));

  // Pitch from mass; a stone that lands on a step already taken moves to the nearest free step
  // (up first) so different stones stay distinguishable while there are free steps.
  const taken = new Set<number>();
  const top = LADDER.length - 1;
  const steps = measured.map(({ mass }) => {
    const want = stepForMass(mass);
    let step = want;
    for (let d = 1; taken.has(step) && d <= top; d += 1) {
      if (want + d <= top && !taken.has(want + d)) step = want + d;
      else if (want - d >= 0 && !taken.has(want - d)) step = want - d;
    }
    taken.add(step);
    return step;
  });

  const n = measured.length;
  const groups = Math.ceil(n / RESONANCE.maxVoices);
  const perGroup = Math.min(n, RESONANCE.maxVoices);
  const gainCap = perGroup ? Math.min(RESONANCE.maxVoiceGain, RESONANCE.groupGainSum / perGroup) : 0;
  const masses = measured.map((m) => m.mass);
  const mMin = Math.min(...masses), mMax = Math.max(...masses);

  const decays = measured.map(({ s, mass }) => {
    const base = TIMBRES[timbreOf(s.material)].decayS;
    const t = clamp(Math.log(Math.max(mass, RESONANCE.massLo) / RESONANCE.massLo) / Math.log(RESONANCE.massHi / RESONANCE.massLo), 0, 1);
    return round(base * (0.8 + 0.4 * t), 1e3); // bigger rings a little longer
  });

  // Onsets: an even step inside each group; the next group starts after the previous one has rung.
  const maxDecay = n ? Math.max(...decays) : 0;
  const lastInGroup = perGroup ? perGroup - 1 : 0;
  const groupBudget = RESONANCE.maxDurationS / Math.max(groups, 1);
  const stepS = lastInGroup > 0
    ? clamp((groupBudget - RESONANCE.firstOnsetS - maxDecay - RESONANCE.tailS) / lastInGroup, 0.12, RESONANCE.onsetStepS)
    : 0;
  const groupLen = RESONANCE.firstOnsetS + lastInGroup * stepS + maxDecay;

  const voices: ResonanceVoice[] = measured.map(({ s, mass }, i) => {
    const group = Math.floor(i / RESONANCE.maxVoices);
    const timbre = timbreOf(s.material);
    const lean = clamp(Math.abs(s.angle) / RESONANCE.angleFull, 0, 1);
    const spec = TIMBRES[timbre];
    const partials = spec.partials.map((p, k) => ({ ratio: p.ratio, gain: round(k === spec.brightPartial ? p.gain * (1 + 0.5 * lean) : p.gain, 1e3) }));
    const weight = mMax > mMin ? 0.7 + 0.3 * (Math.log(mass / mMin) / Math.log(mMax / mMin)) : 1;
    return {
      objectId: s.id,
      material: s.material,
      frequencyHz: LADDER[steps[i]],
      step: steps[i],
      gain: round(gainCap * weight, 1e3),
      pan: panForX(s.x),
      timbre,
      partials,
      decayS: decays[i],
      onsetS: round(group * groupLen + RESONANCE.firstOnsetS + (i % RESONANCE.maxVoices) * stepS, 1e3),
      group,
    };
  });

  const end = voices.reduce((t, v) => Math.max(t, v.onsetS + v.decayS), 0) + RESONANCE.tailS;
  const durationS = n ? round(clamp(end, RESONANCE.minDurationS, Math.max(RESONANCE.maxDurationS, end)), 1e3) : 0;

  return {
    version: RESONANCE_MAPPING_VERSION,
    sceneFingerprint: fingerprintOf(canonicalScene(usable)),
    voices,
    durationS,
    mapping: { basis: 'position', measured: false, note: NOTE, skipped, ...(options.verdict ? { verdict: options.verdict } : {}) },
  };
}
