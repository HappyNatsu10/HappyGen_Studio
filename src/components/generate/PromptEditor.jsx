import React from 'react';
import { Wand2, Lightbulb, SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ImageToPromptModal from './ImageToPromptModal';

const QUICK_TAGS = [
  '1girl', 'solo', 'masterpiece', 'best quality', 'detailed eyes',
  'long hair', 'smile', 'outdoors', 'night sky',
  'school uniform', 'fantasy armor', 'dynamic pose', 'close-up portrait',
];

const WEIGHT_SNIPPETS = [
  { label: '+ 1.1×', desc: 'Light boost', wrap: (s) => s.includes(' ') ? `(${s})+` : `${s}+`, sample: '(cinematic lighting)+' },
  { label: '++ 1.21×', desc: 'Strong boost', wrap: (s) => s.includes(' ') ? `(${s})++` : `${s}++`, sample: '(detailed eyes)++' },
  { label: '( )1.3', desc: 'Exact boost', wrap: (s) => `(${s})1.3`, sample: '(golden hour)1.3' },
  { label: '- 0.9×', desc: 'Tone down', wrap: (s) => s.includes(' ') ? `(${s})-` : `${s}-`, sample: '(crowd)-' },
  { label: '( )0.6', desc: 'Soften', wrap: (s) => `(${s})0.6`, sample: '(background blur)0.6' },
];

export default function PromptEditor({
  prompt,
  setPrompt,
  negativePrompt,
  setNegativePrompt,
  onEnhance,
  hideQuickTags,
}) {
  const { t } = useTranslation();
  const [isPromptModalOpen, setIsPromptModalOpen] = React.useState(false);
  const [showWeightGuide, setShowWeightGuide] = React.useState(false);
  const textareaRef = React.useRef(null);

  const handleApplyWeight = (snippet) => {
    const el = textareaRef.current;
    if (el && el.selectionStart !== el.selectionEnd) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = prompt.slice(start, end).trim();
      if (selected) {
        const wrapped = snippet.wrap(selected);
        const next = prompt.slice(0, start) + wrapped + prompt.slice(end);
        setPrompt(next);
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(start, start + wrapped.length);
        });
        return;
      }
    }
    setPrompt((prev) => {
      const trimmed = prev.trim();
      return trimmed ? `${trimmed}, ${snippet.sample}` : snippet.sample;
    });
  };

  const handleAppendTag = (tag) => {
    setPrompt(prev => {
      if (!prev.trim()) return tag;
      return prev.trim() + ', ' + tag;
    });
  };

  const handleEnhance = () => {
    if (!prompt.trim()) return;
    const enhancements = [
      ', highly detailed, masterpiece, 8k resolution, cinematic lighting',
      ', intricate details, sharp focus, professional illustration, studio quality',
      ', vivid colors, atmospheric perspective, award-winning digital art',
    ];
    const pick = enhancements[Math.floor(Math.random() * enhancements.length)];
    setPrompt(prev => prev.trim() + pick);
  };

  const handleUseGeneratedPrompt = (generatedTags) => {
    setPrompt(generatedTags);
  };

  return (
    <div className="space-y-3">
      {/* Main Prompt */}
      <div>
        <div className="flex items-center justify-between mb-1.5 gap-2">
          <div className="flex items-center flex-wrap gap-2">
            <label className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t('viewer.prompt', 'Prompt')}
            </label>
            <button
              type="button"
              onClick={() => setIsPromptModalOpen(true)}
              className="text-[10px] font-medium px-2 py-1 rounded bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 hover:text-purple-300 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Lightbulb className="w-3 h-3" />
              {t('viewer.imageToPrompt', 'Image To Prompt')}
            </button>
            <button
              type="button"
              onClick={() => setShowWeightGuide((v) => !v)}
              className={`text-[10px] font-medium px-2 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer ${
                showWeightGuide
                  ? 'bg-indigo-500/25 text-indigo-300 border border-indigo-400/40'
                  : 'bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 hover:text-indigo-300'
              }`}
              title={t('promptEditor.weightGuideTitle', 'Prompt Weight Styling Guide')}
            >
              <SlidersHorizontal className="w-3 h-3" />
              {t('promptEditor.weightGuide', 'Weight Guide')}
            </button>
          </div>
          <span className="text-[10px] font-mono shrink-0" style={{ color: 'var(--text-tertiary)' }}>
            {prompt.length} {t('promptEditor.chars', 'chars')}
          </span>
        </div>

        {/* Inline Collapsible Prompt Weight Styling Guide */}
        {showWeightGuide && (
          <div className="mb-2.5 p-3 rounded-xl bg-[var(--surface-2)] border border-indigo-500/30 text-[11px] space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
                <span>{t('promptEditor.weightGuideTitle', 'Prompt Weight Styling')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowWeightGuide(false)}
                className="p-0.5 rounded text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Close weight guide"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t('promptEditor.weightGuideHint', 'Highlight text in your prompt and click a chip below to wrap it (or click to insert a sample). Stay between 0.6 and 1.4 to avoid artifacts.')}
            </p>

            {/* Clickable Compel Syntax Chips */}
            <div className="flex flex-wrap gap-1.5">
              {WEIGHT_SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handleApplyWeight(s)}
                  title={`${s.desc} — e.g. ${s.sample}`}
                  className="px-2 py-1 rounded-lg bg-[var(--surface-0)] hover:bg-indigo-500/15 border border-[var(--border-subtle)] hover:border-indigo-400/40 text-[10px] font-mono text-[var(--text-primary)] transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span className="text-indigo-400 font-bold">{s.label}</span>
                  <span style={{ color: 'var(--text-tertiary)' }}>{s.desc}</span>
                </button>
              ))}
            </div>

            {/* Backend Syntax Reference */}
            <div className="pt-1.5 border-t border-[var(--border-subtle)] space-y-1 text-[10px] leading-snug" style={{ color: 'var(--text-tertiary)' }}>
              <div>
                <strong className="text-indigo-400">Text-to-Image on Colab / Kaggle (SDXL, Pony, Illustrious, SD 1.5 — Compel):</strong>{' '}
                Works in Positive &amp; Negative prompts with unlimited length. Use <code className="text-[var(--text-primary)]">word+</code>, <code className="text-[var(--text-primary)]">(phrase)++</code>, <code className="text-[var(--text-primary)]">(phrase)1.3</code> <em>(no colon — avoid A1111 colons)</em>, or <code className="text-[var(--text-primary)]">word-</code>. Full-prompt blend: <code className="text-[var(--text-primary)]">(&quot;prompt A&quot;, &quot;prompt B&quot;).blend(0.7, 0.3)</code> (must wrap entire prompt).
              </div>
              <div>
                <strong className="text-amber-400">Flux, Anima &amp; Img2Img / Inpaint:</strong> Compel is skipped on Flux/Anima (native T5/Qwen) and Img2Img/Inpaint on Colab/Kaggle — write plain descriptive language there.
              </div>
              <div>
                <strong className="text-sky-400">Local A1111 / Forge Server Only:</strong> Use colon syntax <code className="text-[var(--text-primary)]">(word:1.3)</code>, <code className="text-[var(--text-primary)]">((word))</code>, or <code className="text-[var(--text-primary)]">[word]</code>.
              </div>
            </div>
          </div>
        )}

        <div className="relative">
          <textarea
            ref={textareaRef}
            spellCheck={false}
            value={prompt}
            onInput={e => setPrompt(e.target.value)}
            onChange={e => setPrompt(e.target.value)}
            onBlur={e => setPrompt(e.target.value)}
            placeholder={t('promptEditor.placeholder', "Describe what you want to create...")}
            rows={4}
            className="w-full bg-[var(--surface-0)] border-2 border-[var(--border-subtle)] rounded-2xl p-4 text-[13px] leading-relaxed text-[var(--text-primary)] placeholder-slate-500 focus:outline-none focus:ring-3 focus:ring-inset focus:ring-[var(--accent)]/50 focus:ring-offset-2 focus:ring-offset-[var(--surface-0)] focus:border-[var(--accent)] transition-all resize-none shadow-inner"
            style={{ paddingRight: '44px', outline: 'none' }}
          />
          <button
            onClick={handleEnhance}
            disabled={!prompt.trim()}
            className="absolute right-3 bottom-3 p-2 rounded-xl cursor-pointer transition-all disabled:opacity-30 bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 hover:scale-105"
            title={t('promptEditor.enhance', 'Enhance prompt')}
          >
            <Wand2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      {/* Image to Prompt Modal */}
      <ImageToPromptModal 
        isOpen={isPromptModalOpen} 
        onClose={() => setIsPromptModalOpen(false)} 
        onUsePrompt={handleUseGeneratedPrompt} 
      />

      {/* Quick Tags — Both Modes */}
      {!hideQuickTags && (
        <div>
          <label className="flex items-center gap-1 text-[11px] font-medium mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
            <Lightbulb className="w-3 h-3" />
            {t('promptEditor.quickTags', 'Quick Tags')}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TAGS.map(tag => (
              <button
                key={tag}
                onClick={() => handleAppendTag(tag)}
                className="px-3 py-1.5 bg-[var(--surface-3)] hover:bg-[var(--surface-4)] hover:text-[var(--accent)] border border-[var(--border-subtle)] rounded-full text-[11px] text-[var(--text-secondary)] transition-all duration-300 hover:scale-105 cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Negative Prompt */}
      <div>
          <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
            {t('viewer.negativePrompt', 'Negative Prompt')}
          </label>
          <textarea
            spellCheck={false}
            value={negativePrompt}
            onChange={e => setNegativePrompt(e.target.value)}
            placeholder={t('promptEditor.negativePlaceholder', "Things to avoid in the generation...")}
            rows={2}
            className="w-full bg-[var(--surface-0)] border-2 border-[var(--border-subtle)] rounded-xl p-3 text-[12px] text-[var(--text-primary)] placeholder-slate-600 focus:outline-none focus:ring-3 focus:ring-inset focus:ring-red-500/30 focus:ring-offset-2 focus:ring-offset-[var(--surface-0)] focus:border-red-500/50 transition-all resize-none shadow-inner"
            style={{ outline: 'none' }}
          />
        </div>
    </div>
  );
}
