import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Film,
  Music,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Track } from '../types/media';
import { formatFileSize, formatTime } from '../utils/mediaUtils';

interface PlaylistPanelProps {
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onSelectTrack: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onMoveTrack: (fromIndex: number, toIndex: number) => void;
  onClearAll: () => void;
  onTriggerUpload: () => void;
}

type FilterKind = 'all' | 'audio' | 'video';

export const PlaylistPanel: React.FC<PlaylistPanelProps> = ({
  tracks,
  currentTrackId,
  isPlaying,
  onSelectTrack,
  onRemoveTrack,
  onMoveTrack,
  onClearAll,
  onTriggerUpload,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('all');
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredTracks = tracks.filter((track) => {
    const matchKind =
      filter === 'all' ||
      (filter === 'video' ? track.kind === 'video' : track.kind !== 'video');
    if (!matchKind) return false;
    if (!normalizedQuery) return true;
    return (
      track.title.toLowerCase().includes(normalizedQuery) ||
      track.artist.toLowerCase().includes(normalizedQuery) ||
      track.name.toLowerCase().includes(normalizedQuery) ||
      track.format.toLowerCase().includes(normalizedQuery)
    );
  });

  const totalDuration = tracks.reduce((sum, t) => sum + (t.duration || 0), 0);

  return (
    <div className="flex flex-col h-full">
      {/* Header & actions */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Queue</h2>
          <p className="text-xs text-zinc-500 tabular-nums mt-0.5">
            {tracks.length} {tracks.length === 1 ? 'item' : 'items'}
            {totalDuration > 0 ? ` · ${formatTime(totalDuration)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap shrink-0"
              title="Clear queue"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Search & filter controls */}
      {tracks.length > 0 && (
        <div className="flex flex-col gap-2.5 py-3 border-b border-white/[0.06]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tracks or formats..."
              className="w-full bg-[#0C0F13] border border-white/[0.08] focus:border-amber-500/70 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0C0F13] rounded-md border border-white/[0.06]">
            {(['all', 'audio', 'video'] as FilterKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`flex-1 px-2.5 py-1 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap ${
                  filter === k
                    ? 'bg-white/[0.1] text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Track list */}
      <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-white/[0.05] mt-1 min-h-[200px] max-h-[520px]">
        {tracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-12 px-4">
            <Music className="w-6 h-6 text-zinc-600 mb-2.5" />
            <p className="text-sm font-medium text-zinc-300">No media queued</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-[220px]">
              Drop MP3, WAV, FLAC, or MP4 files anywhere to build a playlist.
            </p>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            No items match your filter.
          </div>
        ) : (
          filteredTracks.map((track) => {
            const realIndex = tracks.findIndex((t) => t.id === track.id);
            const active = track.id === currentTrackId;
            const canReorder = filter === 'all' && !normalizedQuery;
            return (
              <div
                key={track.id}
                draggable={canReorder}
                onDragStart={() => setDragIdx(realIndex)}
                onDragOver={(e) => {
                  if (canReorder) e.preventDefault();
                }}
                onDrop={() => {
                  if (canReorder && dragIdx !== null && dragIdx !== realIndex) {
                    onMoveTrack(dragIdx, realIndex);
                  }
                  setDragIdx(null);
                }}
                className={`group flex items-center gap-2.5 py-2.5 px-2 transition-colors ${
                  active ? 'bg-amber-500/[0.08]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(track.id)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                >
                  <div className="w-7 h-7 rounded bg-white/[0.05] flex items-center justify-center shrink-0 text-zinc-400">
                    {active && isPlaying ? (
                      <Play className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                    ) : track.kind === 'video' ? (
                      <Film className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : ''}`} />
                    ) : (
                      <Music className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : ''}`} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-medium truncate ${
                        active ? 'text-amber-300' : 'text-zinc-200'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate mt-0.5 tabular-nums">
                      {track.artist} · {track.format} · {formatFileSize(track.size)}
                    </div>
                  </div>
                </button>

                <span className="font-mono text-[11px] tabular-nums text-zinc-500 shrink-0 group-hover:hidden">
                  {track.duration > 0 ? formatTime(track.duration) : '--:--'}
                </span>

                <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                  {canReorder && (
                    <>
                      <button
                        type="button"
                        onClick={() => onMoveTrack(realIndex, Math.max(0, realIndex - 1))}
                        disabled={realIndex === 0}
                        className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-30"
                        aria-label="Move track up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onMoveTrack(realIndex, Math.min(tracks.length - 1, realIndex + 1))
                        }
                        disabled={realIndex === tracks.length - 1}
                        className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-30"
                        aria-label="Move track down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveTrack(track.id)}
                    className="p-1 text-zinc-500 hover:text-rose-400"
                    aria-label={`Remove ${track.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
