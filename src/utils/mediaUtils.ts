import type { MediaKind } from '../types/media';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Built-in';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function getFileExtension(name: string): string {
  const parts = name.split('.');
  if (parts.length < 2) return 'MEDIA';
  return parts[parts.length - 1].toUpperCase();
}

export function detectMediaKind(file: File): MediaKind | null {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.toLowerCase().split('.').pop() || '';
  const videoExts = ['mp4', 'm4v', 'webm', 'mov', 'ogv', 'mkv', 'avi'];
  const audioExts = ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus', 'weba', 'wma'];

  if (mime.startsWith('video/') || videoExts.includes(ext)) return 'video';
  if (mime.startsWith('audio/') || audioExts.includes(ext)) return 'audio';
  return null;
}

export function stripExtension(name: string): string {
  return name.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim();
}

/** Convert an SRT subtitle string into valid WebVTT format. */
export function convertSrtToVtt(srt: string): string {
  const normalized = srt.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const converted = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2'
  );
  if (converted.startsWith('WEBVTT')) return converted;
  return `WEBVTT\n\n${converted}\n`;
}

export interface ParsedId3Tags {
  title?: string;
  artist?: string;
  album?: string;
  coverUrl?: string;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeId3Text(bytes: Uint8Array, encoding: number): string {
  try {
    let decoder: TextDecoder;
    if (encoding === 1) {
      decoder = new TextDecoder('utf-16');
    } else if (encoding === 2) {
      decoder = new TextDecoder('utf-16be');
    } else if (encoding === 3) {
      decoder = new TextDecoder('utf-8');
    } else {
      decoder = new TextDecoder('iso-8859-1');
    }
    return decoder.decode(bytes).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

/**
 * Pure client-side ID3v2.3 / ID3v2.4 parser for MP3 metadata & embedded album art.
 * Reads only the first ~2 MB of the file to stay fast and memory-safe.
 */
export async function parseId3Tags(file: File): Promise<ParsedId3Tags> {
  const tags: ParsedId3Tags = {};
  if (!file.name.toLowerCase().endsWith('.mp3') && !file.type.includes('mpeg')) {
    return tags;
  }

  try {
    const sliceSize = Math.min(file.size, 2 * 1024 * 1024);
    const buffer = await file.slice(0, sliceSize).arrayBuffer();
    const view = new DataView(buffer);
    if (buffer.byteLength < 10) return tags;

    // Check "ID3" magic header
    if (
      view.getUint8(0) !== 0x49 ||
      view.getUint8(1) !== 0x44 ||
      view.getUint8(2) !== 0x33
    ) {
      return tags;
    }

    const version = view.getUint8(3);
    if (version !== 3 && version !== 4) return tags;

    const tagSize = readSynchsafeInt(view, 6);
    const limit = Math.min(10 + tagSize, buffer.byteLength);
    let offset = 10;

    while (offset + 10 <= limit) {
      const frameId = String.fromCharCode(
        view.getUint8(offset),
        view.getUint8(offset + 1),
        view.getUint8(offset + 2),
        view.getUint8(offset + 3)
      );
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

      const frameSize =
        version === 4
          ? readSynchsafeInt(view, offset + 4)
          : view.getUint32(offset + 4, false);
      if (frameSize <= 0 || offset + 10 + frameSize > buffer.byteLength) break;

      const dataStart = offset + 10;
      const frameBytes = new Uint8Array(buffer, dataStart, frameSize);

      if (frameId === 'TIT2' && frameSize > 1) {
        tags.title = decodeId3Text(frameBytes.subarray(1), frameBytes[0]) || tags.title;
      } else if (frameId === 'TPE1' && frameSize > 1) {
        tags.artist = decodeId3Text(frameBytes.subarray(1), frameBytes[0]) || tags.artist;
      } else if (frameId === 'TALB' && frameSize > 1) {
        tags.album = decodeId3Text(frameBytes.subarray(1), frameBytes[0]) || tags.album;
      } else if (frameId === 'APIC' && !tags.coverUrl && frameSize > 4) {
        const encoding = frameBytes[0];
        let pos = 1;
        while (pos < frameBytes.length && frameBytes[pos] !== 0) pos++;
        const mime =
          decodeId3Text(frameBytes.subarray(1, pos), 0) || 'image/jpeg';
        pos += 2; // skip null terminator and picture type byte
        // skip description string
        if (encoding === 1 || encoding === 2) {
          while (pos + 1 < frameBytes.length && !(frameBytes[pos] === 0 && frameBytes[pos + 1] === 0)) {
            pos += 2;
          }
          pos += 2;
        } else {
          while (pos < frameBytes.length && frameBytes[pos] !== 0) pos++;
          pos += 1;
        }
        if (pos < frameBytes.length) {
          const imageBytes = frameBytes.subarray(pos);
          if (imageBytes.length > 100) {
            const blob = new Blob([imageBytes], { type: mime });
            tags.coverUrl = URL.createObjectURL(blob);
          }
        }
      }

      offset += 10 + frameSize;
    }
  } catch {
    // Gracefully ignore malformed tags
  }

  return tags;
}

export function loadLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveLocalJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota or private mode
  }
}
