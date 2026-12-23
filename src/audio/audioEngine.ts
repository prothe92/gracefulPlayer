import { EQ_BANDS } from '../types/media';

/**
 * Shared Web Audio DSP graph:
 * MediaElementSource -> Preamp -> 10-band EQ -> Compressor (optional) -> StereoPanner -> MasterGain
 *   -> Analyser (mono combined) + ChannelSplitter -> Left Analyser / Right Analyser
 *   -> Destination
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private activeSource: MediaElementAudioSourceNode | null = null;

  private preampNode: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private masterGainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private eqBypass = false;
  private currentEqGains: number[] = EQ_BANDS.map(() => 0);
  private currentPreampDb = 0;
  private compressorEnabled = false;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.preampNode = this.ctx.createGain();
      this.eqNodes = EQ_BANDS.map((band) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type = band.type;
        filter.frequency.value = band.freq;
        filter.Q.value = band.type === 'peaking' ? 1.4 : 0.7;
        filter.gain.value = 0;
        return filter;
      });

      this.compressorNode = this.ctx.createDynamicsCompressor();
      this.compressorNode.threshold.value = -18;
      this.compressorNode.knee.value = 24;
      this.compressorNode.ratio.value = 1; // bypassed by default
      this.compressorNode.attack.value = 0.008;
      this.compressorNode.release.value = 0.2;

      this.pannerNode = this.ctx.createStereoPanner();
      this.pannerNode.pan.value = 0;

      this.masterGainNode = this.ctx.createGain();
      this.masterGainNode.gain.value = 1;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.78;
      this.analyser.minDecibels = -92;
      this.analyser.maxDecibels = -10;

      this.analyserL = this.ctx.createAnalyser();
      this.analyserL.fftSize = 512;
      this.analyserL.smoothingTimeConstant = 0.75;

      this.analyserR = this.ctx.createAnalyser();
      this.analyserR.fftSize = 512;
      this.analyserR.smoothingTimeConstant = 0.75;

      const splitter = this.ctx.createChannelSplitter(2);

      // Connect chain
      let node: AudioNode = this.preampNode;
      for (const filter of this.eqNodes) {
        node.connect(filter);
        node = filter;
      }
      node.connect(this.compressorNode);
      this.compressorNode.connect(this.pannerNode);
      this.pannerNode.connect(this.masterGainNode);
      this.masterGainNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.masterGainNode.connect(splitter);
      splitter.connect(this.analyserL, 0);
      splitter.connect(this.analyserR, 1);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  public connectMediaElement(element: HTMLMediaElement): void {
    const ctx = this.ensureContext();
    let source = this.sources.get(element);
    if (!source) {
      source = ctx.createMediaElementSource(element);
      this.sources.set(element, source);
    }

    if (this.activeSource && this.activeSource !== source) {
      try {
        this.activeSource.disconnect();
      } catch {
        // ignore
      }
    }

    if (this.preampNode && this.activeSource !== source) {
      source.connect(this.preampNode);
      this.activeSource = source;
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setEqGains(gains: number[], bypass = this.eqBypass): void {
    this.currentEqGains = gains.slice(0, EQ_BANDS.length);
    this.eqBypass = bypass;
    if (!this.ctx) return;
    this.eqNodes.forEach((node, idx) => {
      const target = bypass ? 0 : (this.currentEqGains[idx] ?? 0);
      node.gain.setTargetAtTime(target, this.ctx!.currentTime, 0.02);
    });
    if (this.preampNode) {
      const db = bypass ? 0 : this.currentPreampDb;
      this.preampNode.gain.setTargetAtTime(Math.pow(10, db / 20), this.ctx.currentTime, 0.02);
    }
  }

  public setPreamp(db: number): void {
    this.currentPreampDb = db;
    if (!this.ctx || !this.preampNode) return;
    const effective = this.eqBypass ? 0 : db;
    this.preampNode.gain.setTargetAtTime(Math.pow(10, effective / 20), this.ctx.currentTime, 0.02);
  }

  public setBalance(pan: number): void {
    if (!this.ctx || !this.pannerNode) return;
    const clamped = Math.max(-1, Math.min(1, pan));
    this.pannerNode.pan.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
  }

  public setCompressor(enabled: boolean): void {
    this.compressorEnabled = enabled;
    if (!this.ctx || !this.compressorNode) return;
    this.compressorNode.ratio.setTargetAtTime(
      enabled ? 6 : 1,
      this.ctx.currentTime,
      0.04
    );
    this.compressorNode.threshold.setTargetAtTime(
      enabled ? -24 : -4,
      this.ctx.currentTime,
      0.04
    );
  }

  public setAnalyserConfig(fftSize: 512 | 1024 | 2048 | 4096, smoothing: number): void {
    if (!this.analyser) return;
    if (this.analyser.fftSize !== fftSize) {
      this.analyser.fftSize = fftSize;
    }
    this.analyser.smoothingTimeConstant = Math.max(0.1, Math.min(0.95, smoothing));
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getStereoAnalysers(): { left: AnalyserNode | null; right: AnalyserNode | null } {
    return { left: this.analyserL, right: this.analyserR };
  }

  public getCompressorEnabled(): boolean {
    return this.compressorEnabled;
  }
}

export const audioEngine = new AudioEngine();
