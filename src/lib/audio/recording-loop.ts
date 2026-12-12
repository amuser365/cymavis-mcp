/**
 * Field-recording beds for ambient scenes.
 * Files are self-hosted (no third-party streaming). Each one is turned into a seamless loop
 * with an equal-power crossfade and normalised to a common loudness so scene levels stay predictable.
 */

const TARGET_RMS = 0.1;
// Float buffers don't clip; the master compressor and volume tame transients downstream.
// A low ceiling would let a few loud crackles make the whole campfire quiet.
const PEAK_CEILING = 4;
const CROSSFADE_SECONDS = 1.6;

const encoded = new Map<string, Promise<ArrayBuffer>>();
// Decoded stereo PCM is large (≈60 MB for 3 min), so only the two most recent loops are kept
// (a scene bed plus an optional overlay such as a mantra).
const MAX_DECODED = 2;
const decoded = new Map<string, Promise<AudioBuffer>>();
const oneShots = new Map<string, Promise<AudioBuffer>>();

/**
 * Optional off-thread seam step (RB4-S6-D). Given the decoded channels (copies the caller may take over), resolves with
 * exactly what makeSeamlessChannels would return. Rejecting with a SeamCancelled error drops the load; any other
 * rejection runs the step here once instead. Supplied by the caller (Rock Balancing passes seamInWorker from
 * seam-worker.ts), so this module keeps no worker of its own and its default behaviour is unchanged.
 */
export type OffThreadSeam = (channels: Float32Array[], sampleRate: number, crossfadeSeconds: number) => Promise<Float32Array<ArrayBuffer>[]>;
export class SeamCancelled extends Error {
  constructor() { super('seam step cancelled'); this.name = 'SeamCancelled'; }
}
export interface RecordingLoopOptions {
  /** Do the seam/loudness step off the main thread. Same samples; falls back to this thread once on failure. */
  offThread?: OffThreadSeam;
  /** Processed loops kept (least recently used dropped) when this call adds one. Default MAX_DECODED. */
  keep?: number;
}

/** Development counters (RB4-S6-D measurements). Cheap; nothing reads them in the product. */
interface LoopJob { url: string; path: 'main' | 'off' | 'fallback'; decodeMs: number; copyMs: number; seamMs: number; buildMs: number; totalMs: number; bytes: number }
const counts = { hits: 0, misses: 0, evictions: 0, main: 0, off: 0, fallbacks: 0, cancelled: 0, inflight: 0 };
const bytesOf = new Map<string, number>();
const jobs: LoopJob[] = [];
export function recordingLoopStats() {
  let bytes = 0;
  for (const n of bytesOf.values()) bytes += n;
  return { ...counts, cached: decoded.size, cachedUrls: [...decoded.keys()], bytes, jobs: jobs.slice(-60) };
}

function fetchEncoded(url: string) {
  let pending = encoded.get(url);
  if (!pending) {
    pending = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`Recording ${url} returned ${response.status}`);
      return response.arrayBuffer();
    });
    pending.catch(() => encoded.delete(url));
    encoded.set(url, pending);
  }
  return pending;
}

/** Starts downloading a recording ahead of playback (e.g. when a scene is selected). */
export function preloadRecording(url: string) {
  void fetchEncoded(url).catch(() => undefined);
}

/** Pure PCM step, exported for tests: crossfades the tail into the head and evens out loudness. */
export function makeSeamlessChannels(channels: Float32Array[], sampleRate: number, crossfadeSeconds = CROSSFADE_SECONDS) {
  const length = channels[0]?.length ?? 0;
  const fade = Math.min(Math.floor(sampleRate * crossfadeSeconds), Math.floor(length / 4));
  const outputLength = length - fade;
  let squareSum = 0;
  let peak = 0;
  const output = channels.map((input) => {
    const result = new Float32Array(outputLength);
    for (let index = 0; index < outputLength; index++) {
      let value = input[index];
      if (index < fade) {
        // Equal-power: the loop restarts on the tail and blends into the head.
        const t = (index + 0.5) / fade;
        value = input[index] * Math.sin(t * Math.PI * 0.5) + input[length - fade + index] * Math.cos(t * Math.PI * 0.5);
      }
      result[index] = value;
      squareSum += value * value;
      peak = Math.max(peak, Math.abs(value));
    }
    return result;
  });
  const rms = Math.sqrt(squareSum / Math.max(1, outputLength * output.length));
  const gain = rms > 0 ? Math.min(TARGET_RMS / rms, PEAK_CEILING / Math.max(peak, 1e-6)) : 1;
  for (const channel of output) for (let index = 0; index < channel.length; index++) channel[index] *= gain;
  return output;
}

