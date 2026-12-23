import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  Film,
  Maximize2,
  Minimize2,
  Moon,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioEngine } from './audio/audioEngine';
import { generateDemoAudioTrack } from './audio/demoSynth';
import { BookmarksPanel } from './components/BookmarksPanel';
import { EqualizerPanel } from './components/EqualizerPanel';
import { PlaylistPanel } from './components/PlaylistPanel';
import { ScrubBar } from './components/ScrubBar';
import { ShortcutsModal } from './components/ShortcutsModal';
import { StereoVuMeter } from './components/StereoVuMeter';
import { VideoToolsPanel } from './components/VideoToolsPanel';
import { WinampVisualizer } from './components/WinampVisualizer';
import {
  DEFAULT_VIDEO_ADJUSTMENTS,
  DEFAULT_VISUALIZER_SETTINGS,
  EQ_BANDS,
  PLAYBACK_RATES,
  VISUALIZER_MODES,
  VISUALIZER_SKINS,
  type Bookmark,
  type EqPreset,
  type RepeatMode,
  type SubtitleTrack,
  type Track,
  type VideoAdjustments,
  type VisualizerSettings,
  type VisualizerSkinId,
} from './types/media';
import {
  convertSrtToVtt,
  detectMediaKind,
  formatFileSize,
  formatTime,
  getFileExtension,
  loadLocalJson,
  parseId3Tags,
  saveLocalJson,
  stripExtension,
} from './utils/mediaUtils';

type RackTab = 'eq' | 'video' | 'markers';

