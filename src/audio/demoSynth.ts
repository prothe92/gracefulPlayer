/**
 * Generates a real stereo WAV Blob using OfflineAudioContext so visitors
 * without an MP3 handy can immediately test the Winamp visualizer, 10-band EQ,
 * A-B loop, playback speed, and scrubbing on a genuine audio stream.
 */
function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function midiToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

export async function generateDemoAudioTrack(): Promise<{
  url: string;
  duration: number;
  size: number;
}> {
  const sampleRate = 44100;
  const bpm = 116;
  const beatDur = 60 / bpm;
  const bars = 16; // ~33 seconds loopable groove
  const duration = bars * 4 * beatDur;
  const totalFrames = Math.ceil(duration * sampleRate);

  const ctx = new OfflineAudioContext(2, totalFrames, sampleRate);

  // Master bus with soft compression
  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.72;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 18;
  comp.ratio.value = 4;
  comp.attack.value = 0.005;
  comp.release.value = 0.14;
  masterGain.connect(comp);
  comp.connect(ctx.destination);

  // Subtle noise buffer for snare / hi-hat
  const noiseBuffer = ctx.createBuffer(1, sampleRate, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < sampleRate; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  // Chord progression in A minor: Am - F - C - G
  const bassNotes = [33, 29, 36, 31];
  const chords = [
    [57, 60, 64, 67],
    [53, 57, 60, 64],
    [60, 64, 67, 71],
    [55, 59, 62, 67],
  ];
  const arpPattern = [0, 2, 1, 3, 2, 3, 1, 2];

  for (let bar = 0; bar < bars; bar++) {
    const barTime = bar * 4 * beatDur;
    const chordIdx = Math.floor(bar / 1) % 4;
    const chord = chords[chordIdx];
    const bassRoot = bassNotes[chordIdx];

    // Kick on every beat
    for (let beat = 0; beat < 4; beat++) {
      const t = barTime + beat * beatDur;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(0.85, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    }

    // Snare on beats 2 & 4
    for (const beat of [1, 3]) {
      const t = barTime + beat * beatDur;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      src.start(t);
      src.stop(t + 0.2);
    }

    // Crisp offbeat hi-hats (16th grooves)
    for (let step = 0; step < 16; step++) {
      const t = barTime + step * (beatDur / 4);
      const accent = step % 4 === 2 ? 0.18 : step % 2 === 0 ? 0.08 : 0.05;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(accent, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (step % 4 === 2 ? 0.07 : 0.035));
      src.connect(hp);
      hp.connect(g);
      g.connect(masterGain);
      src.start(t);
      src.stop(t + 0.09);
    }

    // Driving 8th-note synth bass
    for (let step = 0; step < 8; step++) {
      const t = barTime + step * (beatDur / 2);
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const octaveBump = step % 2 === 1 ? 12 : 0;
      osc.frequency.setValueAtTime(midiToFreq(bassRoot + octaveBump), t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, t);
      filter.frequency.exponentialRampToValueAtTime(220, t + beatDur * 0.42);
      filter.Q.value = 3.2;
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + beatDur * 0.46);
      osc.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + beatDur * 0.48);
    }

    // Warm stereo pad
    chord.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const pan = ctx.createStereoPanner();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(midi);
      osc.detune.value = (idx - 1.5) * 6;
      lp.type = 'lowpass';
      lp.frequency.value = 1400 + Math.sin(bar * 0.8) * 500;
      pan.pan.value = (idx / 3 - 0.5) * 0.7;
      g.gain.setValueAtTime(0.001, barTime);
      g.gain.linearRampToValueAtTime(0.075, barTime + 0.18);
      g.gain.setValueAtTime(0.065, barTime + 4 * beatDur - 0.25);
      g.gain.linearRampToValueAtTime(0.001, barTime + 4 * beatDur);
      osc.connect(lp);
      lp.connect(pan);
      pan.connect(g);
      g.connect(masterGain);
      osc.start(barTime);
      osc.stop(barTime + 4 * beatDur + 0.02);
    });

    // Shimmering stereo arpeggio (kicks in from bar 2)
    if (bar >= 2) {
      for (let step = 0; step < 8; step++) {
        const t = barTime + step * (beatDur / 2);
        const note = chord[arpPattern[step]] + (bar % 4 === 3 && step >= 6 ? 12 : 0);
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const pan = ctx.createStereoPanner();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = midiToFreq(note + 12);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3400, t);
        lp.frequency.exponentialRampToValueAtTime(600, t + 0.22);
        pan.pan.value = Math.sin(step * 1.1 + bar) * 0.65;
        g.gain.setValueAtTime(0.07, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(lp);
        lp.connect(pan);
        pan.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.26);
      }
    }
  }

  const rendered = await ctx.startRendering();
  const wavBlob = encodeWav(rendered);
  const url = URL.createObjectURL(wavBlob);
  return { url, duration, size: wavBlob.size };
}