export function loadRecordingLoop(context: BaseAudioContext, url: string, options: RecordingLoopOptions = {}): Promise<AudioBuffer> {
  const keep = Math.max(1, Math.floor(options.keep ?? MAX_DECODED));
  const cached = decoded.get(url);
  if (cached) {
    // Refresh recency.
    decoded.delete(url);
    decoded.set(url, cached);
    counts.hits += 1;
    return cached;
  }
  counts.misses += 1;
  counts.inflight += 1;
  const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());
  const t0 = now();
  let tDecoded = t0;
  const promise = fetchEncoded(url)
    // decodeAudioData detaches its input, so decode a copy and keep the encoded bytes cached.
    .then((bytes) => context.decodeAudioData(bytes.slice(0)))
    .then(async (raw) => {
      tDecoded = now();
      const inputs = () => Array.from({ length: raw.numberOfChannels }, (_, channel) => raw.getChannelData(channel));
      let channels: Float32Array<ArrayBuffer>[] | null = null;
      let path: LoopJob['path'] = 'main';
      let copyMs = 0;
      let seamMs = 0;
      if (options.offThread) {
        // The worker takes over copies: the decoded buffer's own arrays are never transferred.
        const c0 = now();
        const copies = inputs().map((channel) => channel.slice());
        copyMs = now() - c0;
        const s0 = now();
        try {
          channels = await options.offThread(copies, raw.sampleRate, CROSSFADE_SECONDS);
          path = 'off';
        } catch (error) {
          if (error instanceof SeamCancelled) { counts.cancelled += 1; throw error; }
          path = 'fallback';
        }
        seamMs = now() - s0;
      }
      if (!channels) {
        const s0 = now();
        channels = makeSeamlessChannels(inputs(), raw.sampleRate);
        seamMs = now() - s0;
      }
      const b0 = now();
      const buffer = context.createBuffer(channels.length, channels[0].length, raw.sampleRate);
      channels.forEach((channel, index) => buffer.copyToChannel(channel, index));
      const buildMs = now() - b0;
      counts[path === 'off' ? 'off' : 'main'] += 1;
      if (path === 'fallback') counts.fallbacks += 1;
      const bytes = buffer.length * buffer.numberOfChannels * 4;
      if (decoded.get(url) === promise) bytesOf.set(url, bytes);
      jobs.push({ url, path, decodeMs: tDecoded - t0, copyMs, seamMs, buildMs, totalMs: now() - t0, bytes });
      if (jobs.length > 200) jobs.shift();
      return buffer;
    });
  const settle = () => { counts.inflight -= 1; };
  promise.then(settle, () => {
    settle();
    if (decoded.get(url) === promise) decoded.delete(url);
  });
  decoded.set(url, promise);
  while (decoded.size > keep) {
    const oldest = decoded.keys().next().value!;
    decoded.delete(oldest);
    bytesOf.delete(oldest);
    counts.evictions += 1;
  }
  return promise;
}

/** Decodes a short one-shot (e.g. a bell) as-is: no loop crossfade, no loudness change. Kept cached. */
export function loadOneShot(context: BaseAudioContext, url: string): Promise<AudioBuffer> {
  let pending = oneShots.get(url);
  if (!pending) {
    pending = fetchEncoded(url).then((bytes) => context.decodeAudioData(bytes.slice(0)));
    pending.catch(() => oneShots.delete(url));
    oneShots.set(url, pending);
  }
  return pending;
}