const STORAGE_KEYS = {
  eqGains: 'gracefulplayer.eq.gains',
  eqPreamp: 'gracefulplayer.eq.preamp',
  eqPreset: 'gracefulplayer.eq.preset',
  eqCustom: 'gracefulplayer.eq.custom',
  balance: 'gracefulplayer.audio.balance',
  volume: 'gracefulplayer.audio.volume',
  visualizer: 'gracefulplayer.visualizer',
  bookmarks: 'gracefulplayer.bookmarks',
};

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rackSectionRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Playlist & playback state
  const [tracks, setTracks] = useState<Track[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(() =>
    loadLocalJson<number>(STORAGE_KEYS.volume, 0.85)
  );
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isGeneratingDemo, setIsGeneratingDemo] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Sleep timer (minutes remaining -> target epoch ms)
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepDeadline, setSleepDeadline] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number>(0);

  // Audio DSP state
  const [eqGains, setEqGains] = useState<number[]>(() =>
    loadLocalJson<number[]>(STORAGE_KEYS.eqGains, EQ_BANDS.map(() => 0))
  );
  const [eqPreamp, setEqPreamp] = useState<number>(() =>
    loadLocalJson<number>(STORAGE_KEYS.eqPreamp, 0)
  );
  const [eqBypass, setEqBypass] = useState(false);
  const [compressor, setCompressor] = useState(false);
  const [balance, setBalance] = useState<number>(() =>
    loadLocalJson<number>(STORAGE_KEYS.balance, 0)
  );
  const [activePresetId, setActivePresetId] = useState<string>(() =>
    loadLocalJson<string>(STORAGE_KEYS.eqPreset, 'flat')
  );
  const [customPreset, setCustomPreset] = useState<EqPreset | null>(() =>
    loadLocalJson<EqPreset | null>(STORAGE_KEYS.eqCustom, null)
  );

  // Visualizer & video state
  const [visSettings, setVisSettings] = useState<VisualizerSettings>(() => ({
    ...DEFAULT_VISUALIZER_SETTINGS,
    ...loadLocalJson<Partial<VisualizerSettings>>(STORAGE_KEYS.visualizer, {}),
  }));
  const [videoAdj, setVideoAdj] = useState<VideoAdjustments>(DEFAULT_VIDEO_ADJUSTMENTS);
  const [subtitle, setSubtitle] = useState<SubtitleTrack | null>(null);

  // Bookmarks persisted per track storageKey
  const [bookmarksByTrack, setBookmarksByTrack] = useState<Record<string, Bookmark[]>>(() =>
    loadLocalJson<Record<string, Bookmark[]>>(STORAGE_KEYS.bookmarks, {})
  );

  // UI state
  const [rackTab, setRackTab] = useState<RackTab>('eq');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? null,
    [tracks, currentTrackId]
  );
  const isVideo = currentTrack?.kind === 'video';
  const currentBookmarks = currentTrack ? (bookmarksByTrack[currentTrack.storageKey] ?? []) : [];

  const getActiveMediaEl = useCallback((): HTMLMediaElement | null => {
    if (!currentTrack) return null;
    return currentTrack.kind === 'video' ? videoRef.current : audioRef.current;
  }, [currentTrack]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2400);
  }, []);

  // Persist user preferences
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.volume, volume);
  }, [volume]);
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.eqGains, eqGains);
  }, [eqGains]);
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.eqPreamp, eqPreamp);
  }, [eqPreamp]);
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.eqPreset, activePresetId);
  }, [activePresetId]);
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.eqCustom, customPreset);
  }, [customPreset]);
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.balance, balance);
  }, [balance]);
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.visualizer, visSettings);
  }, [visSettings]);
  useEffect(() => {
    saveLocalJson(STORAGE_KEYS.bookmarks, bookmarksByTrack);
  }, [bookmarksByTrack]);

  // Sync audio engine parameters
  useEffect(() => {
    audioEngine.setEqGains(eqGains, eqBypass);
  }, [eqGains, eqBypass]);

  useEffect(() => {
    audioEngine.setPreamp(eqPreamp);
  }, [eqPreamp]);

  useEffect(() => {
    audioEngine.setBalance(balance);
  }, [balance]);

  useEffect(() => {
    audioEngine.setCompressor(compressor);
  }, [compressor]);

  // Sync volume/mute/rate on both elements
  useEffect(() => {
    const effectiveVol = muted ? 0 : volume;
    if (audioRef.current) {
      audioRef.current.volume = effectiveVol;
      audioRef.current.playbackRate = playbackRate;
    }
    if (videoRef.current) {
      videoRef.current.volume = effectiveVol;
      videoRef.current.playbackRate = playbackRate;
    }
  }, [volume, muted, playbackRate, currentTrackId]);

  // Connect active element to Web Audio graph and load URL when track changes
  useEffect(() => {
    setErrorMsg(null);
    setLoopA(null);
    setLoopB(null);
    setCurrentTime(0);
    setDuration(currentTrack?.duration ?? 0);

    const a = audioRef.current;
    const v = videoRef.current;
    if (a) a.pause();
    if (v) v.pause();

    if (!currentTrack) {
      setIsPlaying(false);
      return;
    }

    const target = currentTrack.kind === 'video' ? v : a;
    if (!target) return;

    if (target.src !== currentTrack.url) {
      target.src = currentTrack.url;
      target.load();
    }
    target.volume = muted ? 0 : volume;
    target.playbackRate = playbackRate;

    if (currentTrack.kind === 'video') {
      setRackTab((prev) => (prev === 'eq' ? 'video' : prev));
    }

    const playNow = async () => {
      try {
        audioEngine.connectMediaElement(target);
        audioEngine.setEqGains(eqGains, eqBypass);
        audioEngine.setPreamp(eqPreamp);
        audioEngine.setBalance(balance);
        audioEngine.setCompressor(compressor);
        audioEngine.setAnalyserConfig(visSettings.fftSize, visSettings.smoothing);
        await target.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    };
    void playNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrackId]);

  // Visualizer auto-cycle interval
  useEffect(() => {
    if (!visSettings.autoCycle || !isPlaying) return;
    const timer = window.setInterval(() => {
      setVisSettings((prev) => {
        const idx = VISUALIZER_MODES.findIndex((m) => m.id === prev.mode);
        const next = VISUALIZER_MODES[(idx + 1) % VISUALIZER_MODES.length].id;
        return { ...prev, mode: next };
      });
    }, 12000);
    return () => window.clearInterval(timer);
  }, [visSettings.autoCycle, isPlaying]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepDeadline) {
      setSleepRemainingSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.round((sleepDeadline - Date.now()) / 1000));
      setSleepRemainingSec(rem);
      if (rem <= 0) {
        const el = getActiveMediaEl();
        if (el) el.pause();
        setIsPlaying(false);
        setSleepDeadline(null);
        setSleepMinutes(0);
        showToast('Sleep timer paused playback');
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepDeadline, getActiveMediaEl, showToast]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Revoke subtitle blob on change/unmount
  useEffect(() => {
    return () => {
      if (subtitle) URL.revokeObjectURL(subtitle.url);
    };
  }, [subtitle]);

  // Cleanup track URLs on unmount
  const tracksRef = useRef<Track[]>(tracks);
  tracksRef.current = tracks;
  useEffect(() => {
    return () => {
      tracksRef.current.forEach((t) => {
        URL.revokeObjectURL(t.url);
        if (t.coverUrl) URL.revokeObjectURL(t.coverUrl);
      });
    };
  }, []);

  const handleTogglePlay = useCallback(async () => {
    const el = getActiveMediaEl();
    if (!el || !currentTrack) return;
    if (el.paused) {
      try {
        audioEngine.connectMediaElement(el);
        audioEngine.resume();
        await el.play();
        setIsPlaying(true);
      } catch {
        setErrorMsg('Could not start playback for this file.');
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [getActiveMediaEl, currentTrack]);

  const handleSeek = useCallback(
    (time: number) => {
      const el = getActiveMediaEl();
      if (!el || !Number.isFinite(time)) return;
      const clamped = Math.max(0, Math.min(el.duration || duration || time, time));
      el.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [getActiveMediaEl, duration]
  );

  const handleSelectTrack = useCallback((id: string) => {
    setCurrentTrackId(id);
  }, []);

  const handleNext = useCallback(() => {
    if (tracks.length === 0) return;
    if (repeat === 'one' && currentTrack) {
      handleSeek(0);
      void getActiveMediaEl()?.play();
      return;
    }
    if (shuffle && tracks.length > 1) {
      const others = tracks.filter((t) => t.id !== currentTrackId);
      const pick = others[Math.floor(Math.random() * others.length)];
      setCurrentTrackId(pick.id);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const nextIdx = (idx + 1) % tracks.length;
    setCurrentTrackId(tracks[nextIdx].id);
  }, [tracks, currentTrackId, currentTrack, repeat, shuffle, handleSeek, getActiveMediaEl]);

  const handlePrev = useCallback(() => {
    if (tracks.length === 0) return;
    if (currentTime > 3) {
      handleSeek(0);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const prevIdx = (idx - 1 + tracks.length) % tracks.length;
    setCurrentTrackId(tracks[prevIdx].id);
  }, [tracks, currentTrackId, currentTime, handleSeek]);

  const handleEnded = useCallback(() => {
    if (repeat === 'one') {
      handleSeek(0);
      void getActiveMediaEl()?.play();
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const isLast = idx === tracks.length - 1;
    if (shuffle && tracks.length > 1) {
      handleNext();
    } else if (!isLast || repeat === 'all') {
      handleNext();
    } else {
      setIsPlaying(false);
    }
  }, [repeat, tracks, currentTrackId, shuffle, handleNext, handleSeek, getActiveMediaEl]);

  const handleTimeUpdate = useCallback(
    (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const el = e.currentTarget;
      const t = el.currentTime;
      setCurrentTime(t);
      if (loopA !== null && loopB !== null && loopB > loopA && t >= loopB) {
        el.currentTime = loopA;
        setCurrentTime(loopA);
      }
    },
    [loopA, loopB]
  );

  const handleLoadedMetadata = useCallback(
    (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const el = e.currentTarget;
      const d = Number.isFinite(el.duration) ? el.duration : 0;
      setDuration(d);
      const vidW = el instanceof HTMLVideoElement ? el.videoWidth : undefined;
      const vidH = el instanceof HTMLVideoElement ? el.videoHeight : undefined;
      setTracks((prev) =>
        prev.map((track) =>
          track.id === currentTrackId
            ? { ...track, duration: d || track.duration, width: vidW, height: vidH }
            : track
        )
      );
    },
    [currentTrackId]
  );

  // Add uploaded files
  const ingestFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      const accepted: Track[] = [];
      let rejected = 0;

      for (const file of files) {
        const kind = detectMediaKind(file);
        if (!kind) {
          rejected++;
          continue;
        }
        const url = URL.createObjectURL(file);
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const storageKey = `${file.name}::${file.size}`;
        const format = getFileExtension(file.name);
        const tags = kind === 'audio' ? await parseId3Tags(file) : {};

        accepted.push({
          id,
          storageKey,
          kind,
          name: file.name,
          title: tags.title || stripExtension(file.name),
          artist: tags.artist || (kind === 'video' ? 'Local Video' : 'Local Audio'),
          album: tags.album,
          coverUrl: tags.coverUrl,
          url,
          file,
          size: file.size,
          mimeType: file.type,
          format,
          duration: 0,
          addedAt: Date.now(),
        });
      }

      if (accepted.length > 0) {
        setTracks((prev) => [...prev, ...accepted]);
        if (!currentTrackId) {
          setCurrentTrackId(accepted[0].id);
        }
        setErrorMsg(null);
        showToast(
          `Added ${accepted.length} ${accepted.length === 1 ? 'file' : 'files'}${rejected > 0 ? ` (${rejected} skipped)` : ''}`
        );
      } else if (rejected > 0) {
        setErrorMsg('Unsupported file type. Upload MP3, WAV, OGG, FLAC, M4A, MP4, WebM, or MOV.');
      }
    },
    [currentTrackId, showToast]
  );

  const handleLoadDemoTrack = useCallback(async () => {
    if (isGeneratingDemo) return;
    setIsGeneratingDemo(true);
    setErrorMsg(null);
    try {
      const demo = await generateDemoAudioTrack();
      const track: Track = {
        id: `demo-${Date.now()}`,
        storageKey: 'gracefulplayer-demo-synth-01',
        kind: 'synth',
        name: 'Midnight Arpeggio (Demo).wav',
        title: 'Midnight Arpeggio',
        artist: 'gracefulplayer Built-in Synth',
        album: 'Test Signal Sessions',
        url: demo.url,
        size: demo.size,
        mimeType: 'audio/wav',
        format: 'WAV',
        duration: demo.duration,
        addedAt: Date.now(),
      };
      setTracks((prev) => [...prev, track]);
      setCurrentTrackId(track.id);
      setRackTab('eq');
      showToast('Demo audio track loaded');
    } catch {
      setErrorMsg('Could not generate the demo track in this browser.');
    } finally {
      setIsGeneratingDemo(false);
    }
  }, [isGeneratingDemo, showToast]);

  const handleRemoveTrack = useCallback(
    (trackId: string) => {
      setTracks((prev) => {
        const target = prev.find((t) => t.id === trackId);
        if (target) {
          URL.revokeObjectURL(target.url);
          if (target.coverUrl) URL.revokeObjectURL(target.coverUrl);
        }
        const remaining = prev.filter((t) => t.id !== trackId);
        if (currentTrackId === trackId) {
          setCurrentTrackId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    },
    [currentTrackId]
  );

  const handleMoveTrack = useCallback((fromIndex: number, toIndex: number) => {
    setTracks((prev) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return prev;
      const copy = [...prev];
      const [item] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, item);
      return copy;
    });
  }, []);

  const handleClearPlaylist = useCallback(() => {
    tracks.forEach((t) => {
      URL.revokeObjectURL(t.url);
      if (t.coverUrl) URL.revokeObjectURL(t.coverUrl);
    });
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.removeAttribute('src');
    }
    setTracks([]);
    setCurrentTrackId(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [tracks]);

  const handleCycleVisualizer = useCallback(() => {
    setVisSettings((prev) => {
      const idx = VISUALIZER_MODES.findIndex((m) => m.id === prev.mode);
      const next = VISUALIZER_MODES[(idx + 1) % VISUALIZER_MODES.length];
      showToast(`Visualizer: ${next.name}`);
      return { ...prev, mode: next.id };
    });
  }, [showToast]);

  const handleToggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      showToast('Fullscreen unavailable in this frame');
    }
  }, [showToast]);

  const handleStepFrame = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v || !isVideo) return;
      v.pause();
      setIsPlaying(false);
      const next = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta / 30));
      v.currentTime = next;
      setCurrentTime(next);
    },
    [isVideo]
  );

  const handleCaptureSnapshot = useCallback(() => {
    const v = videoRef.current;
    if (!v || !isVideo || v.videoWidth === 0) {
      showToast('Video frame not ready');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.filter = `brightness(${videoAdj.brightness}%) contrast(${videoAdj.contrast}%) saturate(${videoAdj.saturation}%) hue-rotate(${videoAdj.hue}deg)`;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const link = document.createElement('a');
    link.download = `${currentTrack?.title || 'snapshot'}-${Math.floor(v.currentTime)}s.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Snapshot saved as PNG');
  }, [isVideo, videoAdj, currentTrack, showToast]);

  const handleTogglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !isVideo) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await v.requestPictureInPicture();
      }
    } catch {
      showToast('Picture-in-Picture unavailable');
    }
  }, [isVideo, showToast]);

  const handleLoadSubtitleFile = useCallback(
    async (file: File) => {
      try {
        const raw = await file.text();
        const isSrt = file.name.toLowerCase().endsWith('.srt');
        const vtt = isSrt ? convertSrtToVtt(raw) : raw;
        const blob = new Blob([vtt], { type: 'text/vtt' });
        const url = URL.createObjectURL(blob);
        setSubtitle((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return { name: file.name, url };
        });
        showToast(`Loaded subtitles: ${file.name}`);
      } catch {
        setErrorMsg('Failed to read subtitle file.');
      }
    },
    [showToast]
  );

  const handleSetLoopA = useCallback(() => {
    if (!currentTrack) return;
    setLoopA(currentTime);
    if (loopB !== null && currentTime >= loopB) setLoopB(null);
    showToast(`Loop A set at ${formatTime(currentTime)}`);
  }, [currentTrack, currentTime, loopB, showToast]);

  const handleSetLoopB = useCallback(() => {
    if (!currentTrack) return;
    const start = loopA ?? 0;
    if (currentTime <= start) {
      showToast('Loop B must be after Loop A');
      return;
    }
    setLoopA(start);
    setLoopB(currentTime);
    showToast(`Loop B set at ${formatTime(currentTime)}`);
  }, [currentTrack, currentTime, loopA, showToast]);

  const handleAddBookmark = useCallback(
    (label: string) => {
      if (!currentTrack) return;
      const bm: Bookmark = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        time: currentTime,
        label,
      };
      setBookmarksByTrack((prev) => ({
        ...prev,
        [currentTrack.storageKey]: [...(prev[currentTrack.storageKey] ?? []), bm],
      }));
      showToast(`Marker added at ${formatTime(currentTime)}`);
    },
    [currentTrack, currentTime, showToast]
  );

  const handleRemoveBookmark = useCallback(
    (id: string) => {
      if (!currentTrack) return;
      setBookmarksByTrack((prev) => ({
        ...prev,
        [currentTrack.storageKey]: (prev[currentTrack.storageKey] ?? []).filter((b) => b.id !== id),
      }));
    },
    [currentTrack]
  );

  const handleSelectEqPreset = useCallback((preset: EqPreset) => {
    setEqGains(preset.gains);
    setEqPreamp(preset.preamp ?? 0);
    setActivePresetId(preset.id);
    setEqBypass(false);
  }, []);

  const handleSaveCustomPreset = useCallback(() => {
    const preset: EqPreset = {
      id: 'custom',
      name: 'My Custom',
      gains: [...eqGains],
      preamp: eqPreamp,
    };
    setCustomPreset(preset);
    setActivePresetId('custom');
    showToast('Saved custom EQ preset');
  }, [eqGains, eqPreamp, showToast]);

  const handleResetEq = useCallback(() => {
    setEqGains(EQ_BANDS.map(() => 0));
    setEqPreamp(0);
    setBalance(0);
    setCompressor(false);
    setEqBypass(false);
    setActivePresetId('flat');
  }, []);

  const handleCycleRepeat = useCallback(() => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const handleSleepChange = useCallback(
    (minutes: number) => {
      setSleepMinutes(minutes);
      if (minutes <= 0) {
        setSleepDeadline(null);
      } else {
        setSleepDeadline(Date.now() + minutes * 60 * 1000);
        showToast(`Sleep timer set for ${minutes} min`);
      }
    },
    [showToast]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape' && shortcutsOpen) {
        setShortcutsOpen(false);
        return;
      }

      if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const modeDef = VISUALIZER_MODES[Number(e.key) - 1];
        if (modeDef) {
          setVisSettings((prev) => ({ ...prev, mode: modeDef.id }));
          showToast(`Visualizer: ${modeDef.name}`);
        }
        return;
      }

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault();
          void handleTogglePlay();
          break;
        case 'arrowleft':
          e.preventDefault();
          handleSeek(currentTime - (e.shiftKey ? 15 : 5));
          break;
        case 'arrowright':
          e.preventDefault();
          handleSeek(currentTime + (e.shiftKey ? 15 : 5));
          break;
        case 'arrowup':
          e.preventDefault();
          setMuted(false);
          setVolume((v) => Math.min(1, Number((v + 0.05).toFixed(2))));
          break;
        case 'arrowdown':
          e.preventDefault();
          setVolume((v) => Math.max(0, Number((v - 0.05).toFixed(2))));
          break;
        case 'm':
          setMuted((m) => !m);
          break;
        case 'v':
          handleCycleVisualizer();
          break;
        case 'f':
          void handleToggleFullscreen();
          break;
        case 's':
          setShuffle((s) => !s);
          break;
        case 'l':
          handleCycleRepeat();
          break;
        case 'a':
          handleSetLoopA();
          break;
        case 'b':
          handleSetLoopB();
          break;
        case 'c':
          if (isVideo) handleCaptureSnapshot();
          break;
        case '[':
          setPlaybackRate((r) => {
            const idx = PLAYBACK_RATES.indexOf(r);
            return PLAYBACK_RATES[Math.max(0, (idx === -1 ? 3 : idx) - 1)];
          });
          break;
        case ']':
          setPlaybackRate((r) => {
            const idx = PLAYBACK_RATES.indexOf(r);
            return PLAYBACK_RATES[Math.min(PLAYBACK_RATES.length - 1, (idx === -1 ? 3 : idx) + 1)];
          });
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    shortcutsOpen,
    handleTogglePlay,
    handleSeek,
    currentTime,
    handleCycleVisualizer,
    handleToggleFullscreen,
    handleCycleRepeat,
    handleSetLoopA,
    handleSetLoopB,
    handleCaptureSnapshot,
    isVideo,
    showToast,
  ]);

  // Global drag-and-drop handlers
  const dragDepthRef = useRef(0);
  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current++;
    setIsDragOver(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragOver(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      void ingestFiles(e.dataTransfer.files);
    }
  };

  const scrollToRack = (tab: RackTab) => {
    setRackTab(tab);
    rackSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const pipSupported = typeof document !== 'undefined' && 'pictureInPictureEnabled' in document && document.pictureInPictureEnabled;
  const activeSkin = VISUALIZER_SKINS.find((s) => s.id === visSettings.skin) ?? VISUALIZER_SKINS[0];
  const activeModeLabel = VISUALIZER_MODES.find((m) => m.id === visSettings.mode)?.name ?? 'Spectrum';

  const videoFilterStyle: React.CSSProperties = {
    filter: `brightness(${videoAdj.brightness}%) contrast(${videoAdj.contrast}%) saturate(${videoAdj.saturation}%) hue-rotate(${videoAdj.hue}deg)`,
    objectFit: videoAdj.fit,
  };

  return (
    <div
      className="min-h-screen bg-[#0B0D10] text-[#E6E9EE] flex flex-col"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden shared file uploader */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,video/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.mp4,.webm,.mov,.mkv"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void ingestFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Hidden audio element always mounted for clean Web Audio graph */}
      <audio
        ref={audioRef}
        className="hidden"
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={handleEnded}
        onError={() => setErrorMsg('Browser could not decode this audio file.')}
      />

      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#0B0D10]/95 backdrop-blur border-b border-white/[0.08]">
        <div className="max-w-[1440px] mx-auto px-5 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
          >
            gracefulplayer
          </a>

          {/* Zone 2: Clean single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
            >
              Player
            </button>
            <button
              type="button"
              onClick={() => scrollToRack('eq')}
              className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
            >
              Equalizer
            </button>
            <button
              type="button"
              onClick={() => scrollToRack('video')}
              className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
            >
              Video Tools
            </button>
            <button
              type="button"
              onClick={() => scrollToRack('markers')}
              className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
            >
              Markers
            </button>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
            >
              Shortcuts
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Media
            </button>
          </div>
        </div>
      </header>

      {/* Main studio workspace */}
      <main id="top" className="flex-1 w-full max-w-[1440px] mx-auto px-5 py-6">
        {errorMsg && (
          <div className="mb-4 px-4 py-2.5 bg-rose-500/10 border border-rose-500/30 rounded-md flex items-center justify-between gap-4 text-xs text-rose-200">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-300 hover:text-white font-medium whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
          {/* Left Primary Deck */}
          <div className="flex flex-col gap-5 min-w-0">
            {/* Stage Viewport (Winamp Visualizer OR MP4 Video Player) */}
            <section
              ref={stageRef}
              className="relative bg-[#13161B] border border-white/[0.08] rounded-lg overflow-hidden"
            >
              <div
                className={`relative w-full lcd-bezel ${
                  isFullscreen ? 'h-screen' : 'aspect-[16/9] min-h-[280px] max-h-[540px]'
                }`}
              >
                {/* Video Element (hidden unless active track is video) */}
                <video
                  ref={videoRef}
                  className={`w-full h-full bg-black ${isVideo ? 'block' : 'hidden'}`}
                  style={videoFilterStyle}
                  playsInline
                  onClick={() => void handleTogglePlay()}
                  onDoubleClick={() => void handleToggleFullscreen()}
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={handleEnded}
                  onError={() => setErrorMsg('Browser could not decode this video file.')}
                >
                  {subtitle && (
                    <track kind="subtitles" src={subtitle.url} label={subtitle.name} default />
                  )}
                </video>

                {/* Video optional live spectrum overlay */}
                {isVideo && videoAdj.showSpectrumOverlay && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-black/65 to-transparent">
                    <WinampVisualizer
                      settings={{ ...visSettings, mode: 'spectrum', scanlines: false }}
                      isPlaying={isPlaying}
                      onCycleMode={handleCycleVisualizer}
                      transparentOverlay
                    />
                  </div>
                )}

                {/* Audio / Synth Winamp Visualizer */}
                {currentTrack && !isVideo && (
                  <>
                    <WinampVisualizer
                      settings={visSettings}
                      isPlaying={isPlaying}
                      onCycleMode={handleCycleVisualizer}
                      title={currentTrack.title}
                      artist={currentTrack.artist}
                      coverUrl={currentTrack.coverUrl}
                    />

                    {/* Subtle LCD corner overlay */}
                    <div className="pointer-events-none absolute top-0 inset-x-0 px-4 py-3 flex items-start justify-between gap-4 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
                      <div className="flex items-center gap-3 min-w-0">
                        {currentTrack.coverUrl && (
                          <img
                            src={currentTrack.coverUrl}
                            alt={`${currentTrack.title} cover art`}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded object-cover border border-white/15 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-zinc-100 truncate">
                            {currentTrack.title}
                          </div>
                          <div className="text-xs text-zinc-400 truncate mt-0.5">
                            {currentTrack.artist}
                            {currentTrack.album ? ` · ${currentTrack.album}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end shrink-0 font-mono tabular-nums">
                        <span
                          className="text-base font-semibold tracking-wider"
                          style={{ color: activeSkin.accent }}
                        >
                          {formatTime(currentTime)}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {activeModeLabel} · {activeSkin.name}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                {/* Empty state before upload */}
                {!currentTrack && (
                  <div className="relative w-full h-full flex flex-col items-center justify-center px-6 text-center">
                    <WinampVisualizer
                      settings={{ ...visSettings, mode: 'oscilloscope' }}
                      isPlaying={false}
                      onCycleMode={handleCycleVisualizer}
                      className="opacity-35"
                    />
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 bg-gradient-to-t from-[#060809]/90 via-[#060809]/70 to-[#060809]/60">
                      <Disc3 className="w-9 h-9 text-amber-400 mb-3" strokeWidth={1.5} />
                      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-100 text-balance max-w-md">
                        Drop an MP3 or MP4 to start playing
                      </h1>
                      <p className="text-sm text-zinc-400 mt-2 max-w-md leading-relaxed">
                        Everything stays inside your browser. Audio files launch the 6-mode Winamp visualizer with a 10-band equalizer; videos unlock frame stepping, filters, snapshots, and subtitles.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors whitespace-nowrap"
                        >
                          <Upload className="w-4 h-4" />
                          Choose Files
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLoadDemoTrack()}
                          disabled={isGeneratingDemo}
                          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          <Music className="w-4 h-4" />
                          {isGeneratingDemo ? 'Generating Demo...' : 'Load Demo Track'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Fullscreen exit hint button */}
                {isFullscreen && (
                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    className="absolute bottom-4 right-4 p-2 rounded-md bg-black/70 border border-white/15 text-zinc-100 hover:bg-black/90"
                    aria-label="Exit fullscreen"
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Visualizer control strip (shown for audio or empty state) */}
              {!isVideo && (
                <div className="px-4 py-3 border-t border-white/[0.08] bg-[#101318] flex flex-wrap items-center justify-between gap-3">
                  {/* Visualizer Mode segmented buttons */}
                  <div className="flex items-center gap-1 p-1 bg-[#0A0C0F] rounded-md border border-white/[0.06] overflow-x-auto max-w-full">
                    {VISUALIZER_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setVisSettings((prev) => ({ ...prev, mode: m.id }))}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                          visSettings.mode === m.id
                            ? 'bg-white/[0.12] text-zinc-100'
                            : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>

                  {/* Skin & visual knobs */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      aria-label="Visualizer skin"
                      value={visSettings.skin}
                      onChange={(e) =>
                        setVisSettings((prev) => ({
                          ...prev,
                          skin: e.target.value as VisualizerSkinId,
                        }))
                      }
                      className="bg-[#0A0C0F] border border-white/[0.1] rounded-md px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-amber-500"
                    >
                      {VISUALIZER_SKINS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        setVisSettings((prev) => ({ ...prev, peakHold: !prev.peakHold }))
                      }
                      className={`px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                        visSettings.peakHold
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'border-white/[0.08] text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      Peaks
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setVisSettings((prev) => ({ ...prev, mirror: !prev.mirror }))
                      }
                      className={`px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                        visSettings.mirror
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'border-white/[0.08] text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      Mirror
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setVisSettings((prev) => ({ ...prev, autoCycle: !prev.autoCycle }))
                      }
                      className={`px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                        visSettings.autoCycle
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'border-white/[0.08] text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      Auto
                    </button>

                    <label className="hidden xl:flex items-center gap-1.5 text-xs text-zinc-500">
                      <span>Gain</span>
                      <input
                        type="range"
                        min={0.5}
                        max={2}
                        step={0.05}
                        value={visSettings.sensitivity}
                        onChange={(e) =>
                          setVisSettings((prev) => ({
                            ...prev,
                            sensitivity: parseFloat(e.target.value),
                          }))
                        }
                        className="studio-slider w-16"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* Transport & Playback Control Deck */}
            <section className="bg-[#13161B] border border-white/[0.08] rounded-lg p-5 flex flex-col gap-4">
              {/* Track meta + stereo VU meter */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    {isVideo ? (
                      <Film className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <Music className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <h2 className="text-base font-semibold text-zinc-100 truncate">
                      {currentTrack ? currentTrack.title : 'Ready to play'}
                    </h2>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 truncate tabular-nums">
                    {currentTrack ? (
                      <>
                        {currentTrack.artist}
                        <span aria-hidden="true"> · </span>
                        {currentTrack.format}
                        <span aria-hidden="true"> · </span>
                        {formatFileSize(currentTrack.size)}
                        {currentTrack.width && currentTrack.height
                          ? ` · ${currentTrack.width}×${currentTrack.height}`
                          : ''}
                      </>
                    ) : (
                      'Supports MP3, WAV, OGG, FLAC, M4A, MP4, WebM, and MOV'
                    )}
                  </p>
                </div>

                <StereoVuMeter isPlaying={isPlaying} />
              </div>

              {/* Timeline scrubber */}
              <ScrubBar
                currentTime={currentTime}
                duration={duration}
                loopA={loopA}
                loopB={loopB}
                bookmarks={currentBookmarks}
                onSeek={handleSeek}
                disabled={!currentTrack}
              />

              {/* Controls row */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                {/* Transport buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShuffle((s) => !s)}
                    className={`p-2 rounded-md transition-colors ${
                      shuffle
                        ? 'text-amber-400 bg-amber-500/10'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                    }`}
                    aria-label="Toggle shuffle"
                    title="Shuffle (S)"
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={!currentTrack}
                    className="p-2 rounded-md text-zinc-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-35 transition-colors"
                    aria-label="Previous track"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSeek(currentTime - 10)}
                    disabled={!currentTrack}
                    className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-35 transition-colors"
                    aria-label="Skip backward 10 seconds"
                    title="-10s"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePlay()}
                    disabled={!currentTrack}
                    className="w-11 h-11 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-white/[0.08] disabled:text-zinc-500 text-zinc-950 flex items-center justify-center transition-colors mx-1"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    title="Play / Pause (Space)"
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSeek(currentTime + 10)}
                    disabled={!currentTrack}
                    className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-35 transition-colors"
                    aria-label="Skip forward 10 seconds"
                    title="+10s"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={!currentTrack}
                    className="p-2 rounded-md text-zinc-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-35 transition-colors"
                    aria-label="Next track"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCycleRepeat}
                    className={`p-2 rounded-md transition-colors ${
                      repeat !== 'off'
                        ? 'text-amber-400 bg-amber-500/10'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                    }`}
                    aria-label={`Repeat mode: ${repeat}`}
                    title={`Repeat: ${repeat} (L)`}
                  >
                    {repeat === 'one' ? (
                      <Repeat1 className="w-4 h-4" />
                    ) : (
                      <Repeat className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Right utility cluster: A-B Loop, Speed, Sleep, Volume, Fullscreen */}
                <div className="flex flex-wrap items-center gap-3">
                  {/* A-B Loop */}
                  <div className="flex items-center gap-1 border border-white/[0.08] rounded-md p-0.5 bg-[#0C0F13]">
                    <button
                      type="button"
                      onClick={handleSetLoopA}
                      disabled={!currentTrack}
                      className={`px-2 py-1 text-[11px] font-mono rounded transition-colors disabled:opacity-35 ${
                        loopA !== null
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="Set Loop A (A)"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={handleSetLoopB}
                      disabled={!currentTrack}
                      className={`px-2 py-1 text-[11px] font-mono rounded transition-colors disabled:opacity-35 ${
                        loopB !== null
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="Set Loop B (B)"
                    >
                      B
                    </button>
                    {(loopA !== null || loopB !== null) && (
                      <button
                        type="button"
                        onClick={() => {
                          setLoopA(null);
                          setLoopB(null);
                        }}
                        className="px-1.5 py-1 text-[11px] text-zinc-400 hover:text-white"
                        title="Clear A-B loop"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Playback Speed */}
                  <select
                    aria-label="Playback speed"
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(parseFloat(e.target.value))}
                    className="bg-[#0C0F13] border border-white/[0.1] rounded-md px-2 py-1.5 text-xs font-mono tabular-nums text-zinc-200 focus:outline-none focus:border-amber-500"
                  >
                    {PLAYBACK_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r}×
                      </option>
                    ))}
                  </select>

                  {/* Sleep timer */}
                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                    <Moon className="w-3.5 h-3.5" />
                    <select
                      aria-label="Sleep timer"
                      value={sleepMinutes}
                      onChange={(e) => handleSleepChange(Number(e.target.value))}
                      className="bg-[#0C0F13] border border-white/[0.1] rounded-md px-2 py-1.5 text-xs font-mono tabular-nums text-zinc-200 focus:outline-none focus:border-amber-500"
                    >
                      <option value={0}>Off</option>
                      <option value={5}>5m</option>
                      <option value={15}>15m</option>
                      <option value={30}>30m</option>
                      <option value={60}>60m</option>
                    </select>
                    {sleepRemainingSec > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-amber-400">
                        {formatTime(sleepRemainingSec)}
                      </span>
                    )}
                  </label>

                  {/* Volume */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="p-1.5 text-zinc-400 hover:text-zinc-100"
                      aria-label={muted ? 'Unmute' : 'Mute'}
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={muted ? 0 : volume}
                      onChange={(e) => {
                        setMuted(false);
                        setVolume(parseFloat(e.target.value));
                      }}
                      className="studio-slider w-20"
                      aria-label="Master volume"
                    />
                  </div>

                  {/* Fullscreen */}
                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                    aria-label="Toggle fullscreen"
                    title="Fullscreen (F)"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* Feature Rack (Equalizer / Video Tools / Markers) */}
            <section
              ref={rackSectionRef}
              className="bg-[#13161B] border border-white/[0.08] rounded-lg overflow-hidden"
            >
              <div className="flex items-center gap-1 px-4 pt-3 border-b border-white/[0.08]">
                {(
                  [
                    { id: 'eq', label: 'Equalizer' },
                    { id: 'video', label: 'Video Tools' },
                    { id: 'markers', label: `Markers (${currentBookmarks.length})` },
                  ] as { id: RackTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRackTab(tab.id)}
                    className={`px-3.5 pb-3 pt-1 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      rackTab === tab.id
                        ? 'border-amber-500 text-zinc-100'
                        : 'border-transparent text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-5">
                {rackTab === 'eq' && (
                  <EqualizerPanel
                    gains={eqGains}
                    preamp={eqPreamp}
                    bypass={eqBypass}
                    compressor={compressor}
                    balance={balance}
                    activePresetId={activePresetId}
                    customPreset={customPreset}
                    onChangeBand={(idx, val) => {
                      setEqGains((prev) => prev.map((g, i) => (i === idx ? val : g)));
                      setActivePresetId('manual');
                    }}
                    onChangePreamp={setEqPreamp}
                    onSelectPreset={handleSelectEqPreset}
                    onSaveCustomPreset={handleSaveCustomPreset}
                    onToggleBypass={() => setEqBypass((b) => !b)}
                    onToggleCompressor={() => setCompressor((c) => !c)}
                    onChangeBalance={setBalance}
                    onReset={handleResetEq}
                  />
                )}

                {rackTab === 'video' && (
                  <VideoToolsPanel
                    adjustments={videoAdj}
                    subtitle={subtitle}
                    pipSupported={pipSupported}
                    onChange={setVideoAdj}
                    onReset={() => setVideoAdj(DEFAULT_VIDEO_ADJUSTMENTS)}
                    onStepFrame={handleStepFrame}
                    onCaptureSnapshot={handleCaptureSnapshot}
                    onTogglePip={() => void handleTogglePip()}
                    onLoadSubtitleFile={(f) => void handleLoadSubtitleFile(f)}
                    onClearSubtitle={() => setSubtitle(null)}
                  />
                )}

                {rackTab === 'markers' && (
                  <BookmarksPanel
                    bookmarks={currentBookmarks}
                    currentTime={currentTime}
                    disabled={!currentTrack}
                    onAdd={handleAddBookmark}
                    onJump={handleSeek}
                    onRemove={handleRemoveBookmark}
                  />
                )}
              </div>
            </section>
          </div>

          {/* Right Sidebar: Playlist Queue */}
          <aside className="bg-[#13161B] border border-white/[0.08] rounded-lg p-5 lg:sticky lg:top-[76px]">
            <PlaylistPanel
              tracks={tracks}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              onSelectTrack={handleSelectTrack}
              onRemoveTrack={handleRemoveTrack}
              onMoveTrack={handleMoveTrack}
              onClearAll={handleClearPlaylist}
              onTriggerUpload={() => fileInputRef.current?.click()}
            />
          </aside>
        </div>
      </main>

      {/* Quiet minimal footer */}
      <footer className="border-t border-white/[0.06] mt-8">
        <div className="max-w-[1440px] mx-auto px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
          <span>gracefulplayer — Local browser playback. Files never leave your device.</span>
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="hover:text-zinc-300 transition-colors"
          >
            Keyboard shortcuts (?)
          </button>
        </div>
      </footer>

      {/* Drag-and-drop overlay */}
      {isDragOver && (
        <div className="fixed inset-0 z-50 bg-[#0B0D10]/85 flex items-center justify-center p-6 pointer-events-none">
          <div className="border-2 border-dashed border-amber-500 rounded-xl px-12 py-14 text-center bg-[#13161B]">
            <Upload className="w-9 h-9 text-amber-400 mx-auto mb-3" />
            <p className="text-lg font-semibold text-zinc-100">Drop audio or video files to add</p>
            <p className="text-xs text-zinc-400 mt-1">
              MP3 · WAV · OGG · FLAC · M4A · MP4 · WebM · MOV
            </p>
          </div>
        </div>
      )}

      {/* Brief toast feedback */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-md bg-[#1D222B] border border-white/[0.14] text-xs font-medium text-zinc-100 shadow-xl"
        >
          {toastMsg}
        </div>
      )}

      {/* Keyboard shortcuts modal */}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
