import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen, Layers, Zap, Brush, Play, Pause, Server, Cloud,
  ExternalLink, Copy, Check, Terminal, AlertTriangle, Clock,
  Volume2, VolumeX, Subtitles, Maximize, Globe, Key, Loader2,
  ScanSearch, SlidersHorizontal
} from 'lucide-react';
import { TracingBeam } from '../../components/marketing/TracingBeam';
import { trackEvent, trackOutboundLink } from '../../utils/analytics';

const VIDEO_LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'ja', label: '日本語', short: 'JA' },
  { code: 'ko', label: '한국어', short: 'KO' },
  { code: 'zh', label: '中文', short: 'ZH' },
];

const TUTORIAL_VIDEOS = {
  colab: {
    id: 'colab',
    badge: 'Step-by-Step Cloud GPU Linking',
    tabLabel: 'Connect Google Colab GPU',
    title: 'How to Connect Google Colab Cloud GPU',
    description:
      'Boot the pre-built Google Colab server (free T4 GPU — or faster GPUs on Google AI Plus, Pro & Ultra; skip TPU), copy the Cloudflare tunnel link, and connect HappyGen Studio in under a minute.',
    duration: '1:05',
    videoPrefix: '/videos/colab',
    posterSrc: '/videos/posters/colab.jpg',
    subPrefix: '/videos/subtitles/colab',
    chapters: [
      { time: '0:00', seconds: 0, label: 'Open Backend Server Settings' },
      { time: '0:07', seconds: 6.8, label: 'Launch Google Colab Notebook' },
      { time: '0:15', seconds: 14.5, label: 'Change Runtime Type' },
      { time: '0:21', seconds: 21, label: 'Select T4 / Plus-Pro-Ultra GPU (No TPU)' },
      { time: '0:31', seconds: 31, label: 'Run All Cells & Start Server' },
      { time: '0:46', seconds: 46.2, label: 'Copy Cloudflare Tunnel URL' },
      { time: '0:53', seconds: 53.4, label: 'Paste & Test Connection in Studio' },
    ],
  },
  civitai: {
    id: 'civitai',
    badge: 'Model Explorer & Restricted Downloads',
    tabLabel: 'Get CivitAI API Key',
    title: 'How to Get & Add Your CivitAI API Key',
    description:
      'Create a safe Read-Only CivitAI API key from your account security settings and paste it into HappyGen Studio so you can download restricted and member-only checkpoints & LoRAs.',
    duration: '0:43',
    videoPrefix: '/videos/civitai',
    posterSrc: '/videos/posters/civitai.jpg',
    subPrefix: '/videos/subtitles/civitai',
    chapters: [
      { time: '0:00', seconds: 0, label: 'Open Backend Server Modal' },
      { time: '0:07', seconds: 7, label: 'Open CivitAI Security Settings' },
      { time: '0:13', seconds: 13, label: 'Add API Key & Set Read Only' },
      { time: '0:19', seconds: 19.4, label: 'Name Key & Save' },
      { time: '0:25', seconds: 25.3, label: 'Copy Generated API Key' },
      { time: '0:33', seconds: 33.2, label: 'Paste into HappyGen Studio' },
    ],
  },
};

function detectInitialLang() {
  if (typeof window === 'undefined') return 'en';
  const supported = VIDEO_LANGUAGES.map((l) => l.code);
  const urlLang = (new URLSearchParams(window.location.search).get('lang') || '').slice(0, 2).toLowerCase();
  if (supported.includes(urlLang)) return urlLang;
  const navLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return supported.includes(navLang) ? navLang : 'en';
}

