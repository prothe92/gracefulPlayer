export type MediaKind = 'audio' | 'video' | 'synth';

export type RepeatMode = 'off' | 'all' | 'one';

export type VisualizerMode =
  | 'spectrum'
  | 'oscilloscope'
  | 'tunnel'
  | 'radial'
  | 'stereo'
  | 'fire';

export type VisualizerSkinId = 'winamp' | 'amber' | 'ice' | 'mono' | 'infrared';

export interface VisualizerSkin {
  id: VisualizerSkinId;
  name: string;
  low: string;
  mid: string;
  high: string;
  peak: string;
  scope: string;
  scopeGlow: string;
  bg: string;
  grid: string;
  accent: string;
}

export interface Bookmark {
  id: string;
  time: number;
  label: string;
}

export interface Track {
  id: string;
  storageKey: string;
  kind: MediaKind;
  name: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  url: string;
  file?: File;
  size: number;
  mimeType: string;
  format: string;
  duration: number;
  width?: number;
  height?: number;
  addedAt: number;
}

export interface EqPreset {
  id: string;
  name: string;
  gains: number[]; // 10 bands: -12 to +12 dB
  preamp?: number;
}

export interface VideoAdjustments {
  brightness: number; // 50 - 150
  contrast: number; // 50 - 150
  saturation: number; // 0 - 200
  hue: number; // -180 - 180
  fit: 'contain' | 'cover' | 'fill';
  showSpectrumOverlay: boolean;
}

export interface VisualizerSettings {
  mode: VisualizerMode;
  skin: VisualizerSkinId;
  peakHold: boolean;
  mirror: boolean;
  scanlines: boolean;
  autoCycle: boolean;
  sensitivity: number; // 0.5 - 2.0
  smoothing: number; // 0.2 - 0.92
  fftSize: 512 | 1024 | 2048 | 4096;
}

export interface SubtitleTrack {
  name: string;
  url: string;
}

export interface EqBandDef {
  freq: number;
  label: string;
  type: BiquadFilterType;
}

export const EQ_BANDS: EqBandDef[] = [
  { freq: 60, label: '60', type: 'lowshelf' },
  { freq: 170, label: '170', type: 'peaking' },
  { freq: 310, label: '310', type: 'peaking' },
  { freq: 600, label: '600', type: 'peaking' },
  { freq: 1000, label: '1K', type: 'peaking' },
  { freq: 3000, label: '3K', type: 'peaking' },
  { freq: 6000, label: '6K', type: 'peaking' },
  { freq: 12000, label: '12K', type: 'peaking' },
  { freq: 14000, label: '14K', type: 'peaking' },
  { freq: 16000, label: '16K', type: 'highshelf' },
];

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preamp: 0 },
  { id: 'rock', name: 'Rock', gains: [5, 3.5, -1, -2.5, -1, 2, 4, 5, 5, 4], preamp: -1 },
  { id: 'electronic', name: 'Electronic', gains: [4.5, 4, 1, 0, -2, 2, 1, 2, 4.5, 5], preamp: -1 },
  { id: 'hiphop', name: 'Hip-Hop', gains: [5.5, 4.5, 1.5, 2.5, -1, -1, 1.5, 0, 2, 3], preamp: -2 },
  { id: 'bass', name: 'Bass Boost', gains: [6.5, 5.5, 4, 2, 0, 0, 0, 0, 0, 0], preamp: -2 },
  { id: 'treble', name: 'Treble Boost', gains: [0, 0, 0, 0, 0, 2, 4, 5.5, 6, 6.5], preamp: -1 },
  { id: 'vocal', name: 'Vocal', gains: [-2, -2.5, -1, 1.5, 4, 4.5, 3.5, 1, 0, -1], preamp: 0 },
  { id: 'jazz', name: 'Jazz', gains: [3.5, 2.5, 1, 2, -1.5, -1.5, 0, 1.5, 3, 3.5], preamp: 0 },
  { id: 'classical', name: 'Classical', gains: [0, 0, 0, 0, 0, 0, -3.5, -3.5, -3.5, -5], preamp: 0 },
  { id: 'live', name: 'Live', gains: [-2.5, 0, 2.5, 3.5, 3.5, 3.5, 2.5, 2, 1.5, 1], preamp: -1 },
];

export const VISUALIZER_MODES: { id: VisualizerMode; name: string; key: string }[] = [
  { id: 'spectrum', name: 'Spectrum', key: '1' },
  { id: 'oscilloscope', name: 'Oscilloscope', key: '2' },
  { id: 'tunnel', name: 'Tunnel', key: '3' },
  { id: 'radial', name: 'Radial', key: '4' },
  { id: 'stereo', name: 'Stereo Bars', key: '5' },
  { id: 'fire', name: 'Thermal', key: '6' },
];

export const VISUALIZER_SKINS: VisualizerSkin[] = [
  {
    id: 'winamp',
    name: 'Classic',
    low: '#22C55E',
    mid: '#EAB308',
    high: '#EF4444',
    peak: '#E6F5E8',
    scope: '#4ADE80',
    scopeGlow: 'rgba(74, 222, 128, 0.35)',
    bg: '#050806',
    grid: 'rgba(74, 222, 128, 0.08)',
    accent: '#4ADE80',
  },
  {
    id: 'amber',
    name: 'Amber',
    low: '#B45309',
    mid: '#F59E0B',
    high: '#FEF08A',
    peak: '#FFFBEB',
    scope: '#FBBF24',
    scopeGlow: 'rgba(251, 191, 36, 0.35)',
    bg: '#090704',
    grid: 'rgba(245, 158, 11, 0.08)',
    accent: '#F59E0B',
  },
  {
    id: 'ice',
    name: 'Ice',
    low: '#0284C7',
    mid: '#38BDF8',
    high: '#E0F2FE',
    peak: '#FFFFFF',
    scope: '#38BDF8',
    scopeGlow: 'rgba(56, 189, 248, 0.35)',
    bg: '#05080B',
    grid: 'rgba(56, 189, 248, 0.08)',
    accent: '#38BDF8',
  },
  {
    id: 'mono',
    name: 'Studio Mono',
    low: '#64748B',
    mid: '#CBD5E1',
    high: '#FFFFFF',
    peak: '#F8FAFC',
    scope: '#E2E8F0',
    scopeGlow: 'rgba(226, 232, 240, 0.25)',
    bg: '#08090B',
    grid: 'rgba(255, 255, 255, 0.07)',
    accent: '#E2E8F0',
  },
  {
    id: 'infrared',
    name: 'Infrared',
    low: '#9F1239',
    mid: '#F43F5E',
    high: '#FDBA74',
    peak: '#FFF1F2',
    scope: '#FB7185',
    scopeGlow: 'rgba(244, 63, 94, 0.35)',
    bg: '#0A0507',
    grid: 'rgba(244, 63, 94, 0.08)',
    accent: '#F43F5E',
  },
];

export const DEFAULT_VIDEO_ADJUSTMENTS: VideoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  fit: 'contain',
  showSpectrumOverlay: false,
};

export const DEFAULT_VISUALIZER_SETTINGS: VisualizerSettings = {
  mode: 'spectrum',
  skin: 'winamp',
  peakHold: true,
  mirror: false,
  scanlines: true,
  autoCycle: false,
  sensitivity: 1.15,
  smoothing: 0.78,
  fftSize: 2048,
};

export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];
