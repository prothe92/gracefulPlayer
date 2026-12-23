import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';
import {
  VISUALIZER_SKINS,
  type VisualizerMode,
  type VisualizerSettings,
  type VisualizerSkin,
} from '../types/media';

interface WinampVisualizerProps {
  settings: VisualizerSettings;
  isPlaying: boolean;
  onCycleMode: () => void;
  title?: string;
  artist?: string;
  coverUrl?: string;
  transparentOverlay?: boolean;
  className?: string;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
}

function getSkin(id: VisualizerSettings['skin']): VisualizerSkin {
  return VISUALIZER_SKINS.find((s) => s.id === id) ?? VISUALIZER_SKINS[0];
}

/**
 * Logarithmic binning maps FFT frequency bins onto visually balanced bars
 * (so bass occupies the left third, mids the center, highs the right third).
 */
function sampleLogBins(
  freqData: Uint8Array,
  barCount: number,
  sensitivity: number
): number[] {
  const result = new Array<number>(barCount);
  const len = freqData.length;
  const maxBin = Math.floor(len * 0.78);
  for (let i = 0; i < barCount; i++) {
    const startNorm = Math.pow(i / barCount, 2.05);
    const endNorm = Math.pow((i + 1) / barCount, 2.05);
    const start = Math.max(1, Math.floor(startNorm * maxBin));
    const end = Math.max(start + 1, Math.min(maxBin, Math.ceil(endNorm * maxBin)));
    let maxVal = 0;
    let sum = 0;
    for (let j = start; j < end; j++) {
      const v = freqData[j];
      if (v > maxVal) maxVal = v;
      sum += v;
    }
    const avg = sum / Math.max(1, end - start);
    // Blend peak and average for crisp Winamp punch
    const blended = maxVal * 0.55 + avg * 0.45;
    // Slight high-frequency compensation so treble bars look lively
    const tilt = 0.88 + (i / barCount) * 0.42;
    result[i] = Math.min(1, (blended / 255) * sensitivity * tilt);
  }
  return result;
}

