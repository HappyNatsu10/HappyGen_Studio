import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BookOpen, Layers, Zap, Brush, Play, Server, Cloud, 
  ExternalLink, CheckCircle2, Copy, Check, Terminal, 
  AlertTriangle, Clock, X, Cpu, ArrowRight 
} from 'lucide-react';
import { TracingBeam } from '../../components/marketing/TracingBeam';
import { trackEvent, trackOutboundLink } from '../../utils/analytics';

const CHAPTERS = [
  { time: '0:00', label: 'Overview: Zero Cloud Subscription AI' },
  { time: '0:45', label: 'Google Colab: T4 GPU Selection & Launch' },
  { time: '2:30', label: 'Copying the Cloudflare Tunnel URL' },
  { time: '3:45', label: 'Kaggle: Dual T4 (30GB) & Internet Toggle' },
  { time: '5:30', label: 'Connecting & Verifying in HappyGen Studio' },
  { time: '6:30', label: 'Live Generation & CivitAI LoRA Stacking' },
];

export default function WalkthroughPage() {
  const [activeTab, setActiveTab] = useState('colab'); // 'colab' | 'kaggle'
  const [copiedTunnel, setCopiedTunnel] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  // Default video URL (can be customized with your uploaded YouTube or MP4 link)
  const videoEmbedUrl = ''; 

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
            <span>Official Video & Setup Guides</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black mb-3 sm:mb-4 text-white tracking-tight">
            Studio Walkthrough & Video Guides
          </h1>
          <p className="text-sm sm:text-lg text-slate-400 max-w-2xl mx-auto">
            Connect free 16GB–30GB cloud GPUs, stack multi-LoRA pipelines, and master HappyGen Studio.
          </p>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            SECTION 1: FEATURED VIDEO WALKTHROUGH PLAYER
        ══════════════════════════════════════════════════════════════ */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-14 sm:mb-20 rounded-2xl sm:rounded-3xl border border-purple-500/30 bg-gradient-to-b from-[#11122b]/90 to-[#070817]/95 p-4 sm:p-8 lg:p-10 shadow-2xl relative overflow-hidden group"
        >
          {/* Subtle Ambient Glow */}
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-purple-600/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            
            {/* Left: Video Player Box */}
            <div className="lg:col-span-7 flex flex-col">
              <div 
                onClick={() => {
                  trackEvent('walkthrough_video_click', { action: 'open_modal' });
                  setIsVideoModalOpen(true);
                }}
                className="relative aspect-video rounded-xl sm:rounded-2xl overflow-hidden border border-white/10 bg-slate-950/80 cursor-pointer shadow-2xl group/player flex items-center justify-center"
              >
                {/* Background Poster Visual */}
                <div 
                  className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover/player:scale-105 opacity-60"
                  style={{ backgroundImage: 'radial-gradient(circle at 50% 50%, #2e1065 0%, #050511 100%)' }}
                />

                {/* Dark Vignette Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                {/* Center Animated Play Button */}
                <div className="relative z-10 flex flex-col items-center gap-3">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-500 text-white flex items-center justify-center shadow-2xl shadow-purple-500/50 group-hover/player:scale-110 transition-transform">
                    <Play className="w-7 h-7 sm:w-9 sm:h-9 ml-1 fill-white" />
                  </div>
                  <span className="text-xs sm:text-sm font-bold tracking-wide text-white/90 uppercase bg-black/60 px-3 py-1 rounded-full border border-white/15 backdrop-blur-md">
                    Watch Backend Video Walkthrough
                  </span>
                </div>

                {/* Duration Badge */}
                <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-black/80 backdrop-blur-md text-[11px] font-mono text-white flex items-center gap-1.5 border border-white/10">
                  <Clock className="w-3 h-3 text-purple-400" />
                  <span>7:45 min</span>
                </div>

                {/* Platform Tags */}
                <div className="absolute top-3 left-3 flex gap-2">
                  <span className="px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
                    Google Colab
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-sky-500/20 text-sky-400 border border-sky-500/30 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
                    Kaggle GPU
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Video Info & Interactive Timestamps */}
            <div className="lg:col-span-5 flex flex-col text-left">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider mb-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Step-by-Step Cloud GPU Linking
              </div>
              
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mb-3">
                How to Connect Google Colab & Kaggle
              </h2>
              
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-5">
                Learn how to boot our pre-built Google Colab (Tesla T4) or Kaggle (Dual T4s) server, copy the encrypted Cloudflare tunnel link, and link it directly to your HappyGen Studio desktop, web, or mobile APK.
              </p>

              {/* Video Chapters List */}
              <div className="space-y-1.5 border-t border-white/10 pt-4">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Video Chapters
                </div>
                {CHAPTERS.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      trackEvent('walkthrough_chapter_click', { chapter: c.label, time: c.time });
                      setIsVideoModalOpen(true);
                    }}
                    className="w-full text-left flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer group/item"
                  >
                    <span className="font-mono text-purple-400 font-bold text-[11px] min-w-[32px]">{c.time}</span>
                    <span className="truncate flex-1 group-hover/item:translate-x-0.5 transition-transform">{c.label}</span>
                    <Play className="w-3 h-3 text-slate-500 group-hover/item:text-purple-400 flex-shrink-0" />
                  </button>
                ))}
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
              {/* Direct Notebook Action Banner */}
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

              {/* 4 Steps Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-emerald-400 mb-2">STEP 01</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Verify T4 GPU Runtime</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Click <strong>Runtime ➔ Change runtime type</strong> in Colab. Ensure <strong>T4 GPU</strong> is selected, then click Save.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <div className="text-xs font-mono font-bold text-emerald-400 mb-2">STEP 02</div>
                  <h4 className="text-sm font-bold text-white mb-1.5">Run All Cells</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Press <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] font-mono text-slate-300">Ctrl + F9</kbd> or click <strong>Runtime ➔ Run all</strong>. Colab will prepare the environment in 2-3 minutes.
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
                    In HappyGen Studio, click <strong>Server ➔ Colab / Kaggle</strong>, paste your tunnel URL, and click <strong>Check Status</strong>.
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
              {/* Direct Notebook Action Banner */}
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

              {/* 4 Steps Grid */}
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
            
            {/* Guide 1: Stacking LoRAs */}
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

      {/* ══════════════════════════════════════════════════════════════
          VIDEO MODAL PLAYER (Opens when user clicks Play)
      ══════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {isVideoModalOpen && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in"
            onClick={() => setIsVideoModalOpen(false)}
          >
            <div 
              className="relative w-full max-w-4xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-slate-950">
                <div className="flex items-center gap-2">
                  <Play className="w-4 h-4 text-purple-400" />
                  <span className="font-bold text-sm text-white">Walkthrough: Connecting Colab & Kaggle GPUs</span>
                </div>
                <button
                  onClick={() => setIsVideoModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Video Content */}
              <div className="aspect-video bg-black flex flex-col items-center justify-center relative">
                {videoEmbedUrl ? (
                  <iframe
                    src={videoEmbedUrl}
                    title="HappyGen Studio Backend Walkthrough"
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <div className="p-8 text-center max-w-md">
                    <div className="w-16 h-16 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center mx-auto mb-4 border border-purple-500/30">
                      <Play className="w-8 h-8 ml-1" />
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2">Video Recording in Progress</h3>
                    <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                      Follow our interactive step-by-step cards below to connect your free Google Colab or Kaggle backend right now. Once recorded, the final video will stream directly here!
                    </p>
                    <button
                      onClick={() => setIsVideoModalOpen(false)}
                      className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-lg shadow-purple-500/25 transition-all"
                    >
                      Follow Step-by-Step Guide
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
