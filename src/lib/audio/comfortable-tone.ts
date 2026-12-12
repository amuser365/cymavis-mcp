import { AudioMasterChain } from './master-chain';
import { createImpulseResponse, createNoiseSource, type NoiseColour } from './noise';
import { loadOneShot, loadRecordingLoop, preloadRecording } from './recording-loop';
import {
  PROTOTYPE_FREQUENCIES,
  SCENE_SECONDS,
  foldToAnchor,
  referenceGainFor,
  targetMarkerGain,
} from './comfortable-tone-math';

export {
  PROTOTYPE_FREQUENCIES,
  SCENE_SECONDS,
  foldToAnchor,
  referenceGainFor,
  targetMarkerGain,
} from './comfortable-tone-math';

export type ListeningMode = 'reference' | 'soft';
export const SOUNDSCAPE_IDS = ['night-sky', 'campfire', 'deep-space', 'deep-sea'] as const;
export type SoundscapeId = (typeof SOUNDSCAPE_IDS)[number];

type Stoppable = AudioBufferSourceNode | OscillatorNode;

interface SoftVoice {
  anchorOsc: OscillatorNode;
  anchorGain: GainNode;
  marker: OscillatorNode;
  markerGain: GainNode;
  anchor: number;
}

/** A self-hosted field recording that replaces the synthesized ambience once it has loaded. */
export interface SceneRecording {
  url: string;
  /** Level after loudness normalisation (1 = reference loudness). */
  gain: number;
}

export interface PlaySceneOptions {
  /** Orbit-only wind texture; does not add a scene to the shared meditation catalog. */
  ambience?: 'wind';
  recording?: SceneRecording;
  /** A second looped recording layered over the bed (e.g. a quiet mantra); it does not replace anything. */
  overlay?: SceneRecording;
}

interface Session {
  voice?: SoftVoice;
  /** When and where the looped recording started, so a scene can follow it. */
  bed?: { startedAt: number; offset: number; length: number };
  /** Synthesized ambience retired in favour of a recording: stop scheduling its events. */
  bedRetired?: boolean;
  gain: GainNode;
  toneGain: GainNode;
  ambienceGain: GainNode;
  sources: Stoppable[];
  nodes: AudioNode[];
  timers: number[];
}

export class ComfortableAudioEngine {
  private context: AudioContext | null = null;
  private master: AudioMasterChain | null = null;
  private current: Session | null = null;
  private volume = 0.3;
  private toneLevel = 0.32;
  private ambienceLevel = 1;

  get analyser() {
    return this.master?.analyser ?? null;
  }

  getOutputStream() {
    return this.master?.outputStream ?? null;
  }

  /** Seconds into the scene's looped recording and its length; null until it plays. */
  getRecordingPosition(): { at: number; length: number } | null {
    const bed = this.current?.bed;
    if (!bed || !this.context) return null;
    return { at: (bed.offset + this.context.currentTime - bed.startedAt) % bed.length, length: bed.length };
  }

