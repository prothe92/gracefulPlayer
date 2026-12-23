import React, { useRef, useState } from 'react';
import type { Bookmark } from '../types/media';
import { formatTime } from '../utils/mediaUtils';

interface ScrubBarProps {
  currentTime: number;
  duration: number;
  loopA: number | null;
  loopB: number | null;
  bookmarks: Bookmark[];
  onSeek: (time: number) => void;
  disabled?: boolean;
}

export const ScrubBar: React.FC<ScrubBarProps> = ({
  currentTime,
  duration,
  loopA,
  loopB,
  bookmarks,
  onSeek,
  disabled = false,
}) => {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number>(0);
  const [dragging, setDragging] = useState(false);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progress = safeDuration > 0 ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100)) : 0;

  const computeTime = (clientX: number): { ratio: number; time: number; px: number } => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || safeDuration <= 0) {
      return { ratio: 0, time: 0, px: 0 };
    }
    const px = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const ratio = px / rect.width;
    return { ratio, time: ratio * safeDuration, px };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || safeDuration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const { time } = computeTime(e.clientX);
    onSeek(time);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (safeDuration <= 0) return;
    const { px, time } = computeTime(e.clientX);
    setHoverX(px);
    setHoverTime(time);
    if (dragging) {
      onSeek(time);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const loopAPct = loopA !== null && safeDuration > 0 ? (loopA / safeDuration) * 100 : null;
  const loopBPct = loopB !== null && safeDuration > 0 ? (loopB / safeDuration) * 100 : null;
  const hasRange = loopAPct !== null && loopBPct !== null && loopBPct > loopAPct;

  return (
    <div className="flex flex-col gap-1.5 w-full select-none">
      <div
        ref={barRef}
        className={`group relative h-7 flex items-center ${disabled || safeDuration <= 0 ? 'cursor-default opacity-50' : 'cursor-pointer'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setHoverX(null);
          setDragging(false);
        }}
        role="slider"
        aria-label="Seek timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (disabled || safeDuration <= 0) return;
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(safeDuration, currentTime + 5));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, currentTime - 5));
          }
        }}
      >
        {/* Hover time tooltip */}
        {hoverX !== null && safeDuration > 0 && (
          <div
            className="pointer-events-none absolute -top-7 -translate-x-1/2 px-1.5 py-0.5 bg-[#1D222B] border border-white/15 rounded text-[11px] font-mono tabular-nums text-zinc-100 shadow-lg z-20"
            style={{ left: hoverX }}
          >
            {formatTime(hoverTime)}
          </div>
        )}

        {/* Base track */}
        <div className="relative w-full h-1.5 group-hover:h-2 transition-[height] duration-150 bg-white/[0.1] rounded-xs overflow-visible">
          {/* A-B Loop region */}
          {hasRange && loopAPct !== null && loopBPct !== null && (
            <div
              className="absolute top-0 bottom-0 bg-amber-500/30 border-x border-amber-400"
              style={{ left: `${loopAPct}%`, width: `${loopBPct - loopAPct}%` }}
            />
          )}

          {/* Progress fill */}
          <div
            className="absolute top-0 bottom-0 left-0 bg-amber-500 rounded-l-xs"
            style={{ width: `${progress}%` }}
          />

          {/* A & B single markers */}
          {loopAPct !== null && (
            <div
              className="absolute -top-1.5 -bottom-1.5 w-[2px] bg-amber-400 pointer-events-none"
              style={{ left: `${loopAPct}%` }}
              title={`Loop A: ${formatTime(loopA ?? 0)}`}
            />
          )}
          {loopBPct !== null && (
            <div
              className="absolute -top-1.5 -bottom-1.5 w-[2px] bg-emerald-400 pointer-events-none"
              style={{ left: `${loopBPct}%` }}
              title={`Loop B: ${formatTime(loopB ?? 0)}`}
            />
          )}

          {/* Bookmark ticks */}
          {safeDuration > 0 &&
            bookmarks.map((bm) => {
              const pct = (bm.time / safeDuration) * 100;
              return (
                <div
                  key={bm.id}
                  className="absolute -top-1 bottom-auto w-1.5 h-1.5 -translate-x-1/2 rounded-xs bg-sky-400 pointer-events-none"
                  style={{ left: `${pct}%` }}
                  title={`${formatTime(bm.time)} — ${bm.label}`}
                />
              );
            })}

          {/* Scrubber thumb */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-xs bg-zinc-100 border border-black shadow-md transition-transform duration-100 group-hover:scale-110"
            style={{ left: `${progress}%` }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
        <span className="text-zinc-200">{formatTime(currentTime)}</span>
        <span className="text-zinc-500">
          {safeDuration > 0 ? `-${formatTime(Math.max(0, safeDuration - currentTime))}` : '--:--'}
        </span>
        <span>{safeDuration > 0 ? formatTime(safeDuration) : '00:00'}</span>
      </div>
    </div>
  );
};
