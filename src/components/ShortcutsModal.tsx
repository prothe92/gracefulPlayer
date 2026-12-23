import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: 'Space', action: 'Play or pause' },
  { keys: '← / →', action: 'Seek backward / forward 5s' },
  { keys: 'Shift + ← / →', action: 'Seek backward / forward 15s' },
  { keys: '↑ / ↓', action: 'Volume up / down' },
  { keys: 'M', action: 'Mute or unmute' },
  { keys: 'V', action: 'Cycle Winamp visualizer mode' },
  { keys: '1 – 6', action: 'Jump directly to visualizer mode' },
  { keys: 'F', action: 'Toggle fullscreen stage' },
  { keys: 'S', action: 'Toggle shuffle' },
  { keys: 'L', action: 'Cycle repeat mode (Off / All / One)' },
  { keys: '[ / ]', action: 'Decrease / increase playback speed' },
  { keys: 'A / B', action: 'Set A-B loop start / end markers' },
  { keys: 'C', action: 'Capture PNG snapshot (video)' },
  { keys: '?', action: 'Toggle this shortcuts guide' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#13161B] border border-white/[0.12] rounded-lg shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-zinc-100">Keyboard Shortcuts</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-white/[0.06]"
            aria-label="Close shortcuts dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-white/[0.05] mt-2 max-h-[65vh] overflow-y-auto studio-scroll">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between py-2.5 gap-4">
              <span className="text-sm text-zinc-300">{s.action}</span>
              <kbd className="font-mono text-xs text-amber-300 bg-[#0B0D10] border border-white/[0.12] rounded px-2 py-1 whitespace-nowrap shrink-0">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
