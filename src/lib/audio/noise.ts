export type NoiseColour = 'white' | 'pink' | 'brown';

const normalise = (data: Float32Array, ceiling = 0.72) => {
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const scale = peak > 0 ? ceiling / peak : 1;
  for (let i = 0; i < data.length; i++) data[i] *= scale;
};

/** Creates a local noise loop. No sample is downloaded or retained. */
export function createNoiseSource(context: AudioContext, colour: NoiseColour, seconds = 10) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);

  let brown = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    if (colour === 'white') {
      data[i] = white;
    } else if (colour === 'brown') {
      brown = (brown + 0.018 * white) / 1.018;
      data[i] = brown * 3.5;
    } else {
      // Paul Kellet's economical pink-noise approximation.
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
    }
  }

  normalise(data);

  // Blend the tail towards the opening so the loop boundary stays unobtrusive.
  const fade = Math.floor(context.sampleRate * 0.35);
  for (let i = 0; i < fade; i++) {
    const mix = i / Math.max(1, fade - 1);
    const tail = data.length - fade + i;
    data[tail] = data[tail] * (1 - mix) + data[i] * mix;
  }
  data[data.length - 1] = data[0];

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

export function createImpulseResponse(context: AudioContext, seconds: number, decay = 2.8) {
  const length = Math.floor(context.sampleRate * seconds);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const envelope = (1 - i / length) ** decay;
      data[i] = (Math.random() * 2 - 1) * envelope;
    }
  }
  return impulse;
}
