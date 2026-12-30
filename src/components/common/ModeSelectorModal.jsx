import React, { useState } from 'react';
import { Sparkles, Sliders, Check, ArrowRight, Wand2, Layers } from 'lucide-react';
import useAppStore from '../../store/useAppStore';

export default function ModeSelectorModal() {
  const { setStudioMode } = useAppStore();
  const [picked, setPicked] = useState('basic');

  const handleConfirm = () => {
    setStudioMode(picked);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-300">
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 text-center border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center bg-purple-500/15 border border-purple-500/30">
            <Sparkles className="w-6 h-6 text-purple-400" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Choose Your Studio Mode
          </h2>
          <p className="text-[13px] mt-1.5 max-w-md mx-auto" style={{ color: 'var(--text-tertiary)' }}>
            Pick the experience that fits you best. You can switch anytime in <strong>Settings</strong>.
          </p>
        </div>

        {/* Mode Cards */}
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
          {/* Basic Mode Card */}
          <button
            type="button"
            onClick={() => setPicked('basic')}
            className={`text-left p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col relative ${
              picked === 'basic'
                ? 'border-emerald-500 bg-emerald-500/10 shadow-lg shadow-emerald-500/10'
                : 'border-[var(--border-subtle)] bg-[var(--surface-0)] hover:border-emerald-500/40'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Wand2 className="w-5 h-5 text-emerald-400" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Recommended
              </span>
            </div>

            <h3 className="text-[16px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
              Basic Mode
            </h3>
            <p className="text-[12px] leading-relaxed mb-4" style={{ color: 'var(--text-tertiary)' }}>
              Simple, guided creation with zero technical jargon — just pick a category, style, and describe your idea.
            </p>

            <ul className="space-y-2 text-[12px] mt-auto" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Curated best models for <strong>Realistic, Anime, Cartoon &amp; 3D</strong></span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>1-click compatible <strong>Styles</strong> with automatic detail polish</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Pre-tuned HD quality &amp; distortion-free settings built in</span>
              </li>
            </ul>
          </button>

          {/* Pro Mode Card */}
          <button
            type="button"
            onClick={() => setPicked('pro')}
            className={`text-left p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col relative ${
              picked === 'pro'
                ? 'border-purple-500 bg-purple-500/10 shadow-lg shadow-purple-500/10'
                : 'border-[var(--border-subtle)] bg-[var(--surface-0)] hover:border-purple-500/40'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center">
                <Sliders className="w-5 h-5 text-purple-400" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                <Layers className="w-3 h-3" /> Full Control
              </span>
            </div>

            <h3 className="text-[16px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
              Pro Mode
            </h3>
            <p className="text-[12px] leading-relaxed mb-4" style={{ color: 'var(--text-tertiary)' }}>
              Complete studio power for experienced creators who want every knob, model, and workflow.
            </p>

            <ul className="space-y-2 text-[12px] mt-auto" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span>Full CivitAI Model Explorer, custom LoRA stacks &amp; Embeddings</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span>ControlNet, Img2Img, custom Samplers, CFG, Steps &amp; Hires Fix</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span>Custom saved presets per model &amp; prompt weight tools</span>
              </li>
            </ul>
          </button>
        </div>

        {/* Footer CTA */}
        <div
          className="px-6 py-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-2)' }}
        >
          <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Next up: a quick interactive tour tailored to <strong>{picked === 'basic' ? 'Basic Mode' : 'Pro Mode'}</strong>.
          </p>
          <button
            type="button"
            onClick={handleConfirm}
            className={`w-full sm:w-auto px-6 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer text-white shadow-lg ${
              picked === 'basic'
                ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/25'
                : 'bg-purple-600 hover:bg-purple-500 shadow-purple-500/25'
            }`}
          >
            Continue with {picked === 'basic' ? 'Basic Mode' : 'Pro Mode'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
