import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, Sliders, Check, ArrowRight, Wand2, Layers } from 'lucide-react';
import useAppStore from '../../store/useAppStore';

export default function ModeSelectorModal() {
  const { t } = useTranslation();
  const { setStudioMode } = useAppStore();
  const [picked, setPicked] = useState('basic');

  const handleConfirm = () => {
    setStudioMode(picked);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-300">
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-default)' }}
      >
        {/* Header */}
        <div
          className="px-6 pt-6 pb-4 text-center border-b"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-1)' }}
        >
          <div
            className="w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center border"
            style={{
              background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
              borderColor: 'color-mix(in srgb, var(--accent) 35%, transparent)',
              color: 'var(--accent)',
            }}
          >
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {t('modeSelector.title', 'Choose Your Studio Mode')}
          </h2>
          <p className="text-[13px] mt-1.5 max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
            {t('modeSelector.subtitle', 'Pick the experience that fits you best. You can switch anytime in Settings.')}
          </p>
        </div>

        {/* Mode Cards */}
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
          {/* Basic Mode Card */}
          <button
            type="button"
            onClick={() => setPicked('basic')}
            className="text-left p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col relative"
            style={{
              background:
                picked === 'basic'
                  ? 'color-mix(in srgb, var(--accent) 10%, var(--surface-0))'
                  : 'var(--surface-0)',
              borderColor: picked === 'basic' ? 'var(--accent)' : 'var(--border-default)',
              boxShadow:
                picked === 'basic'
                  ? '0 10px 24px -8px color-mix(in srgb, var(--accent) 30%, transparent)'
                  : 'none',
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <div
                className="w-10 h-10 rounded-xl border flex items-center justify-center"
                style={{
                  background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--accent) 32%, transparent)',
                  color: 'var(--accent)',
                }}
              >
                <Wand2 className="w-5 h-5" />
              </div>
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border"
                style={{
                  background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--accent) 35%, transparent)',
                  color: 'var(--accent)',
                }}
              >
                {t('modeSelector.recommended', 'Recommended')}
              </span>
            </div>

            <h3 className="text-[16px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
              {t('modeSelector.basicTitle', 'Basic Mode')}
            </h3>
            <p className="text-[12px] leading-relaxed mb-4" style={{ color: 'var(--text-secondary)' }}>
              {t('modeSelector.basicDesc', 'Simple, guided creation with zero technical jargon — just pick a category, style, and describe your idea.')}
            </p>

            <ul className="space-y-2 text-[12px] mt-auto" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <span>{t('modeSelector.basicBullet1', 'Curated best models for Realistic, Anime, Cartoon & 3D')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <span>{t('modeSelector.basicBullet2', '1-click compatible Styles with automatic detail polish')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <span>{t('modeSelector.basicBullet3', 'Pre-tuned HD quality & distortion-free settings built in')}</span>
              </li>
            </ul>
          </button>

          {/* Pro Mode Card */}
          <button
            type="button"
            onClick={() => setPicked('pro')}
            className="text-left p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col relative"
            style={{
              background:
                picked === 'pro'
                  ? 'color-mix(in srgb, var(--accent) 10%, var(--surface-0))'
                  : 'var(--surface-0)',
              borderColor: picked === 'pro' ? 'var(--accent)' : 'var(--border-default)',
              boxShadow:
                picked === 'pro'
                  ? '0 10px 24px -8px color-mix(in srgb, var(--accent) 30%, transparent)'
                  : 'none',
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <div
                className="w-10 h-10 rounded-xl border flex items-center justify-center"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--accent)',
                }}
              >
                <Sliders className="w-5 h-5" />
              </div>
              <span
                className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border flex items-center gap-1"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Layers className="w-3 h-3" /> {t('modeSelector.fullControl', 'Full Control')}
              </span>
            </div>

            <h3 className="text-[16px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
              {t('modeSelector.proTitle', 'Pro Mode')}
            </h3>
            <p className="text-[12px] leading-relaxed mb-4" style={{ color: 'var(--text-secondary)' }}>
              {t('modeSelector.proDesc', 'Complete studio power for experienced creators who want every knob, model, and workflow.')}
            </p>

            <ul className="space-y-2 text-[12px] mt-auto" style={{ color: 'var(--text-secondary)' }}>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <span>{t('modeSelector.proBullet1', 'Full CivitAI Model Explorer, custom LoRA stacks & Embeddings')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <span>{t('modeSelector.proBullet2', 'ControlNet, Img2Img, custom Samplers, CFG, Steps & Hires Fix')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <span>{t('modeSelector.proBullet3', 'Custom saved presets per model & prompt weight tools')}</span>
              </li>
            </ul>
          </button>
        </div>

        {/* Footer CTA */}
        <div
          className="px-6 py-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-2)' }}
        >
          <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            {picked === 'basic'
              ? t('modeSelector.nextTourBasic', 'Next up: a quick interactive tour tailored to Basic Mode.')
              : t('modeSelector.nextTourPro', 'Next up: a quick interactive tour tailored to Pro Mode.')}
          </p>
          <button
            type="button"
            onClick={handleConfirm}
            className="btn btn-primary w-full sm:w-auto px-6 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
          >
            {picked === 'basic'
              ? t('modeSelector.continueBasic', 'Continue with Basic Mode')
              : t('modeSelector.continuePro', 'Continue with Pro Mode')}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
