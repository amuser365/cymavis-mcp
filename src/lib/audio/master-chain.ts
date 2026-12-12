export class AudioMasterChain {
  readonly input: GainNode;
  readonly analyser: AnalyserNode;
  readonly outputStream: MediaStream;

  private readonly compressor: DynamicsCompressorNode;
  private readonly master: GainNode;
  private readonly streamDestination: MediaStreamAudioDestinationNode;

  constructor(
    private readonly context: AudioContext,
    initialVolume = 0.3,
  ) {
    this.input = context.createGain();
    this.compressor = context.createDynamicsCompressor();
    this.master = context.createGain();
    this.analyser = context.createAnalyser();
    this.streamDestination = context.createMediaStreamDestination();
    this.outputStream = this.streamDestination.stream;

    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.012;
    this.compressor.release.value = 0.28;
    this.master.gain.value = initialVolume;
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.82;

    this.input.connect(this.compressor);
    this.compressor.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(context.destination);
    this.analyser.connect(this.streamDestination);
  }

  setVolume(value: number) {
    const volume = Math.max(0, Math.min(0.7, value));
    this.master.gain.setTargetAtTime(volume, this.context.currentTime, 0.08);
  }

  dispose() {
    this.input.disconnect();
    this.compressor.disconnect();
    this.master.disconnect();
    this.analyser.disconnect();
    this.streamDestination.disconnect();
  }
}
