import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';

interface StereoVuMeterProps {
  isPlaying: boolean;
}

export const StereoVuMeter: React.FC<StereoVuMeterProps> = ({ isPlaying }) => {
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  const peakLRef = useRef<HTMLDivElement | null>(null);
  const peakRRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let peakL = 0;
    let peakR = 0;
    let bufL = new Uint8Array(256);
    let bufR = new Uint8Array(256);

    const calcRms = (arr: Uint8Array): number => {
      let sum = 0;
      for (let i = 0; i < arr.length; i++) {
        const v = (arr[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / arr.length) * 2.4);
    };

    const tick = () => {
      const { left, right } = audioEngine.getStereoAnalysers();
      let l = 0;
      let r = 0;

      if (left && right && isPlaying) {
        if (bufL.length !== left.fftSize) bufL = new Uint8Array(left.fftSize);
        if (bufR.length !== right.fftSize) bufR = new Uint8Array(right.fftSize);
        left.getByteTimeDomainData(bufL);
        right.getByteTimeDomainData(bufR);
        l = calcRms(bufL);
        r = calcRms(bufR);
      }

      peakL = l >= peakL ? l : Math.max(0, peakL - 0.012);
      peakR = r >= peakR ? r : Math.max(0, peakR - 0.012);

      if (leftRef.current) leftRef.current.style.transform = `scaleX(${l.toFixed(3)})`;
      if (rightRef.current) rightRef.current.style.transform = `scaleX(${r.toFixed(3)})`;
      if (peakLRef.current) peakLRef.current.style.left = `${(peakL * 100).toFixed(1)}%`;
      if (peakRRef.current) peakRRef.current.style.left = `${(peakR * 100).toFixed(1)}%`;

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  return (
    <div className="flex flex-col gap-1.5 w-full min-w-[120px] max-w-[200px]" aria-label="Stereo output level meter">
      <div className="flex items-center gap-2">
        <span className="font-mono text-[10px] text-zinc-500 w-3">L</span>
        <div className="relative h-1.5 flex-1 bg-white/[0.06] rounded-[1px] overflow-hidden">
          <div
            ref={leftRef}
            className="h-full w-full origin-left bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
            style={{ transform: 'scaleX(0)' }}
          />
          <div
            ref={peakLRef}
            className="absolute top-0 bottom-0 w-[2px] bg-white/85 -translate-x-full"
            style={{ left: '0%' }}
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-mono text-[10px] text-zinc-500 w-3">R</span>
        <div className="relative h-1.5 flex-1 bg-white/[0.06] rounded-[1px] overflow-hidden">
          <div
            ref={rightRef}
            className="h-full w-full origin-left bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
            style={{ transform: 'scaleX(0)' }}
          />
          <div
            ref={peakRRef}
            className="absolute top-0 bottom-0 w-[2px] bg-white/85 -translate-x-full"
            style={{ left: '0%' }}
          />
        </div>
      </div>
    </div>
  );
};
