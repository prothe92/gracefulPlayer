import React, { useState } from 'react';
import { BookmarkPlus, Trash2 } from 'lucide-react';
import type { Bookmark } from '../types/media';
import { formatTime } from '../utils/mediaUtils';

interface BookmarksPanelProps {
  bookmarks: Bookmark[];
  currentTime: number;
  disabled: boolean;
  onAdd: (label: string) => void;
  onJump: (time: number) => void;
  onRemove: (id: string) => void;
}

export const BookmarksPanel: React.FC<BookmarksPanelProps> = ({
  bookmarks,
  currentTime,
  disabled,
  onAdd,
  onJump,
  onRemove,
}) => {
  const [label, setLabel] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    onAdd(label.trim() || `Marker at ${formatTime(currentTime)}`);
    setLabel('');
  };

  const sorted = [...bookmarks].sort((a, b) => a.time - b.time);

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          disabled={disabled}
          placeholder={`Note at ${formatTime(currentTime)}...`}
          className="flex-1 bg-[#0C0F13] border border-white/[0.1] focus:border-amber-500 rounded-md px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <BookmarkPlus className="w-3.5 h-3.5" />
          Add Marker
        </button>
      </form>

      {sorted.length === 0 ? (
        <p className="text-xs text-zinc-500 py-4 text-center">
          No markers saved for this track yet. Markers persist locally in your browser.
        </p>
      ) : (
        <div className="divide-y divide-white/[0.06] max-h-[200px] overflow-y-auto studio-scroll">
          {sorted.map((bm) => (
            <div key={bm.id} className="flex items-center justify-between gap-3 py-2">
              <button
                type="button"
                onClick={() => onJump(bm.time)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left group"
              >
                <span className="font-mono text-xs tabular-nums text-sky-400 group-hover:text-sky-300 shrink-0">
                  {formatTime(bm.time)}
                </span>
                <span className="text-xs text-zinc-300 group-hover:text-zinc-100 truncate">
                  {bm.label}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemove(bm.id)}
                className="p-1 text-zinc-500 hover:text-rose-400 shrink-0"
                aria-label={`Remove marker ${bm.label}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
