import React from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { EQ_BANDS, EQ_PRESETS, type EqPreset } from '../types/media';

interface EqualizerPanelProps {
  gains: number[];
  preamp: number;
  bypass: boolean;
  compressor: boolean;
  balance: number;
  activePresetId: string;
  customPreset: EqPreset | null;
  onChangeBand: (index: number, gain: number) => void;
  onChangePreamp: (db: number) => void;
  onSelectPreset: (preset: EqPreset) => void;
  onSaveCustomPreset: () => void;
  onToggleBypass: () => void;
  onToggleCompressor: () => void;
  onChangeBalance: (val: number) => void;
  onReset: () => void;
}

export const EqualizerPanel: React.FC<EqualizerPanelProps> = ({
  gains,
  preamp,
  bypass,
  compressor,
  balance,
  activePresetId,
  customPreset,
  onChangeBand,
  onChangePreamp,
  onSelectPreset,
  onSaveCustomPreset,
  onToggleBypass,
  onToggleCompressor,
  onChangeBalance,
  onReset,
}) => {
  // Build live SVG frequency response polyline
  const curveW = 560;
  const curveH = 68;
  const midY = curveH / 2;
  const points = gains.map((g, idx) => {
    const x = (idx / (gains.length - 1)) * curveW;
    const effective = bypass ? 0 : g;
    const y = midY - (effective / 12) * (curveH * 0.4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPoints = `0,${curveH} ${points.join(' ')} ${curveW},${curveH}`;

  const allPresets = customPreset ? [...EQ_PRESETS, customPreset] : EQ_PRESETS;

  return (
    <div className="flex flex-col gap-5">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={onToggleBypass}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              !bypass
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                : 'bg-white/[0.03] border-white/[0.1] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {bypass ? 'EQ Bypassed' : 'EQ Active'}
          </button>

          <button
            type="button"
            onClick={onToggleCompressor}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              compressor
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-white/[0.03] border-white/[0.1] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {compressor ? 'Normalizer On' : 'Normalizer Off'}
          </button>

          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="whitespace-nowrap">Preset</span>
            <select
              value={activePresetId}
              onChange={(e) => {
                const found = allPresets.find((p) => p.id === e.target.value);
                if (found) onSelectPreset(found);
              }}
              className="bg-[#0E1115] border border-white/[0.12] rounded-md px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
            >
              {activePresetId === 'manual' && <option value="manual">Manual</option>}
              {allPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveCustomPreset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            Save Preset
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-400 hover:text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Live SVG EQ curve readout */}
      <div className="relative h-[68px] w-full bg-[#090B0E] border border-white/[0.06] rounded-md overflow-hidden">
        <svg viewBox={`0 0 ${curveW} ${curveH}`} preserveAspectRatio="none" className="w-full h-full">
          <line x1="0" y1={midY} x2={curveW} y2={midY} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
          <line x1="0" y1={curveH * 0.25} x2={curveW} y2={curveH * 0.25} stroke="rgba(255,255,255,0.04)" />
          <line x1="0" y1={curveH * 0.75} x2={curveW} y2={curveH * 0.75} stroke="rgba(255,255,255,0.04)" />
          <polygon
            points={areaPoints}
            fill={bypass ? 'rgba(161,161,170,0.08)' : 'rgba(245,158,11,0.14)'}
          />
          <polyline
            fill="none"
            stroke={bypass ? '#71717A' : '#F59E0B'}
            strokeWidth="2"
            strokeLinejoin="round"
            points={points.join(' ')}
          />
        </svg>
        <div className="pointer-events-none absolute top-1.5 left-2 font-mono text-[10px] text-zinc-500 tabular-nums">
          +12 dB
        </div>
        <div className="pointer-events-none absolute bottom-1.5 left-2 font-mono text-[10px] text-zinc-500 tabular-nums">
          -12 dB
        </div>
      </div>

      {/* Fader bank: Preamp + 10 Bands */}
      <div className="overflow-x-auto studio-scroll pb-2">
        <div className="flex items-end justify-between gap-2 min-w-[560px]">
          {/* Preamp fader */}
          <div className="flex flex-col items-center gap-2 pr-4 border-r border-white/[0.08]">
            <span className="font-mono text-[10px] tabular-nums text-amber-400">
              {preamp > 0 ? `+${preamp.toFixed(0)}` : preamp.toFixed(0)} dB
            </span>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={preamp}
              onChange={(e) => onChangePreamp(parseFloat(e.target.value))}
              className="eq-fader"
              aria-label="Preamp gain"
            />
            <span className="font-mono text-[10px] text-zinc-400 font-semibold">PRE</span>
          </div>

          {EQ_BANDS.map((band, idx) => {
            const g = gains[idx] ?? 0;
            return (
              <div key={band.freq} className="flex flex-col items-center gap-2 flex-1">
                <span className="font-mono text-[10px] tabular-nums text-zinc-300">
                  {g > 0 ? `+${g.toFixed(0)}` : g.toFixed(0)}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={g}
                  onChange={(e) => onChangeBand(idx, parseFloat(e.target.value))}
                  className="eq-fader"
                  aria-label={`${band.label} Hz equalizer band`}
                />
                <span className="font-mono text-[10px] text-zinc-500">{band.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stereo Balance slider */}
      <div className="flex items-center gap-4 pt-3 border-t border-white/[0.08]">
        <span className="text-xs text-zinc-400 whitespace-nowrap w-24">Stereo Balance</span>
        <span className="font-mono text-[11px] text-zinc-500 w-3">L</span>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={balance}
          onChange={(e) => onChangeBalance(parseFloat(e.target.value))}
          className="studio-slider flex-1"
          aria-label="Stereo balance"
        />
        <span className="font-mono text-[11px] text-zinc-500 w-3">R</span>
        <span className="font-mono text-[11px] tabular-nums text-zinc-300 w-16 text-right">
          {Math.abs(balance) < 0.02
            ? 'Center'
            : balance < 0
              ? `L ${Math.round(Math.abs(balance) * 100)}%`
              : `R ${Math.round(balance * 100)}%`}
        </span>
      </div>
    </div>
  );
};