function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function WalkthroughPage() {
  const [activeTab, setActiveTab] = useState('colab'); // 'colab' | 'kaggle'
  const [selectedVideoId, setSelectedVideoId] = useState('colab'); // 'colab' | 'civitai'
  const [selectedLang, setSelectedLang] = useState(detectInitialLang);
  const [copiedTunnel, setCopiedTunnel] = useState(false);

  // Lazy-activate the <video> stream ONLY when the user clicks Play or a Chapter.
  // Switching videos or languages before playing downloads ZERO video bytes.
  const [hasActivatedPlayer, setHasActivatedPlayer] = useState(false);

  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const pendingActionRef = useRef(null); // { seekTo?: number, autoPlay?: boolean }

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [showCaptions, setShowCaptions] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const currentVideo = TUTORIAL_VIDEOS[selectedVideoId];
  const videoSrc = `${currentVideo.videoPrefix}_${selectedLang}.mp4`;
  const subSrc = `${currentVideo.subPrefix}_${selectedLang}.vtt`;

  // Support deep links like /walkthrough#image-to-prompt or /walkthrough#prompt-weights
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    const id = window.location.hash.replace('#', '');
    const timer = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
    return () => clearTimeout(timer);
  }, []);

  // Sync volume & mute directly on the single unified <video> element
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = isMuted ? 0 : volume;
    v.muted = isMuted;
  }, [volume, isMuted, hasActivatedPlayer, videoSrc]);

  // Sync subtitle track visibility
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const applyTrackMode = () => {
      for (let i = 0; i < v.textTracks.length; i++) {
        v.textTracks[i].mode = showCaptions ? 'showing' : 'hidden';
      }
    };
    applyTrackMode();
    v.textTracks.addEventListener?.('addtrack', applyTrackMode);
    return () => v.textTracks.removeEventListener?.('addtrack', applyTrackMode);
  }, [showCaptions, selectedLang, selectedVideoId, hasActivatedPlayer]);

  // Execute any queued seek/autoplay once the newly selected video loads metadata
  const handleLoadedMetadata = (e) => {
    const v = e.currentTarget;
    setDuration(v.duration || 0);
    v.volume = isMuted ? 0 : volume;
    v.muted = isMuted;

    const pending = pendingActionRef.current;
    if (pending) {
      pendingActionRef.current = null;
      if (typeof pending.seekTo === 'number' && pending.seekTo > 0) {
        try {
          v.currentTime = Math.min(pending.seekTo, v.duration || pending.seekTo);
          setCurrentTime(v.currentTime);
        } catch {}
      }
      if (pending.autoPlay) {
        v.play().catch(() => setIsBuffering(false));
      }
    }
  };

  // Switch language cleanly:
  // - If user hasn't started playing yet, just update the state (ZERO network request!)
  // - If already watching, swap to the single muxed MP4 for that language and resume at the same timestamp
  const handleSelectLang = (langCode) => {
    if (langCode === selectedLang) return;
    const v = videoRef.current;
    const wasPlaying = hasActivatedPlayer && v && !v.paused;
    const resumeTime = hasActivatedPlayer && v ? v.currentTime : 0;

    if (wasPlaying) {
      pendingActionRef.current = { seekTo: resumeTime, autoPlay: true };
      setIsBuffering(true);
    } else {
      // Return to lightweight poster until user clicks Play again so we don't download unused languages
      setHasActivatedPlayer(false);
      setIsPlaying(false);
      setIsBuffering(false);
      setCurrentTime(0);
      setDuration(0);
    }

    setSelectedLang(langCode);
    trackEvent('walkthrough_language_change', { video: selectedVideoId, lang: langCode });
  };

  // Switch between Colab and CivitAI guides (stays on poster until Play is clicked — zero unwanted download!)
  const handleSelectVideo = (vidId) => {
    if (vidId === selectedVideoId) return;
    if (videoRef.current) videoRef.current.pause();
    pendingActionRef.current = null;
    setHasActivatedPlayer(false);
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setSelectedVideoId(vidId);
    trackEvent('walkthrough_video_switch', { video: vidId });
  };

  const togglePlay = () => {
    if (!hasActivatedPlayer) {
      pendingActionRef.current = { seekTo: 0, autoPlay: true };
      setHasActivatedPlayer(true);
      setIsBuffering(true);
      trackEvent('walkthrough_video_play', { video: selectedVideoId, lang: selectedLang });
      return;
    }

    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      trackEvent('walkthrough_video_play', { video: selectedVideoId, lang: selectedLang });
    } else {
      v.pause();
    }
  };

  const seekTo = (sec, autoPlay = false) => {
    if (!hasActivatedPlayer) {
      pendingActionRef.current = { seekTo: sec, autoPlay: true };
      setHasActivatedPlayer(true);
      setIsBuffering(true);
      return;
    }
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(sec, v.duration || sec));
    v.currentTime = clamped;
    setCurrentTime(clamped);
    if (autoPlay && v.paused) {
      v.play().catch(() => {});
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      el.requestFullscreen?.();
    }
  };

  const handleCopyTunnelExample = () => {
    navigator.clipboard.writeText('https://happygen-tunnel-xyz.trycloudflare.com');
    setCopiedTunnel(true);
    setTimeout(() => setCopiedTunnel(false), 2000);
  };

  return (
    <div className="relative w-full pt-24 sm:pt-32 pb-16 sm:pb-24 overflow-hidden">
      <div className="w-full px-3.5 sm:px-8 lg:px-12 xl:px-24 mx-auto max-w-[1400px]">

        {/* Page Header */}
        <div className="text-center mb-10 sm:mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold uppercase tracking-wider text-purple-400 bg-purple-500/10 border border-purple-500/20 mb-4">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Official Multilingual Video & Setup Guides</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black mb-3 sm:mb-4 text-white tracking-tight">
            Studio Walkthrough & Video Guides
          </h1>
          <p className="text-sm sm:text-lg text-slate-400 max-w-2xl mx-auto">
            Connect free 16GB–30GB cloud GPUs, add your CivitAI API key, and watch voice-dubbed guides in 6 languages.
          </p>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            SECTION 1: INTERACTIVE MULTI-LANGUAGE VIDEO WALKTHROUGH HUB
        ══════════════════════════════════════════════════════════════ */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-14 sm:mb-20 rounded-2xl sm:rounded-3xl border border-purple-500/30 bg-gradient-to-b from-[#11122b]/90 to-[#070817]/95 p-4 sm:p-8 lg:p-10 shadow-2xl relative overflow-hidden"
        >
          {/* Ambient Glow */}
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-purple-600/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

          {/* Top Controls Bar: Video Selector + 6-Language Dubbed Audio Selector */}
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-5 border-b border-white/10">
            {/* Guide Switcher */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleSelectVideo('colab')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedVideoId === 'colab'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/25'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
              >
                <Cloud className="w-4 h-4" />
                <span>1. Connect Colab GPU</span>
                <span className="text-[10px] opacity-75 font-mono">1:05</span>
              </button>

              <button
                onClick={() => handleSelectVideo('civitai')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedVideoId === 'civitai'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/25'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/10'
                }`}
              >
                <Key className="w-4 h-4" />
                <span>2. Get CivitAI API Key</span>
                <span className="text-[10px] opacity-75 font-mono">0:43</span>
              </button>
            </div>

            {/* Audio & Subtitle Language Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mr-1">
                <Globe className="w-3.5 h-3.5 text-purple-400" />
                <span className="font-semibold">Audio &amp; CC:</span>
              </div>
              <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-black/50 border border-white/10">
                {VIDEO_LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    onClick={() => handleSelectLang(lang.code)}
                    title={lang.label}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      selectedLang === lang.code
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {lang.short}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start relative z-10">

            {/* Left: Single Unified Muxed Video Player (Zero Audio/Video Desync, Lazy-Loaded on Play) */}
            <div className="lg:col-span-7 flex flex-col">
              <div
                ref={containerRef}
                className="relative rounded-xl sm:rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl flex flex-col"
              >
                {/* Video / Poster Surface */}
                <div
                  className="relative aspect-video bg-black cursor-pointer group/vid"
                  onClick={togglePlay}
                >
                  {hasActivatedPlayer ? (
                    <video
                      key={videoSrc}
                      ref={videoRef}
                      src={videoSrc}
                      poster={currentVideo.posterSrc}
                      autoPlay
                      playsInline
                      preload="metadata"
                      controlsList="nodownload"
                      onLoadedMetadata={handleLoadedMetadata}
                      onPlay={() => {
                        setIsPlaying(true);
                        setIsBuffering(false);
                      }}
                      onPause={() => setIsPlaying(false)}
                      onWaiting={() => setIsBuffering(true)}
                      onPlaying={() => {
                        setIsPlaying(true);
                        setIsBuffering(false);
                      }}
                      onCanPlay={() => setIsBuffering(false)}
                      onError={() => {
                        setIsPlaying(false);
                        setIsBuffering(false);
                      }}
                      onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                      onEnded={() => {
                        setIsPlaying(false);
                        setIsBuffering(false);
                      }}
                      className="w-full h-full object-contain bg-black"
                    >
                      <track
                        key={`${selectedVideoId}-${selectedLang}`}
                        kind="subtitles"
                        src={subSrc}
                        srcLang={selectedLang}
                        label={VIDEO_LANGUAGES.find((l) => l.code === selectedLang)?.label || 'English'}
                        default
                      />
                    </video>
                  ) : (
                    <img
                      src={currentVideo.posterSrc}
                      alt={currentVideo.title}
                      className="w-full h-full object-cover opacity-85 group-hover/vid:opacity-95 transition-opacity"
                    />
                  )}

                  {/* Buffering Spinner */}
                  {isBuffering && (
                    <div className="absolute inset-0 bg-black/45 flex items-center justify-center pointer-events-none">
                      <Loader2 className="w-10 h-10 text-purple-400 animate-spin" />
                    </div>
                  )}

                  {/* Center Play Overlay when Paused or Not Started */}
                  {!isPlaying && !isBuffering && (
                    <div className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center gap-3 transition-opacity">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-500 text-white flex items-center justify-center shadow-2xl shadow-purple-500/50 group-hover/vid:scale-110 transition-transform">
                        <Play className="w-7 h-7 sm:w-9 sm:h-9 ml-1 fill-white" />
                      </div>
                      {!hasActivatedPlayer && (
                        <span className="text-[11px] font-bold tracking-wide text-white/95 uppercase bg-black/65 px-3 py-1 rounded-full border border-white/15 backdrop-blur-md">
                          Play in {VIDEO_LANGUAGES.find((l) => l.code === selectedLang)?.label}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Active Language Pill */}
                  <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
                    <span className="px-2.5 py-1 rounded-md bg-black/75 text-purple-300 border border-purple-400/30 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
                      {VIDEO_LANGUAGES.find((l) => l.code === selectedLang)?.label} Audio
                    </span>
                  </div>
                </div>

                {/* Custom Unified Control Bar */}
                <div className="px-3.5 py-2.5 bg-slate-950/95 border-t border-white/10 flex flex-col gap-2">
                  {/* Seek Bar */}
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => seekTo(parseFloat(e.target.value), false)}
                    className="w-full h-1.5 accent-purple-500 cursor-pointer rounded-lg"
                    aria-label="Seek video"
                  />

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={togglePlay}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-purple-600 text-white transition-colors cursor-pointer"
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                      >
                        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                      </button>

                      <span className="text-[11px] font-mono text-slate-300">
                        {formatClock(currentTime)} / {duration ? formatClock(duration) : currentVideo.duration}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Mute & Volume */}
                      <button
                        onClick={() => setIsMuted((m) => !m)}
                        className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                      >
                        {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isMuted ? 0 : volume}
                        onChange={(e) => {
                          setIsMuted(false);
                          setVolume(parseFloat(e.target.value));
                        }}
                        className="hidden sm:block w-16 h-1 accent-purple-500 cursor-pointer"
                        aria-label="Volume"
                      />

                      {/* Captions Toggle */}
                      <button
                        onClick={() => setShowCaptions((c) => !c)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          showCaptions
                            ? 'bg-purple-600/30 text-purple-300 border border-purple-500/40'
                            : 'text-slate-400 hover:text-white hover:bg-white/10'
                        }`}
                        title="Toggle Subtitles"
                        aria-label="Toggle Subtitles"
                      >
                        <Subtitles className="w-4 h-4" />
                      </button>

                      {/* Fullscreen */}
                      <button
                        onClick={handleFullscreen}
                        className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        title="Fullscreen"
                        aria-label="Fullscreen"
                      >
                        <Maximize className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Video Info & Clickable Seek Chapters */}
            <div className="lg:col-span-5 flex flex-col text-left">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider mb-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {currentVideo.badge}
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-3">
                {currentVideo.title}
              </h2>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-5">
                {currentVideo.description}
              </p>

              {/* Interactive Video Chapters List */}
              <div className="space-y-1.5 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Jump to Chapter
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {currentVideo.duration}
                  </span>
                </div>
                {currentVideo.chapters.map((c, i) => {
                  const nextSec = currentVideo.chapters[i + 1]?.seconds ?? Infinity;
                  const isActive = hasActivatedPlayer && currentTime >= c.seconds && currentTime < nextSec;
                  return (
                    <button
                      key={i}
                      onClick={() => {
                        trackEvent('walkthrough_chapter_click', { video: selectedVideoId, chapter: c.label, time: c.time });
                        seekTo(c.seconds, true);
                      }}
                      className={`w-full text-left flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg text-xs transition-colors cursor-pointer group/item ${
                        isActive
                          ? 'bg-purple-500/20 text-white border border-purple-500/30'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span className="font-mono text-purple-400 font-bold text-[11px] min-w-[32px]">{c.time}</span>
                      <span className="truncate flex-1 group-hover/item:translate-x-0.5 transition-transform">{c.label}</span>
                      <Play className="w-3 h-3 text-slate-500 group-hover/item:text-purple-400 flex-shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

          </div>
        </motion.div>

        {/* ══════════════════════════════════════════════════════════════
            SECTION 2: STEP-BY-STEP INTERACTIVE BACKEND CONNECTION HUB
        ══════════════════════════════════════════════════════════════ */}
        <div className="mb-16 sm:mb-24 text-left">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mb-1">
                Interactive Backend Setup Guide
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Follow these exact steps to connect your cloud GPU in under 2 minutes.
              </p>
            </div>

            {/* Colab / Kaggle Tab Switcher */}
            <div className="flex p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0">
              <button
                onClick={() => setActiveTab('colab')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                  activeTab === 'colab'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Google Colab (15GB)</span>
              </button>

              <button
                onClick={() => setActiveTab('kaggle')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                  activeTab === 'kaggle'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>Kaggle Dual GPU (30GB)</span>
              </button>
            </div>
          </div>

          {/* TAB 1: GOOGLE COLAB GUIDE */}
          {activeTab === 'colab' && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="p-4 sm:p-6 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-950 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 border border-emerald-500/30">
                    <Cloud className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Google Colab 16GB GPU Server</h3>
                    <p className="text-xs text-slate-400">Pre-configured SDXL Lightning, CivitAI model loader, inpainting, and face-fix API.</p>
                  </div>
                </div>

                <a
                  href="https://colab.research.google.com/github/HappyNatsu10/HappyGen_Studio/blob/main/colab_server.ipynb"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackOutboundLink('https://colab.research.google.com/github/HappyNatsu10/HappyGen_Studio/blob/main/colab_server.ipynb', 'Open Colab Notebook')}
                  className="px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/25 transition-all shrink-0 w-full sm:w-auto justify-center"
                >
                  <span>Launch Google Colab Notebook</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-emerald-400 mb-2">STEP 01</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Pick a GPU (No TPU)</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Click <strong>Runtime ➔ Change runtime type</strong>. Pick <strong>T4 GPU</strong> (Google AI Plus, Pro &amp; Ultra unlock stronger GPUs too — just avoid <strong>TPU</strong>), then Save.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-emerald-400 mb-2">STEP 02</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Run All Cells</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Press <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] font-mono text-slate-300">Ctrl + F9</kbd> or click <strong>Runtime ➔ Run all</strong>. Colab will prepare the environment in 2–3 minutes.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-emerald-400 mb-2">STEP 03</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Copy Cloudflare Tunnel</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Scroll to the bottom of the last cell and look for:
                    <span className="block mt-1 font-mono text-[11px] text-emerald-300 bg-slate-900 p-1.5 rounded border border-emerald-500/20 truncate">
                      🎉 COPY THIS URL: https://...trycloudflare.com
                    </span>
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-emerald-400 mb-2">STEP 04</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Paste in HappyGen Studio</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    In HappyGen Studio, click <strong>Server ➔ Colab / Kaggle</strong>, paste your tunnel URL, and click <strong>Test Connection</strong>.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: KAGGLE GUIDE */}
          {activeTab === 'kaggle' && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="p-4 sm:p-6 rounded-2xl bg-gradient-to-r from-sky-950/40 via-slate-900 to-slate-950 border border-sky-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center flex-shrink-0 border border-sky-500/30">
                    <Server className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Kaggle Dual Cloud GPU (30GB VRAM)</h3>
                    <p className="text-xs text-slate-400">30 free GPU hours every week. Dual Tesla T4s with parallel acceleration.</p>
                  </div>
                </div>

                <a
                  href="https://kaggle.com/kernels/welcome?src=https://github.com/HappyNatsu10/HappyGen_Studio/blob/main/kaggle_server.ipynb"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackOutboundLink('https://kaggle.com/kernels/welcome?src=https://github.com/HappyNatsu10/HappyGen_Studio/blob/main/kaggle_server.ipynb', 'Open Kaggle Notebook')}
                  className="px-5 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-sky-500/25 transition-all shrink-0 w-full sm:w-auto justify-center"
                >
                  <span>Launch Kaggle Notebook</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-sky-400 mb-2">STEP 01</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Pick GPU T4 x2</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    In Kaggle's right-hand sidebar under <strong>Settings</strong>, change <strong>Accelerator</strong> to <strong>GPU T4 x2</strong>.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-amber-950/20 border border-amber-500/30">
                  <div className="text-xs font-mono font-bold text-amber-400 mb-2 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>STEP 02 (CRITICAL)</span>
                  </div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Toggle Internet ON</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Under Kaggle <strong>Settings ➔ Internet</strong>, switch it to <strong>ON</strong>. If left off, the notebook cannot download packages!
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-sky-400 mb-2">STEP 03</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Run All Cells</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Click the double-play <strong>Run All</strong> button at the top. Once the last cell boots, copy the generated <code className="text-sky-300">trycloudflare.com</code> URL.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-sky-400 mb-2">STEP 04</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Bridge to HappyGen Studio</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Paste the link into HappyGen Studio (Desktop, Android APK, or Web). The status badge will glow green: <strong>Online • 30GB VRAM Ready</strong>.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* Interactive Tunnel Example Bar */}
          <div className="mt-4 p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <Terminal className="w-4 h-4 text-purple-400 shrink-0" />
              <span>Example Output URL:</span>
              <code className="px-2 py-0.5 rounded bg-black/60 font-mono text-purple-300 border border-white/10">
                https://happygen-tunnel-xyz.trycloudflare.com
              </code>
            </div>

            <button
              onClick={handleCopyTunnelExample}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              {copiedTunnel ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedTunnel ? 'Copied Example!' : 'Copy Example URL'}</span>
            </button>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            SECTION 3: EXISTING FEATURE GUIDES (LoRAs, Inpainting, etc.)
        ══════════════════════════════════════════════════════════════ */}
        <div className="text-center mb-8 sm:mb-12">
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mb-2">
            More Feature Guides
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Learn how to get the most out of HappyGen Studio's generation capabilities.
          </p>
        </div>

        <TracingBeam className="px-0 sm:px-6">
          <div className="space-y-6 sm:space-y-12">

            {/* Guide 1: Prompt Weight Styling */}
            <motion.section
              id="prompt-weights"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="scroll-mt-28 glass-panel p-4 sm:p-8 lg:p-10 rounded-[18px] sm:rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 shadow-xl"
            >
              <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-indigo-500/20 backdrop-blur-md rounded-xl flex items-center justify-center border border-indigo-500/30 flex-shrink-0">
                  <SlidersHorizontal className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-300" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">Prompt Weight Styling Guide</h2>
                  <p className="text-xs text-slate-400">Exact weighting syntax powered by HappyGen Studio&apos;s Compel engine.</p>
                </div>
              </div>

              <div className="space-y-5 text-slate-300 text-xs sm:text-sm leading-relaxed">
                <p>
                  In <strong>Text-to-Image</strong>, HappyGen Studio&apos;s <strong>Google Colab</strong> and <strong>Kaggle</strong> backends encode both your <strong>Positive</strong> and <strong>Negative</strong> prompts with <strong>Compel</strong> (<code className="text-indigo-300">truncate_long_prompts=False</code>) for <strong>SDXL, Pony, Illustrious, and SD 1.5</strong> checkpoints — giving you precise token weighting and unlimited prompt length beyond 77 tokens.
                </p>

                {/* Compel Syntax Cheat Sheet Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-indigo-500/25">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-1.5">Boost Emphasis (+)</div>
                    <code className="block text-xs font-mono text-emerald-300 bg-black/50 px-2.5 py-1.5 rounded-lg mb-2">
                      glowing+ &nbsp;|&nbsp; eyes++ &nbsp;|&nbsp; (cinematic lighting)++
                    </code>
                    <p className="text-xs text-slate-400">
                      Each <code className="text-slate-200">+</code> multiplies attention by <strong>1.1×</strong> (<code className="text-slate-200">++</code> = 1.21×, <code className="text-slate-200">+++</code> = 1.33×). Single words need no parentheses; wrap multi-word phrases in <code className="text-slate-200">( )</code>.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-indigo-500/25">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-1.5">Exact Numeric Weight (No Colon)</div>
                    <code className="block text-xs font-mono text-emerald-300 bg-black/50 px-2.5 py-1.5 rounded-lg mb-2">
                      (golden hour)1.3 &nbsp;|&nbsp; (raindrops)0.6
                    </code>
                    <p className="text-xs text-slate-400">
                      Place the number directly after the closing parenthesis. You can also nest weights: <code className="text-slate-200">(portrait with (blue eyes)1.3)1.1</code>.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-indigo-500/25">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-1.5">Reduce Emphasis (-)</div>
                    <code className="block text-xs font-mono text-amber-300 bg-black/50 px-2.5 py-1.5 rounded-lg mb-2">
                      blur- &nbsp;|&nbsp; crowd-- &nbsp;|&nbsp; (dark shadows)-
                    </code>
                    <p className="text-xs text-slate-400">
                      Each <code className="text-slate-200">-</code> scales attention down by <strong>0.9×</strong> (<code className="text-slate-200">--</code> = 0.81×), softening overpowering elements without putting them in the negative prompt.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-indigo-500/25">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 mb-1.5">Full-Prompt Blend (.blend)</div>
                    <code className="block text-xs font-mono text-purple-300 bg-black/50 px-2.5 py-1.5 rounded-lg mb-2">
                      (&quot;anime portrait&quot;, &quot;oil painting&quot;).blend(0.7, 0.3)
                    </code>
                    <p className="text-xs text-slate-400">
                      Mathematically blends two complete prompts. <strong>Important:</strong> <code className="text-slate-200">.blend()</code> must wrap the <em>entire</em> prompt (cannot be placed after commas inside a longer prompt).
                    </p>
                  </div>
                </div>

                {/* Common Mistake Callout: Do NOT use A1111 colons on Colab/Kaggle */}
                <div className="p-3.5 rounded-xl bg-rose-950/25 border border-rose-500/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <strong className="text-rose-300 block mb-0.5">Avoid A1111 Colon Syntax on Colab / Kaggle</strong>
                    <span className="text-slate-300">
                      Do <strong>not</strong> write <code className="text-rose-200 line-through">(detailed eyes:1.3)</code> or <code className="text-rose-200 line-through">[crowd]</code> on HappyGen&apos;s Colab/Kaggle notebooks — Compel uses <code className="text-emerald-300">(detailed eyes)1.3</code> and <code className="text-emerald-300">crowd-</code> instead.
                    </span>
                  </div>
                </div>

                {/* Example Full Prompt */}
                <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/25 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">Working Positive &amp; Negative Example (Text-to-Image)</div>
                  <div className="text-xs font-mono text-slate-100 leading-relaxed">
                    <span className="text-emerald-400 font-bold">Positive: </span>
                    masterpiece, 1girl, (silver hair)1.25, (glowing emerald eyes)++, white silk jacket, (neon cyberpunk alley)0.85, cinematic rim lighting+, shallow depth of field
                  </div>
                  <div className="text-xs font-mono text-slate-300 leading-relaxed">
                    <span className="text-rose-400 font-bold">Negative: </span>
                    lowres, (bad hands)1.3, (extra fingers)++, blurry+, watermark
                  </div>
                </div>

                {/* Exact HappyGen Studio Model & Mode Rules */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  <div className="p-3.5 rounded-xl bg-purple-950/20 border border-purple-500/25 text-xs">
                    <strong className="text-purple-300 block mb-1">Pony Auto-Score Prefix</strong>
                    <span className="text-slate-300">
                      On Pony models, HappyGen automatically prepends <code className="text-purple-200">score_9, score_8_up, score_7_up, source_anime,</code> unless <code className="text-purple-200">score_</code> is already in your prompt (include <code className="text-purple-200">score_</code> inside strings if using <code className="text-purple-200">.blend()</code> on Pony).
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/25 text-xs">
                    <strong className="text-amber-300 block mb-1">Flux, Anima &amp; Img2Img / Inpaint</strong>
                    <span className="text-slate-300">
                      <strong>Flux</strong> &amp; <strong>Anima</strong> bypass Compel to use native T5/Qwen natural language. <strong>Img2Img</strong> &amp; <strong>Inpainting</strong> on Colab/Kaggle also use standard Diffusers encoding — write plain descriptive prompts there.
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                    <strong className="text-sky-300 block mb-1">Local A1111 / Forge Server</strong>
                    <span className="text-slate-300">
                      Only if you connect your own local AUTOMATIC1111 or Forge instance in Backend Settings should you switch to colon syntax: <code className="text-sky-200">(keyword:1.3)</code>, <code className="text-sky-200">((keyword))</code>, or <code className="text-sky-200">[keyword]</code>.
                    </span>
                  </div>
                </div>

                <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
                  <li><strong>Safe Sweet Spot:</strong> Keep weights between <strong>0.6</strong> and <strong>1.4</strong> (or up to <code className="text-slate-100">+++</code>). Pushing above <strong>1.5</strong> frequently causes oversaturated colors or distorted anatomy.</li>
                  <li><strong>Built-in Studio Helper:</strong> Click <strong>Weight Guide</strong> right above the Prompt box inside HappyGen Studio to wrap highlighted words or phrases with exact Compel syntax in one click.</li>
                </ul>
              </div>
            </motion.section>

            {/* Guide 2: Image-to-Prompt (Reverse Engineering Prompts) */}
            <motion.section
              id="image-to-prompt"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="scroll-mt-28 glass-panel p-4 sm:p-8 lg:p-10 rounded-[18px] sm:rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 shadow-xl"
            >
              <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-pink-500/20 backdrop-blur-md rounded-xl flex items-center justify-center border border-pink-500/30 flex-shrink-0">
                  <ScanSearch className="w-5 h-5 sm:w-6 sm:h-6 text-pink-300" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">Image-to-Prompt (Reverse Prompting)</h2>
                  <p className="text-xs text-slate-400">Turn any reference image into ready-to-generate tags or natural descriptions.</p>
                </div>
              </div>

              <div className="space-y-4 text-slate-300 text-xs sm:text-sm leading-relaxed">
                <p>
                  Found an artwork, pose, or lighting style you want to recreate or remix? Click <strong>Image To Prompt</strong> right above the Prompt Editor in HappyGen Studio and upload any JPG, PNG, or WebP image (up to 10 MB).
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-pink-500/25">
                    <div className="text-xs font-bold text-pink-300 mb-1">1. Anime Tags (WD14)</div>
                    <p className="text-xs text-slate-400">
                      Extracts crisp booru-style comma-separated tags (hair, outfit, camera angle, mood). Best for <strong>SDXL Anime, Pony, and Illustrious</strong> models.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-pink-500/25">
                    <div className="text-xs font-bold text-pink-300 mb-1">2. Realistic Text (CLIP)</div>
                    <p className="text-xs text-slate-400">
                      Generates natural descriptive phrasing with lighting, lens, and texture cues. Ideal for <strong>photorealistic SDXL &amp; SD 1.5</strong> checkpoints.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-950/80 border border-pink-500/25">
                    <div className="text-xs font-bold text-pink-300 mb-1">3. Detailed (VLM)</div>
                    <p className="text-xs text-slate-400">
                      Uses a Vision Language Model to write rich multi-sentence breakdowns of complex scenes. Tailored for <strong>Flux, Anima, and storytelling prompts</strong>.
                    </p>
                  </div>
                </div>

                <ol className="list-decimal pl-5 space-y-1.5 text-slate-300">
                  <li>Open the <strong>Generate</strong> tab and click the <strong>Image To Prompt</strong> pill above the Prompt box.</li>
                  <li>Drag &amp; drop a reference image — extraction starts automatically.</li>
                  <li>Switch between <strong>Anime Tags</strong>, <strong>Realistic Text</strong>, and <strong>Detailed (VLM)</strong> at the top to re-analyze the same image instantly.</li>
                  <li>Click <strong>Use Prompt</strong> to drop it directly into your editor, tweak or apply prompt weights, and hit Generate.</li>
                </ol>
              </div>
            </motion.section>

            {/* Guide 3: Stacking LoRAs */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="glass-panel p-4 sm:p-8 lg:p-10 rounded-[18px] sm:rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 shadow-xl"
            >
              <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-purple-500/20 backdrop-blur-md rounded-xl flex items-center justify-center border border-purple-500/30 flex-shrink-0">
                  <Layers className="w-5 h-5 sm:w-6 sm:h-6 text-purple-300" />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">Stacking CivitAI LoRAs</h2>
              </div>
              <div className="prose prose-invert max-w-none text-slate-300 text-xs sm:text-sm">
                <p>LoRAs allow you to fine-tune the output of a base model (like Flux.1 or SDXL) to achieve specific styles, characters, or poses.</p>
                <ol className="list-decimal pl-5 space-y-2 mt-4 text-slate-300">
                  <li>Navigate to the <strong>Model Explorer</strong> tab.</li>
                  <li>Search for a concept (e.g. "Cyberpunk Style") and filter by "LORA".</li>
                  <li>Click <strong>Add to Stack</strong>.</li>
                  <li>Go back to the <strong>Generate</strong> tab. You will see your LoRA in the active stack.</li>
                  <li>Adjust the <strong>Weight</strong> slider. A weight of 0.8 is usually optimal. Too high (1.5) might distort the image, too low (0.2) might not have an effect.</li>
                </ol>
              </div>
            </motion.section>

            {/* Guide 2: Inpainting Secrets */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="glass-panel p-4 sm:p-8 lg:p-10 rounded-[18px] sm:rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 shadow-xl"
            >
              <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-pink-500/20 backdrop-blur-md rounded-xl flex items-center justify-center border border-pink-500/30 flex-shrink-0">
                  <Brush className="w-5 h-5 sm:w-6 sm:h-6 text-pink-300" />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">Inpainting Secrets</h2>
              </div>
              <div className="prose prose-invert max-w-none text-slate-300 text-xs sm:text-sm">
                <p>Inpainting allows you to regenerate specific parts of an image while keeping the rest intact.</p>
                <ul className="list-disc pl-5 space-y-2 mt-4 text-slate-300">
                  <li><strong>Draw the mask slightly larger</strong> than the object you want to replace. The AI needs context around the edges to blend properly.</li>
                  <li>Use <strong>High Denoising Strength (0.8+)</strong> if you want to completely change the object.</li>
                  <li>Use <strong>Low Denoising Strength (0.3 - 0.5)</strong> if you just want to fix small details (like a face or hands) without changing the overall structure.</li>
                </ul>
              </div>
            </motion.section>

            {/* Guide 3: Performance Optimization */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="glass-panel p-4 sm:p-8 lg:p-10 rounded-[18px] sm:rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 shadow-xl"
            >
              <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-yellow-500/20 backdrop-blur-md rounded-xl flex items-center justify-center border border-yellow-500/30 flex-shrink-0">
                  <Zap className="w-5 h-5 sm:w-6 sm:h-6 text-yellow-300" />
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">Performance Optimization</h2>
              </div>
              <div className="prose prose-invert max-w-none text-slate-300 text-xs sm:text-sm">
                <p>If generations are taking too long, try these tips:</p>
                <ul className="list-disc pl-5 space-y-2 mt-4 text-slate-300">
                  <li>Switch to <strong>Draft Mode</strong>. This reduces the sampling steps to 6, delivering results in seconds.</li>
                  <li>Lower your batch count. Generating 4 images at once takes 4x longer on standard GPUs.</li>
                  <li>Ensure your Google Colab or Kaggle GPU instance is running and connected for optimal generation speeds.</li>
                </ul>
              </div>
            </motion.section>

          </div>
        </TracingBeam>

      </div>
    </div>
  );
}
