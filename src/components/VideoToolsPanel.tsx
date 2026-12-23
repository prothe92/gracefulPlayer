import React, { useRef } from 'react';
import {
  Camera,
  Captions,
  ChevronLeft,
  ChevronRight,
  PictureInPicture2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { SubtitleTrack, VideoAdjustments } from '../types/media';

interface VideoToolsPanelProps {
  adjustments: VideoAdjustments;
  subtitle: SubtitleTrack | null;
  pipSupported: boolean;
  onChange: (next: VideoAdjustments) => void;
  onReset: () => void;
  onStepFrame: (delta: number) => void;
  onCaptureSnapshot: () => void;
  onTogglePip: () => void;
  onLoadSubtitleFile: (file: File) => void;
  onClearSubtitle: () => void;
}

export const VideoToolsPanel: React.FC<VideoToolsPanelProps> = ({
  adjustments,
  subtitle,
  pipSupported,
  onChange,
  onReset,
  onStepFrame,
  onCaptureSnapshot,
  onTogglePip,
  onLoadSubtitleFile,
  onClearSubtitle,
}) => {
  const subInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="flex flex-col gap-5">
      {/* Quick action row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev Frame
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 transition-colors whitespace-nowrap"
          >
            Next Frame
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onCaptureSnapshot}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 transition-colors whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Snapshot PNG
          </button>
          {pipSupported && (
            <button
              type="button"
              onClick={onTogglePip}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 transition-colors whitespace-nowrap"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
              PiP
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-400 hover:text-zinc-200 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Picture
        </button>
      </div>

      {/* Fit & Overlay controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-400">Aspect Fit</span>
          <div className="flex items-center gap-1 p-1 bg-[#0C0F13] rounded-md border border-white/[0.06]">
            {(['contain', 'cover', 'fill'] as const).map((fit) => (
              <button
                key={fit}
                type="button"
                onClick={() => onChange({ ...adjustments, fit })}
                className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
                  adjustments.fit === fit
                    ? 'bg-white/[0.1] text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {fit}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onChange({
              ...adjustments,
              showSpectrumOverlay: !adjustments.showSpectrumOverlay,
            })
          }
          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
            adjustments.showSpectrumOverlay
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
              : 'bg-white/[0.03] border-white/[0.1] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {adjustments.showSpectrumOverlay ? 'Spectrum Overlay On' : 'Spectrum Overlay Off'}
        </button>
      </div>

      {/* Picture adjustment sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
        <label className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Brightness</span>
            <span className="font-mono tabular-nums text-zinc-300">{adjustments.brightness}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={150}
            value={adjustments.brightness}
            onChange={(e) => onChange({ ...adjustments, brightness: Number(e.target.value) })}
            className="studio-slider"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Contrast</span>
            <span className="font-mono tabular-nums text-zinc-300">{adjustments.contrast}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={150}
            value={adjustments.contrast}
            onChange={(e) => onChange({ ...adjustments, contrast: Number(e.target.value) })}
            className="studio-slider"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Saturation</span>
            <span className="font-mono tabular-nums text-zinc-300">{adjustments.saturation}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            value={adjustments.saturation}
            onChange={(e) => onChange({ ...adjustments, saturation: Number(e.target.value) })}
            className="studio-slider"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Hue Shift</span>
            <span className="font-mono tabular-nums text-zinc-300">{adjustments.hue}°</span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            value={adjustments.hue}
            onChange={(e) => onChange({ ...adjustments, hue: Number(e.target.value) })}
            className="studio-slider"
          />
        </label>
      </div>

      {/* Subtitles uploader */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <Captions className="w-4 h-4 text-zinc-400 shrink-0" />
          <span className="text-xs text-zinc-300 truncate">
            {subtitle ? subtitle.name : 'No subtitle track loaded (.vtt or .srt)'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={subInputRef}
            type="file"
            accept=".vtt,.srt,text/vtt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onLoadSubtitleFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => subInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-200 transition-colors whitespace-nowrap"
          >
            Load Subtitles
          </button>
          {subtitle && (
            <button
              type="button"
              onClick={onClearSubtitle}
              className="p-1.5 text-zinc-400 hover:text-rose-400 rounded-md hover:bg-rose-500/10"
              aria-label="Remove subtitle track"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