export const WinampVisualizer: React.FC<WinampVisualizerProps> = ({
  settings,
  isPlaying,
  onCycleMode,
  coverUrl,
  transparentOverlay = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef(settings);
  const isPlayingRef = useRef(isPlaying);
  const coverImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
    audioEngine.setAnalyserConfig(settings.fftSize, settings.smoothing);
  }, [settings]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    if (!coverUrl) {
      coverImgRef.current = null;
      return;
    }
    const img = new Image();
    img.src = coverUrl;
    img.onload = () => {
      coverImgRef.current = img;
    };
  }, [coverUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let peaks: number[] = [];
    let peakVels: number[] = [];
    let peaksL: number[] = [];
    let peaksR: number[] = [];
    let embers: Ember[] = [];
    let phase = 0;
    let tunnelRings: { radius: number; sides: number; rot: number; energy: number; hueShift: number }[] = [];

    let freqBuf = new Uint8Array(1024);
    let timeBuf = new Uint8Array(1024);
    let freqBufL = new Uint8Array(256);
    let freqBufR = new Uint8Array(256);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const drawGrid = (w: number, h: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      const stepX = 32;
      const stepY = 24;
      ctx.beginPath();
      for (let x = stepX; x < w; x += stepX) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = stepY; y < h; y += stepY) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
      }
      ctx.stroke();
    };

    const drawSpectrum = (
      w: number,
      h: number,
      skin: VisualizerSkin,
      freqData: Uint8Array,
      cfg: VisualizerSettings
    ) => {
      if (!transparentOverlay) {
        drawGrid(w, h, skin.grid);
      }
      const padX = Math.max(10, w * 0.025);
      const padY = Math.max(14, h * 0.07);
      const innerW = w - padX * 2;
      const innerH = h - padY * 2;
      const barCount = Math.max(24, Math.min(72, Math.floor(innerW / 12)));
      const gap = Math.max(2, Math.floor(innerW / barCount * 0.22));
      const barW = Math.max(3, (innerW - gap * (barCount - 1)) / barCount);
      const segH = Math.max(3, Math.floor(innerH / 34));
      const segGap = Math.max(1, Math.floor(segH * 0.42));
      const maxSegs = Math.max(8, Math.floor(innerH / (segH + segGap)));

      const levels = sampleLogBins(freqData, barCount, cfg.sensitivity);
      if (peaks.length !== barCount) {
        peaks = new Array(barCount).fill(0);
        peakVels = new Array(barCount).fill(0);
      }

      const grad = ctx.createLinearGradient(0, padY + innerH, 0, padY);
      grad.addColorStop(0, skin.low);
      grad.addColorStop(0.55, skin.mid);
      grad.addColorStop(0.95, skin.high);

      const mirrorGrad = cfg.mirror
        ? ctx.createLinearGradient(0, h / 2, 0, padY + innerH)
        : null;
      if (mirrorGrad) {
        mirrorGrad.addColorStop(0, skin.low);
        mirrorGrad.addColorStop(0.65, skin.mid);
        mirrorGrad.addColorStop(1, skin.high);
      }

      for (let i = 0; i < barCount; i++) {
        const val = levels[i];
        if (val >= peaks[i]) {
          peaks[i] = val;
          peakVels[i] = 0;
        } else {
          peakVels[i] += 0.0014;
          peaks[i] = Math.max(0, peaks[i] - peakVels[i]);
        }

        const x = padX + i * (barW + gap);

        if (cfg.mirror) {
          const halfH = innerH * 0.5;
          const halfSegs = Math.max(4, Math.floor(halfH / (segH + segGap)));
          const activeSegs = Math.round(val * halfSegs);
          const centerY = h / 2;

          // Upper half
          ctx.fillStyle = grad;
          for (let s = 0; s < activeSegs; s++) {
            const yTop = centerY - (s + 1) * (segH + segGap);
            ctx.fillRect(x, yTop, barW, segH);
          }
          // Lower mirror (slightly softer)
          ctx.save();
          ctx.globalAlpha = 0.65;
          ctx.fillStyle = mirrorGrad ?? grad;
          for (let s = 0; s < activeSegs; s++) {
            const yBot = centerY + s * (segH + segGap) + segGap;
            ctx.fillRect(x, yBot, barW, segH);
          }
          ctx.restore();

          if (cfg.peakHold && peaks[i] > 0.02) {
            const pSeg = Math.min(halfSegs, Math.round(peaks[i] * halfSegs));
            ctx.fillStyle = skin.peak;
            ctx.fillRect(x, centerY - (pSeg + 1) * (segH + segGap), barW, Math.max(2, segH * 0.7));
            ctx.globalAlpha = 0.5;
            ctx.fillRect(x, centerY + pSeg * (segH + segGap) + segGap, barW, Math.max(2, segH * 0.7));
            ctx.globalAlpha = 1;
          }
        } else {
          const activeSegs = Math.round(val * maxSegs);
          const baseY = padY + innerH;

          // Dim inactive LED backdrop slots for authentic rackmount LCD look
          if (!transparentOverlay) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
            for (let s = 0; s < maxSegs; s++) {
              ctx.fillRect(x, baseY - (s + 1) * (segH + segGap), barW, segH);
            }
          }

          ctx.fillStyle = grad;
          for (let s = 0; s < activeSegs; s++) {
            ctx.fillRect(x, baseY - (s + 1) * (segH + segGap), barW, segH);
          }

          if (cfg.peakHold && peaks[i] > 0.02) {
            const pSeg = Math.min(maxSegs, Math.round(peaks[i] * maxSegs));
            ctx.fillStyle = skin.peak;
            ctx.fillRect(x, baseY - (pSeg + 1) * (segH + segGap), barW, Math.max(2, segH * 0.75));
          }
        }
      }
    };

    const drawOscilloscope = (
      w: number,
      h: number,
      skin: VisualizerSkin,
      timeData: Uint8Array,
      cfg: VisualizerSettings
    ) => {
      if (!transparentOverlay) {
        drawGrid(w, h, skin.grid);
      }

      // Center zero-crossing reference line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2 + 0.5);
      ctx.lineTo(w, h / 2 + 0.5);
      ctx.stroke();

      const sliceW = w / (timeData.length - 1);
      const amp = h * 0.38 * Math.min(1.6, cfg.sensitivity);

      // Glow pass
      ctx.save();
      ctx.strokeStyle = skin.scopeGlow;
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        const x = i * sliceW;
        const y = h / 2 + v * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Core beam
      ctx.strokeStyle = skin.scope;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        const x = i * sliceW;
        const y = h / 2 + v * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const drawTunnel = (
      w: number,
      h: number,
      skin: VisualizerSkin,
      freqData: Uint8Array,
      timeData: Uint8Array,
      cfg: VisualizerSettings
    ) => {
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.hypot(cx, cy);

      let bass = 0;
      let mid = 0;
      let treble = 0;
      for (let i = 1; i < 16; i++) bass += freqData[i];
      for (let i = 16; i < 80; i++) mid += freqData[i];
      for (let i = 80; i < 240; i++) treble += freqData[i];
      bass = (bass / (15 * 255)) * cfg.sensitivity;
      mid = (mid / (64 * 255)) * cfg.sensitivity;
      treble = (treble / (160 * 255)) * cfg.sensitivity;

      // Seed new warping rings
      if (tunnelRings.length === 0 || (tunnelRings[tunnelRings.length - 1].radius > 18 + (1 - bass) * 28)) {
        tunnelRings.push({
          radius: 8,
          sides: bass > 0.65 ? 8 : 6,
          rot: phase * 0.4,
          energy: Math.min(1, bass),
          hueShift: Math.sin(phase) * 0.5 + 0.5,
        });
        if (tunnelRings.length > 26) tunnelRings.shift();
      }

      // Update & draw rings from back to front
      for (let i = 0; i < tunnelRings.length; i++) {
        const ring = tunnelRings[i];
        ring.radius *= 1.038 + bass * 0.045;
        ring.rot += 0.008 + mid * 0.018;
        const progress = Math.min(1, ring.radius / maxR);
        const alpha = (1 - progress * 0.72) * (0.28 + ring.energy * 0.65);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ring.rot);
        ctx.strokeStyle =
          i % 3 === 0 ? skin.high : i % 2 === 0 ? skin.mid : skin.low;
        ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha));
        ctx.lineWidth = 1.2 + progress * 2.5 + ring.energy * 1.6;
        ctx.beginPath();
        for (let s = 0; s <= ring.sides; s++) {
          const angle = (s / ring.sides) * Math.PI * 2;
          const warp = 1 + Math.sin(angle * 3 + phase * 2) * treble * 0.25;
          const r = ring.radius * warp;
          const x = Math.cos(angle) * r;
          const y = Math.sin(angle) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Remove offscreen rings
      tunnelRings = tunnelRings.filter((r) => r.radius < maxR * 1.3);

      // Milkdrop-style polar oscilloscope filament in center
      const ringR = Math.min(w, h) * (0.16 + bass * 0.12);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = skin.scope;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      const samples = 128;
      for (let i = 0; i <= samples; i++) {
        const idx = Math.floor((i / samples) * (timeData.length - 1));
        const v = (timeData[idx] - 128) / 128;
        const angle = (i / samples) * Math.PI * 2 + phase * 0.25;
        const r = ringR + v * Math.min(w, h) * 0.12;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };

    const drawRadial = (
      w: number,
      h: number,
      skin: VisualizerSkin,
      freqData: Uint8Array,
      cfg: VisualizerSettings
    ) => {
      const cx = w / 2;
      const cy = h / 2;
      const minDim = Math.min(w, h);
      const bars = 72;
      const levels = sampleLogBins(freqData, bars, cfg.sensitivity);
      const bass = (levels[0] + levels[1] + levels[2] + levels[3]) / 4;
      const innerR = minDim * (0.19 + bass * 0.045);
      const maxBarLen = minDim * 0.25;

      // Ambient halo
      const glow = ctx.createRadialGradient(cx, cy, innerR * 0.6, cx, cy, innerR + maxBarLen);
      glow.addColorStop(0, skin.scopeGlow);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR + maxBarLen, 0, Math.PI * 2);
      ctx.fill();

      // Radial bars
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const len = Math.max(4, levels[i] * maxBarLen);
        ctx.save();
        ctx.rotate(angle);
        const barGrad = ctx.createLinearGradient(innerR, 0, innerR + len, 0);
        barGrad.addColorStop(0, skin.low);
        barGrad.addColorStop(0.6, skin.mid);
        barGrad.addColorStop(1, skin.high);
        ctx.fillStyle = barGrad;
        ctx.fillRect(innerR, -2, len, 4);
        ctx.restore();
      }
      ctx.restore();

      // Center disc with optional cover art
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR - 4, 0, Math.PI * 2);
      ctx.clip();
      const img = coverImgRef.current;
      if (img) {
        ctx.drawImage(img, cx - innerR, cy - innerR, innerR * 2, innerR * 2);
      } else {
        ctx.fillStyle = '#0F1318';
        ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);
        ctx.strokeStyle = skin.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, innerR * 0.65, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = skin.accent;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(6, innerR * 0.14), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Rim border
      ctx.strokeStyle = skin.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR - 3, 0, Math.PI * 2);
      ctx.stroke();
    };

    const drawStereoBars = (
      w: number,
      h: number,
      skin: VisualizerSkin,
      freqL: Uint8Array,
      freqR: Uint8Array,
      cfg: VisualizerSettings
    ) => {
      if (!transparentOverlay) {
        drawGrid(w, h, skin.grid);
      }
      const padX = Math.max(16, w * 0.04);
      const padY = Math.max(18, h * 0.08);
      const bands = 24;
      const levelsL = sampleLogBins(freqL, bands, cfg.sensitivity);
      const levelsR = sampleLogBins(freqR, bands, cfg.sensitivity);
      if (peaksL.length !== bands) {
        peaksL = new Array(bands).fill(0);
        peaksR = new Array(bands).fill(0);
      }

      const rowH = Math.max(4, (h - padY * 2) / bands - 3);
      const center = w / 2;
      const maxArm = center - padX - 10;
      const segW = Math.max(5, Math.floor(maxArm / 28));
      const segGap = 2;

      const gradL = ctx.createLinearGradient(center - 10, 0, padX, 0);
      gradL.addColorStop(0, skin.low);
      gradL.addColorStop(0.6, skin.mid);
      gradL.addColorStop(1, skin.high);

      const gradR = ctx.createLinearGradient(center + 10, 0, w - padX, 0);
      gradR.addColorStop(0, skin.low);
      gradR.addColorStop(0.6, skin.mid);
      gradR.addColorStop(1, skin.high);

      // Center seam labels
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('L', center - 24, padY - 5);
      ctx.fillText('R', center + 24, padY - 5);

      const maxSegs = Math.max(6, Math.floor(maxArm / (segW + segGap)));

      for (let i = 0; i < bands; i++) {
        const y = padY + (bands - 1 - i) * (rowH + 3);
        const l = levelsL[i];
        const r = levelsR[i];
        peaksL[i] = l >= peaksL[i] ? l : Math.max(0, peaksL[i] - 0.014);
        peaksR[i] = r >= peaksR[i] ? r : Math.max(0, peaksR[i] - 0.014);

        const segsL = Math.round(l * maxSegs);
        const segsR = Math.round(r * maxSegs);

        ctx.fillStyle = gradL;
        for (let s = 0; s < segsL; s++) {
          ctx.fillRect(center - 10 - (s + 1) * (segW + segGap), y, segW, rowH);
        }
        ctx.fillStyle = gradR;
        for (let s = 0; s < segsR; s++) {
          ctx.fillRect(center + 10 + s * (segW + segGap), y, segW, rowH);
        }

        if (cfg.peakHold) {
          ctx.fillStyle = skin.peak;
          if (peaksL[i] > 0.02) {
            const p = Math.min(maxSegs, Math.round(peaksL[i] * maxSegs));
            ctx.fillRect(center - 10 - (p + 1) * (segW + segGap), y, 3, rowH);
          }
          if (peaksR[i] > 0.02) {
            const p = Math.min(maxSegs, Math.round(peaksR[i] * maxSegs));
            ctx.fillRect(center + 10 + p * (segW + segGap), y, 3, rowH);
          }
        }
      }
    };

    const drawThermal = (
      w: number,
      h: number,
      skin: VisualizerSkin,
      freqData: Uint8Array,
      cfg: VisualizerSettings
    ) => {
      const cols = Math.max(28, Math.min(64, Math.floor(w / 14)));
      const levels = sampleLogBins(freqData, cols, cfg.sensitivity);
      const colW = w / cols;

      for (let i = 0; i < cols; i++) {
        const val = levels[i];
        const colH = Math.max(6, val * h * 0.88);
        const x = i * colW;
        const grad = ctx.createLinearGradient(0, h, 0, h - colH);
        grad.addColorStop(0, skin.low);
        grad.addColorStop(0.45, skin.mid);
        grad.addColorStop(0.92, skin.high);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1, h - colH, Math.max(2, colW - 2), colH);

        // Spawn sparks on peaks
        if (val > 0.62 && Math.random() < 0.35 && embers.length < 140) {
          embers.push({
            x: x + colW * 0.5,
            y: h - colH,
            vx: (Math.random() - 0.5) * 1.4,
            vy: -(1.2 + Math.random() * 2.8),
            life: 1,
            size: 1.5 + Math.random() * 2.5,
          });
        }
      }

      // Render sparks
      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.x += e.vx;
        e.y += e.vy;
        e.life -= 0.024;
        if (e.life <= 0 || e.y < 0) {
          embers.splice(i, 1);
          continue;
        }
        ctx.fillStyle = skin.peak;
        ctx.globalAlpha = e.life * 0.85;
        ctx.fillRect(e.x, e.y, e.size, e.size);
      }
      ctx.globalAlpha = 1;
    };

    const fillIdleWave = (freqData: Uint8Array, timeData: Uint8Array, t: number) => {
      for (let i = 0; i < freqData.length; i++) {
        const norm = i / freqData.length;
        const pulse =
          Math.max(0, Math.sin(t * 1.4 - norm * 14) * 0.5 + 0.5) *
          Math.exp(-norm * 3.8) *
          46;
        freqData[i] = Math.floor(pulse + 4);
      }
      for (let i = 0; i < timeData.length; i++) {
        const norm = i / timeData.length;
        timeData[i] =
          128 +
          Math.sin(norm * Math.PI * 6 + t * 2) * 10 +
          Math.sin(norm * Math.PI * 14 - t * 3.2) * 4;
      }
    };

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const cfg = settingsRef.current;
      const skin = getSkin(cfg.skin);
      const mode: VisualizerMode = cfg.mode;
      phase += isPlayingRef.current ? 0.032 : 0.012;

      // Clear / phosphor trail background
      if (transparentOverlay) {
        ctx.clearRect(0, 0, w, h);
      } else if (mode === 'tunnel') {
        ctx.fillStyle = 'rgba(5, 7, 9, 0.24)';
        ctx.fillRect(0, 0, w, h);
      } else if (mode === 'oscilloscope') {
        ctx.fillStyle = skin.bg;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = skin.bg;
        ctx.fillRect(0, 0, w, h);
      }

      const analyser = audioEngine.getAnalyser();
      const stereo = audioEngine.getStereoAnalysers();

      if (analyser) {
        if (freqBuf.length !== analyser.frequencyBinCount) {
          freqBuf = new Uint8Array(analyser.frequencyBinCount);
          timeBuf = new Uint8Array(analyser.fftSize);
        }
        analyser.getByteFrequencyData(freqBuf);
        analyser.getByteTimeDomainData(timeBuf);
      }

      // Check if signal is essentially silent while paused — show gentle breathing idle trace
      let sum = 0;
      for (let i = 0; i < Math.min(64, freqBuf.length); i++) sum += freqBuf[i];
      const hasLiveSignal = sum > 18 || isPlayingRef.current;

      if (!hasLiveSignal) {
        fillIdleWave(freqBuf, timeBuf, phase);
      }

      if (stereo.left && stereo.right) {
        if (freqBufL.length !== stereo.left.frequencyBinCount) {
          freqBufL = new Uint8Array(stereo.left.frequencyBinCount);
          freqBufR = new Uint8Array(stereo.right.frequencyBinCount);
        }
        if (hasLiveSignal) {
          stereo.left.getByteFrequencyData(freqBufL);
          stereo.right.getByteFrequencyData(freqBufR);
        } else {
          fillIdleWave(freqBufL, timeBuf, phase);
          fillIdleWave(freqBufR, timeBuf, phase + 0.4);
        }
      }

      switch (mode) {
        case 'spectrum':
          drawSpectrum(w, h, skin, freqBuf, cfg);
          break;
        case 'oscilloscope':
          drawOscilloscope(w, h, skin, timeBuf, cfg);
          break;
        case 'tunnel':
          drawTunnel(w, h, skin, freqBuf, timeBuf, cfg);
          break;
        case 'radial':
          drawRadial(w, h, skin, freqBuf, cfg);
          break;
        case 'stereo':
          drawStereoBars(w, h, skin, freqBufL, freqBufR, cfg);
          break;
        case 'fire':
          drawThermal(w, h, skin, freqBuf, cfg);
          break;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [transparentOverlay]);

  return (
    <div
      className={`relative w-full h-full select-none cursor-pointer ${className}`}
      onClick={onCycleMode}
      title="Click to cycle visualizer mode"
      role="button"
      tabIndex={0}
      aria-label="Audio visualizer canvas. Click or press V to switch mode."
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onCycleMode();
        }
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      {settings.scanlines && !transparentOverlay && (
        <div className="pointer-events-none absolute inset-0 lcd-scanlines opacity-60" />
      )}
    </div>
  );
};
