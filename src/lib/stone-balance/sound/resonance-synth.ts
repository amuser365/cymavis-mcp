// Rock Balancing — RB5 S2: schedules one phrase of a resonance descriptor as Web Audio nodes.
// Sine partials with a short attack and an exponential ring-out; no samples, no timers: every
// start and stop is set ahead on the audio clock. Works on an AudioContext (the engine) and on an
// OfflineAudioContext (peak and headroom checks), so both hear exactly the same graph.
//
//   per partial: oscillator → envelope gain ┐
//                                           ├→ voice panner → dest (the player's fader)

import type { ResonanceDescriptor } from './resonance';

/** Attack ≥ 20 ms so a voice never clicks in (RB5 S0 §2.2). */
export const ATTACK_S = 0.03;
/** Time constant per decay: the envelope falls 60 dB over decayS (ln 1000 ≈ 6.91). */
export const TAU_PER_DECAY = 1 / Math.log(1000);
/** Upper partials ring out faster: partial k lasts decayS / (1 + PARTIAL_DAMP·k). */
const PARTIAL_DAMP = 0.7;
/** After the ring-out the oscillator stops; by then it is ~60 dB down (no click). */
const STOP_PAD_S = 0.05;

export interface ResonancePhrase {
  /** Audio-clock time the phrase was placed at. */
  t0: number;
  /** When the phrase's last oscillator stops (t0 + the longest ring-out). */
  end: number;
  oscillators: number;
  nodes: number;
  /** Stop everything at time t (already-ended oscillators are skipped). */
  stopAt(t: number): void;
  /** Stop at once and let every node go (dispose). */
  release(): void;
}

export interface PhraseHooks {
  /** Called once per oscillator when it ends (after its nodes are disconnected). */
  onOscillatorEnded?: () => void;
}

/**
 * Place every voice of the descriptor on `ctx`, starting at `t0`, into `dest`.
 * The descriptor's gains are used as they are; the bus level and the visitor's slider sit after `dest`.
 */
export function scheduleResonance(ctx: BaseAudioContext, dest: AudioNode, d: ResonanceDescriptor, t0: number, hooks: PhraseHooks = {}): ResonancePhrase {
  const live = new Set<{ osc: OscillatorNode; env: GainNode; pan: StereoPannerNode; stop: number }>();
  const panners = new Set<StereoPannerNode>();
  let end = t0;
  let nodes = 0;

  for (const v of d.voices) {
    const on = t0 + v.onsetS;
    const pan = ctx.createStereoPanner();
    pan.pan.value = v.pan;
    pan.connect(dest);
    panners.add(pan);
    nodes += 1;
    let left = v.partials.length;
    v.partials.forEach((p, k) => {
      const decay = v.decayS / (1 + PARTIAL_DAMP * k);
      const peak = v.gain * p.gain;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = v.frequencyHz * p.ratio;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, on);
      env.gain.linearRampToValueAtTime(peak, on + ATTACK_S);
      env.gain.setTargetAtTime(0, on + ATTACK_S, decay * TAU_PER_DECAY);
      osc.connect(env);
      env.connect(pan);
      const stop = on + ATTACK_S + decay + STOP_PAD_S;
      osc.start(on);
      osc.stop(stop);
      end = Math.max(end, stop);
      nodes += 2;
      const entry = { osc, env, pan, stop };
      live.add(entry);
      osc.onended = () => {
        if (!live.delete(entry)) return;
        osc.disconnect();
        env.disconnect();
        left -= 1;
        if (left === 0) { pan.disconnect(); panners.delete(pan); }
        hooks.onOscillatorEnded?.();
      };
    });
  }

  return {
    t0,
    end,
    oscillators: live.size,
    nodes,
    stopAt(t: number) {
      // A second stop() replaces the first, so only ever move a stop earlier, never later.
      for (const entry of live) {
        if (t >= entry.stop) continue;
        entry.stop = t;
        try { entry.osc.stop(t); } catch { /* already stopped */ }
      }
    },
    release() {
      for (const { osc, env } of live) {
        osc.onended = null;
        try { osc.stop(); } catch { /* already stopped */ }
        osc.disconnect();
        env.disconnect();
        hooks.onOscillatorEnded?.();
      }
      live.clear();
      for (const pan of panners) pan.disconnect();
      panners.clear();
    },
  };
}