  private ensure() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = new AudioMasterChain(this.context, this.volume);
    }
    void this.context.resume();
    return this.context;
  }

  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(0.7, value));
    this.master?.setVolume(this.volume);
  }

  setLayerVolumes(tone: number, ambience: number) {
    this.toneLevel = Math.max(0, Math.min(1, tone));
    this.ambienceLevel = Math.max(0, Math.min(1, ambience));
    if (!this.current || !this.context) return;
    const now = this.context.currentTime;
    this.current.toneGain.gain.setTargetAtTime(this.toneLevel, now, 0.12);
    this.current.ambienceGain.gain.setTargetAtTime(this.ambienceLevel, now, 0.12);
  }

  private beginSession(fadeIn = 0.9, toneLevel = this.toneLevel) {
    const context = this.ensure();
    this.stop(0.35);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, context.currentTime + fadeIn);
    gain.connect(this.master!.input);
    const toneGain = context.createGain();
    const ambienceGain = context.createGain();
    toneGain.gain.value = toneLevel;
    ambienceGain.gain.value = this.ambienceLevel;
    toneGain.connect(gain);
    ambienceGain.connect(gain);
    const session: Session = {
      gain,
      toneGain,
      ambienceGain,
      sources: [],
      nodes: [gain, toneGain, ambienceGain],
      timers: [],
    };
    this.current = session;
    return { context, session };
  }

  private addSource<T extends Stoppable>(session: Session, source: T) {
    session.sources.push(source);
    return source;
  }

  private addNode<T extends AudioNode>(session: Session, node: T) {
    session.nodes.push(node);
    return node;
  }

  private routeWithReverb(session: Session, input: AudioNode, output: AudioNode, wet = 0.2, seconds = 3.4) {
    const context = this.context!;
    const dryGain = this.addNode(session, context.createGain());
    const wetGain = this.addNode(session, context.createGain());
    const convolver = this.addNode(session, context.createConvolver());
    dryGain.gain.value = 1 - wet * 0.35;
    wetGain.gain.value = wet;
    convolver.buffer = createImpulseResponse(context, seconds);
    input.connect(dryGain);
    dryGain.connect(output);
    input.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(output);
  }

  private addFilteredNoise(
    session: Session,
    output: AudioNode,
    colour: NoiseColour,
    level: number,
    lowpass: number,
    highpass: number,
  ) {
    const context = this.context!;
    const source = this.addSource(session, createNoiseSource(context, colour));
    const high = this.addNode(session, context.createBiquadFilter());
    const low = this.addNode(session, context.createBiquadFilter());
    const gain = this.addNode(session, context.createGain());
    high.type = 'highpass';
    high.frequency.value = highpass;
    high.Q.value = 0.4;
    low.type = 'lowpass';
    low.frequency.value = lowpass;
    low.Q.value = 0.35;
    gain.gain.value = level;
    source.connect(high);
    high.connect(low);
    low.connect(gain);
    gain.connect(output);
    source.start();
  }

  private addSoftVoice(
    session: Session,
    frequency: number,
    toneOutput: AudioNode,
    textureOutput: AudioNode,
    level = 1,
    reverb = 0.2,
  ) {
    const context = this.context!;
    const now = context.currentTime;
    const anchor = foldToAnchor(frequency);
    const voiceBus = this.addNode(session, context.createGain());
    const toneBus = this.addNode(session, context.createGain());
    const anchorGain = this.addNode(session, context.createGain());
    const markerGain = this.addNode(session, context.createGain());
    voiceBus.gain.value = level;
    anchorGain.gain.value = 0.22;
    // The marker always exists (silent when it equals the anchor) so the frequency can glide later.
    markerGain.gain.value = Math.abs(anchor - frequency) > 0.1 ? targetMarkerGain(frequency) : 0;

    const anchorOsc = this.addSource(session, context.createOscillator());
    anchorOsc.type = 'sine';
    anchorOsc.frequency.value = anchor;
    anchorOsc.connect(anchorGain);
    anchorGain.connect(toneBus);
    anchorOsc.start(now);

    const marker = this.addSource(session, context.createOscillator());
    marker.type = 'sine';
    marker.frequency.value = frequency;
    marker.connect(markerGain);
    markerGain.connect(toneBus);
    marker.start(now);
    session.voice = { anchorOsc, anchorGain, marker, markerGain, anchor };

    // A very slow, shallow movement keeps the tone alive without creating a rhythmic pulse.
    const lfo = this.addSource(session, context.createOscillator());
    const lfoDepth = this.addNode(session, context.createGain());
    lfo.frequency.value = 0.047;
    lfoDepth.gain.value = 0.018;
    lfo.connect(lfoDepth);
    lfoDepth.connect(anchorGain.gain);
    lfo.start(now);

    this.addFilteredNoise(session, textureOutput, 'pink', 0.055, 2300, 55);
    this.routeWithReverb(session, toneBus, voiceBus, reverb, 3.8);
    voiceBus.connect(toneOutput);
  }

  playTone(frequency: number, mode: ListeningMode) {
    const { context, session } = this.beginSession(mode === 'soft' ? 1.2 : 0.12, mode === 'reference' ? 1 : this.toneLevel);
    if (mode === 'soft') {
      this.addSoftVoice(session, frequency, session.toneGain, session.ambienceGain, 1, 0.22);
      return;
    }

    const oscillator = this.addSource(session, context.createOscillator());
    const gain = this.addNode(session, context.createGain());
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.value = referenceGainFor(frequency);
    oscillator.connect(gain);
    gain.connect(session.toneGain);
    oscillator.start();
  }

  /**
   * Changes the centre frequency of the playing scene without restarting it.
   * Returns false when nothing is playing (the caller can start a new scene instead).
   */
  setFrequency(frequency: number, glideSeconds = 0.12) {
    const voice = this.current?.voice;
    const context = this.context;
    if (!voice || !context) return false;
    const now = context.currentTime;
    const tau = Math.max(0.01, glideSeconds);
    const anchor = foldToAnchor(frequency);
    const ratio = anchor / voice.anchor;
    if (ratio > 0.75 && ratio < 1.33) {
      voice.anchorOsc.frequency.setTargetAtTime(anchor, now, tau);
    } else {
      // The folded anchor jumped an octave: dip it briefly instead of sweeping across the octave.
      voice.anchorGain.gain.cancelScheduledValues(now);
      voice.anchorGain.gain.setTargetAtTime(0, now, 0.04);
      voice.anchorOsc.frequency.setValueAtTime(anchor, now + 0.16);
      voice.anchorGain.gain.setTargetAtTime(0.22, now + 0.16, 0.08);
    }
    voice.anchor = anchor;
    voice.marker.frequency.setTargetAtTime(frequency, now, tau);
    const markerLevel = Math.abs(anchor - frequency) > 0.1 ? targetMarkerGain(frequency) : 0;
    voice.markerGain.gain.setTargetAtTime(markerLevel, now, tau);
    return true;
  }

  private addSlowStereoMotion(session: Session, input: AudioNode, output: AudioNode, depth = 0.28) {
    const context = this.context!;
    const panner = this.addNode(session, context.createStereoPanner());
    const lfo = this.addSource(session, context.createOscillator());
    const lfoGain = this.addNode(session, context.createGain());
    panner.pan.value = 0;
    lfo.frequency.value = 0.012;
    lfoGain.gain.value = depth;
    lfo.connect(lfoGain);
    lfoGain.connect(panner.pan);
    input.connect(panner);
    panner.connect(output);
    lfo.start();
  }

  private schedule(session: Session, callback: () => void, minMs: number, maxMs: number, immediate = false) {
    const run = () => {
      if (this.current !== session || session.bedRetired) return;
      callback();
      const delay = minMs + Math.random() * Math.max(0, maxMs - minMs);
      session.timers.push(window.setTimeout(run, delay));
    };
    if (immediate) run();
    else session.timers.push(window.setTimeout(run, minMs + Math.random() * Math.max(0, maxMs - minMs)));
  }

  private addAuroraTexture(session: Session, output: AudioNode) {
    const context = this.context!;
    const noise = this.addSource(session, createNoiseSource(context, 'pink'));
    const filter = this.addNode(session, context.createBiquadFilter());
    const gain = this.addNode(session, context.createGain());
    const panner = this.addNode(session, context.createStereoPanner());
    const filterLfo = this.addSource(session, context.createOscillator());
    const filterDepth = this.addNode(session, context.createGain());
    const panLfo = this.addSource(session, context.createOscillator());
    const panDepth = this.addNode(session, context.createGain());

    filter.type = 'bandpass';
    filter.frequency.value = 920;
    filter.Q.value = 0.55;
    gain.gain.value = 0.052;
    filterLfo.frequency.value = 0.017;
    filterDepth.gain.value = 620;
    panLfo.frequency.value = 0.009;
    panDepth.gain.value = 0.42;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(output);
    filterLfo.connect(filterDepth);
    filterDepth.connect(filter.frequency);
    panLfo.connect(panDepth);
    panDepth.connect(panner.pan);
    noise.start();
    filterLfo.start();
    panLfo.start();
  }

  private strikeBowl(session: Session, output: AudioNode, baseFrequency: number, level = 0.7) {
    const context = this.context!;
    const now = context.currentTime + 0.02;
    const bus = this.addNode(session, context.createGain());
    const partials = [
      [1, 0.28, 12],
      [2.71, 0.12, 7],
      [5.15, 0.045, 3.5],
    ] as const;

    for (const [ratio, partialLevel, decay] of partials) {
      const frequency = baseFrequency * ratio;
      if (frequency > 12000) continue;
      const gain = this.addNode(session, context.createGain());
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(partialLevel * level, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      gain.connect(bus);
      for (const offset of [-0.35, 0.35]) {
        const oscillator = this.addSource(session, context.createOscillator());
        oscillator.frequency.value = frequency + offset;
        oscillator.connect(gain);
        oscillator.start(now);
        oscillator.stop(now + decay + 0.1);
      }
    }

    this.routeWithReverb(session, bus, output, 0.38, 4.8);
  }

  private addCampfireCrackle(session: Session, output: AudioNode) {
    const context = this.context!;
    const burst = (large = false) => {
      if (this.current !== session) return;
      const duration = large ? 0.08 + Math.random() * 0.08 : 0.012 + Math.random() * 0.035;
      const length = Math.floor(context.sampleRate * duration);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const envelope = Math.pow(1 - i / length, large ? 2.4 : 4.2);
        data[i] = (Math.random() * 2 - 1) * envelope;
      }
      const source = this.addSource(session, context.createBufferSource());
      const filter = this.addNode(session, context.createBiquadFilter());
      const gain = this.addNode(session, context.createGain());
      filter.type = 'bandpass';
      filter.frequency.value = large ? 240 + Math.random() * 420 : 1500 + Math.random() * 3200;
      filter.Q.value = large ? 0.7 : 1.1 + Math.random() * 2.2;
      gain.gain.value = large ? 0.075 + Math.random() * 0.055 : 0.018 + Math.random() * 0.042;
      source.buffer = buffer;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(output);
      source.start();
    };
    const smallCluster = () => {
      const count = 1 + Math.floor(Math.random() * 3);
      for (let index = 0; index < count; index++) {
        session.timers.push(window.setTimeout(() => burst(false), index * (35 + Math.random() * 90)));
      }
    };
    this.schedule(session, smallCluster, 180, 950, true);
    this.schedule(session, () => burst(true), 4_800, 13_000);
  }

  private addDeepSpaceSignals(session: Session, output: AudioNode) {
    const context = this.context!;
    const signal = () => {
      const now = context.currentTime + 0.04;
      const duration = 5 + Math.random() * 6;
      const oscillator = this.addSource(session, context.createOscillator());
      const gain = this.addNode(session, context.createGain());
      const panner = this.addNode(session, context.createStereoPanner());
      const ascending = Math.random() > 0.45;
      const from = ascending ? 55 + Math.random() * 85 : 420 + Math.random() * 420;
      const to = ascending ? 340 + Math.random() * 620 : 65 + Math.random() * 95;
      oscillator.type = Math.random() > 0.7 ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime(from, now);
      oscillator.frequency.exponentialRampToValueAtTime(to, now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.032 + Math.random() * 0.028, now + duration * 0.3);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      panner.pan.value = -0.7 + Math.random() * 1.4;
      oscillator.connect(gain);
      gain.connect(panner);
      this.routeWithReverb(session, panner, output, 0.48, 5.4);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.1);
    };
    this.schedule(session, signal, 4_000, 10_500, true);
  }

  private addDeepSeaCalls(session: Session, output: AudioNode) {
    const context = this.context!;
    const call = () => {
      const now = context.currentTime + 0.04;
      const duration = 6 + Math.random() * 5;
      const bus = this.addNode(session, context.createGain());
      const panner = this.addNode(session, context.createStereoPanner());
      bus.gain.setValueAtTime(0.0001, now);
      bus.gain.exponentialRampToValueAtTime(0.075, now + duration * 0.28);
      bus.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      panner.pan.value = -0.45 + Math.random() * 0.9;
      bus.connect(panner);
      this.routeWithReverb(session, panner, output, 0.38, 4.6);

      const start = 75 + Math.random() * 55;
      for (const [ratio, level] of [[1, 1], [2.03, 0.28]] as const) {
        const oscillator = this.addSource(session, context.createOscillator());
        const partialGain = this.addNode(session, context.createGain());
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(start * ratio, now);
        oscillator.frequency.exponentialRampToValueAtTime((start + 70 + Math.random() * 65) * ratio, now + duration * 0.42);
        oscillator.frequency.exponentialRampToValueAtTime((start * 0.78) * ratio, now + duration);
        partialGain.gain.value = level;
        oscillator.connect(partialGain);
        partialGain.connect(bus);
        oscillator.start(now);
        oscillator.stop(now + duration + 0.1);
      }
    };
    this.schedule(session, call, 8_000, 19_000, true);
  }

  private addRecordingBed(session: Session, recording: SceneRecording, output: AudioNode, synthesizedBed: GainNode | null) {
    const context = this.context!;
    loadRecordingLoop(context, recording.url)
      .then((buffer) => {
        if (this.current !== session) return;
        const now = context.currentTime;
        const source = this.addSource(session, context.createBufferSource());
        const gain = this.addNode(session, context.createGain());
        source.buffer = buffer;
        source.loop = true;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, recording.gain), now + 2.5);
        source.connect(gain);
        gain.connect(output);
        // Start somewhere inside the loop so repeated sessions don't always open identically.
        const offset = Math.random() * buffer.duration * 0.8;
        source.start(now, offset);
        if (!synthesizedBed) return;
        session.bed = { startedAt: now, offset, length: buffer.duration };
        synthesizedBed.gain.setTargetAtTime(0, now, 0.8);
        session.timers.push(window.setTimeout(() => { session.bedRetired = true; }, 4000));
      })
      .catch(() => {
        // Offline or blocked: the synthesized ambience simply keeps playing.
      });
  }

  playScene(
    scene: SoundscapeId,
    frequency = 528,
    onComplete?: () => void,
    durationSeconds = SCENE_SECONDS,
    options: PlaySceneOptions = {},
  ) {
    const { context, session } = this.beginSession(2.2);
    const outputBus = this.addNode(session, context.createGain());
    outputBus.gain.value = scene === 'deep-space' || scene === 'deep-sea' ? 0.82 : 0.9;
    outputBus.connect(session.ambienceGain);
    // Synthesized ambience lives on its own bus so a recording can replace it without touching the tone.
    const sceneBus = this.addNode(session, context.createGain());
    sceneBus.connect(outputBus);
    if (options.recording) this.addRecordingBed(session, options.recording, session.ambienceGain, sceneBus);
    if (options.overlay) this.addRecordingBed(session, options.overlay, session.ambienceGain, null);

    if (options.ambience === 'wind') {
      const gust = this.addNode(session, context.createGain());
      gust.gain.value = 0.7;
      const lfo = this.addSource(session, context.createOscillator());
      const depth = this.addNode(session, context.createGain());
      lfo.frequency.value = 0.075;
      depth.gain.value = 0.2;
      lfo.connect(depth); depth.connect(gust.gain);
      this.addFilteredNoise(session, gust, 'brown', 0.12, 1050, 45);
      this.addFilteredNoise(session, gust, 'pink', 0.025, 1800, 220);
      this.addSoftVoice(session, frequency, session.toneGain, gust, 0.24, 0.08);
      this.addSlowStereoMotion(session, gust, sceneBus, 0.16);
      lfo.start();
    } else if (scene === 'night-sky') {
      const movingBus = this.addNode(session, context.createGain());
      this.addFilteredNoise(session, movingBus, 'pink', 0.055, 3000, 70);
      this.addSoftVoice(session, frequency, session.toneGain, movingBus, 0.68, 0.34);
      this.addAuroraTexture(session, movingBus);
      this.addSlowStereoMotion(session, movingBus, sceneBus, 0.22);
    } else if (scene === 'campfire') {
      this.addFilteredNoise(session, sceneBus, 'brown', 0.105, 1350, 38);
      this.addSoftVoice(session, frequency, session.toneGain, sceneBus, 0.3, 0.1);
      this.addCampfireCrackle(session, sceneBus);
    } else if (scene === 'deep-space') {
      this.addFilteredNoise(session, sceneBus, 'brown', 0.06, 850, 28);
      this.addSoftVoice(session, frequency, session.toneGain, sceneBus, 0.42, 0.45);
      this.addDeepSpaceSignals(session, sceneBus);
    } else {
      this.addFilteredNoise(session, sceneBus, 'brown', 0.105, 720, 22);
      this.addFilteredNoise(session, sceneBus, 'pink', 0.03, 2400, 480);
      this.addSoftVoice(session, frequency, session.toneGain, sceneBus, 0.24, 0.34);
      this.addDeepSeaCalls(session, sceneBus);
    }

    if (durationSeconds > 0) {
      session.timers.push(
        window.setTimeout(() => {
          if (this.current !== session) return;
          this.stop(3.5);
          onComplete?.();
        }, durationSeconds * 1000),
      );
    }
  }

  /**
   * Plays a one-shot (e.g. a bell) through the master chain, outside any scene session,
   * so it keeps ringing while a scene fades out. Follows the master volume and mute.
   */
  playOneShot(url: string, level = 0.5) {
    const context = this.ensure();
    const master = this.master!;
    loadOneShot(context, url)
      .then((buffer) => {
        if (this.context !== context) return;
        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = buffer;
        gain.gain.value = level;
        source.connect(gain);
        gain.connect(master.input);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        source.start();
      })
      .catch(() => {
        // A missing bell never blocks the session.
      });
  }

  /** Downloads a one-shot ahead of time (no AudioContext needed before a user gesture). */
  preloadOneShot(url: string) {
    preloadRecording(url);
  }

  fadeOut(seconds = 3, onComplete?: () => void) {
    this.stop(seconds);
    if (onComplete) window.setTimeout(onComplete, seconds * 1000);
  }

  stop(fadeSeconds = 0.5) {
    const session = this.current;
    const context = this.context;
    if (!session || !context) return;
    this.current = null;
    session.timers.forEach((timer) => {
      window.clearTimeout(timer);
      window.clearInterval(timer);
    });
    const now = context.currentTime;
    session.gain.gain.cancelScheduledValues(now);
    session.gain.gain.setValueAtTime(Math.max(0.0001, session.gain.gain.value), now);
    session.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
    window.setTimeout(() => {
      session.sources.forEach((source) => {
        try {
          source.stop();
        } catch {
          // A finite bowl partial may already have stopped.
        }
      });
      session.nodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // Already disconnected.
        }
      });
    }, (fadeSeconds + 0.15) * 1000);
  }

  dispose() {
    this.stop(0.05);
    window.setTimeout(() => {
      this.master?.dispose();
      void this.context?.close();
      this.context = null;
      this.master = null;
    }, 100);
  }
}
