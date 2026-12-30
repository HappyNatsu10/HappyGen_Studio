import React from 'react';
import { Wand2, Lightbulb, SlidersHorizontal, X, Camera, Sparkles, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ImageToPromptModal from './ImageToPromptModal';
import { convertPromptToRealistic, convertPromptToAnime } from '../../utils/promptStyleConverter';

const QUICK_TAGS = [
  '1girl', 'solo', 'masterpiece', 'best quality', 'detailed eyes',
  'long hair', 'smile', 'outdoors', 'night sky',
  'school uniform', 'fantasy armor', 'dynamic pose', 'close-up portrait',
];

const WEIGHT_SNIPPETS = [
  { label: '+', desc: 'More', wrap: (s) => s.includes(' ') ? `(${s})+` : `${s}+`, sample: '(cinematic lighting)+' },
  { label: '++', desc: 'Much more', wrap: (s) => s.includes(' ') ? `(${s})++` : `${s}++`, sample: '(detailed eyes)++' },
  { label: '1.3', desc: 'Exact', wrap: (s) => `(${s})1.3`, sample: '(golden hour)1.3' },
  { label: '-', desc: 'Less', wrap: (s) => s.includes(' ') ? `(${s})-` : `${s}-`, sample: '(crowd)-' },
];

const findMatchingParenEnd = (str) => {
  if (!str.startsWith('(')) return -1;
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '(') depth++;
    else if (str[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
};

// Strip existing Compel or A1111 outer weight wrappers so clicking another weight replaces instead of stacking
const unwrapWeight = (raw) => {
  let text = raw.trim();
  let prev;
  do {
    prev = text;
    const closeIdx = findMatchingParenEnd(text);
    if (closeIdx !== -1) {
      const inner = text.slice(1, closeIdx);
      const suffix = text.slice(closeIdx + 1);
      if (/^(?:[+-]+|\d+(?:\.\d+)?)$/.test(suffix)) {
        text = inner.trim();
        continue;
      }
      if (suffix === '' && /:\d+(?:\.\d+)?$/.test(inner)) {
        text = inner.replace(/:\d+(?:\.\d+)?$/, '').trim();
        continue;
      }
    }
    if (/^[^\s(),]+[+-]+$/.test(text)) {
      text = text.replace(/[+-]+$/, '');
    }
  } while (text !== prev);
  return text;
};

export default function PromptEditor({
  prompt,
  setPrompt,
  negativePrompt,
  setNegativePrompt,
  baseModel = null,
  onEnhance,
  hideQuickTags,
  isBasicMode = false,
}) {
  const { t } = useTranslation();
  const [isPromptModalOpen, setIsPromptModalOpen] = React.useState(false);
  const [showWeightGuide, setShowWeightGuide] = React.useState(false);
  const [previousPrompts, setPreviousPrompts] = React.useState(null);
  const [convertNotice, setConvertNotice] = React.useState('');
  const noticeTimerRef = React.useRef(null);
  const textareaRef = React.useRef(null);

  const triggerConvert = (mode) => {
    if (!prompt.trim()) return;
    setPreviousPrompts({ prompt, negativePrompt });
    const converted =
      mode === 'realistic'
        ? convertPromptToRealistic(prompt, negativePrompt)
        : convertPromptToAnime(prompt, negativePrompt, { baseModel });
    setPrompt(converted.prompt);
    if (setNegativePrompt) {
      setNegativePrompt(converted.negativePrompt);
    }
    setConvertNotice(mode === 'realistic' ? 'Converted to Realistic' : 'Converted to Anime');
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setConvertNotice(''), 2500);
  };

  const handleUndoConvert = () => {
    if (!previousPrompts) return;
    setPrompt(previousPrompts.prompt);
    if (setNegativePrompt) {
      setNegativePrompt(previousPrompts.negativePrompt);
    }
    setPreviousPrompts(null);
    setConvertNotice('Restored original prompt');
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setConvertNotice(''), 2000);
  };

  const handleApplyWeight = (snippet) => {
    const el = textareaRef.current;
    if (el && el.selectionStart !== el.selectionEnd) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const rawSelected = prompt.slice(start, end);
      const leadingSpace = rawSelected.match(/^\s*/)[0];
      const trailingSpace = rawSelected.match(/\s*$/)[0];
      const trimmed = rawSelected.trim();
      if (trimmed) {
        const clean = unwrapWeight(trimmed);
        const candidate = snippet.wrap(clean);
        // Clicking the same weight again toggles it back to plain text
        const result = trimmed === candidate ? clean : candidate;
        const next = prompt.slice(0, start) + leadingSpace + result + trailingSpace + prompt.slice(end);
        const selStart = start + leadingSpace.length;
        setPrompt(next);
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(selStart, selStart + result.length);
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
              {isBasicMode ? t('basicMode.describeImage', 'Describe Your Image') : t('viewer.prompt', 'Prompt')}
            </label>
            <button
              type="button"
              onClick={() => setIsPromptModalOpen(true)}
              className="text-[10px] font-medium px-2 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer"
              style={{
                background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                color: 'var(--accent)',
              }}
            >
              <Lightbulb className="w-3 h-3" />
              {isBasicMode ? t('basicMode.fromPhoto', 'From Photo') : t('viewer.imageToPrompt', 'Image To Prompt')}
            </button>
            {!isBasicMode && (
              <>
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
                <button
                  type="button"
                  onClick={() => triggerConvert('realistic')}
                  disabled={!prompt.trim()}
                  className="text-[10px] font-medium px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1 cursor-pointer"
                  title="Convert prompt & negative prompt for Realistic / Photography models"
                >
                  <Camera className="w-3 h-3" />
                  {t('promptEditor.toRealistic', 'To Realistic')}
                </button>
                <button
                  type="button"
                  onClick={() => triggerConvert('anime')}
                  disabled={!prompt.trim()}
                  className="text-[10px] font-medium px-2 py-1 rounded bg-pink-500/10 text-pink-400 hover:bg-pink-500/20 hover:text-pink-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1 cursor-pointer"
                  title="Convert prompt & negative prompt for Anime / Illustrious / Pony models"
                >
                  <Sparkles className="w-3 h-3" />
                  {t('promptEditor.toAnime', 'To Anime')}
                </button>
                {previousPrompts && (
                  <button
                    type="button"
                    onClick={handleUndoConvert}
                    className="text-[10px] font-medium px-2 py-1 rounded bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 transition-colors flex items-center gap-1 cursor-pointer"
                    title="Undo last style conversion"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {t('common.undo', 'Undo')}
                  </button>
                )}
              </>
            )}
          </div>
          <span className="text-[10px] font-mono shrink-0" style={{ color: 'var(--text-tertiary)' }}>
            {convertNotice ? (
              <span className="text-emerald-400 font-sans font-medium">{convertNotice}</span>
            ) : (
              <>{prompt.length} {t('promptEditor.chars', 'chars')}</>
            )}
          </span>
        </div>

        {/* Compact Prompt Weight Helper */}
        {showWeightGuide && (
          <div className="mb-2.5 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[11px] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text-primary)]">
                {t('promptEditor.weightGuideTitle', 'Prompt Weights')}
              </span>
              <button
                type="button"
                onClick={() => setShowWeightGuide(false)}
                className="p-0.5 rounded text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Close weight guide"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Wrap Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {WEIGHT_SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handleApplyWeight(s)}
                  title={`Highlight text first, or click to insert ${s.sample}`}
                  className="px-2.5 py-1 rounded-lg bg-[var(--surface-0)] hover:bg-indigo-500/15 border border-[var(--border-subtle)] hover:border-indigo-400/40 text-[11px] transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <span className="font-mono font-bold text-indigo-400">{s.label}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{s.desc}</span>
                </button>
              ))}
            </div>

            {/* Minimal 3-Row Examples */}
            <div className="grid grid-cols-1 gap-1 pt-1.5 border-t border-[var(--border-subtle)] text-[10px] font-mono">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-primary)]">eyes+ &nbsp; (blue eyes)++</span>
                <span className="font-sans text-emerald-400">Stronger</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-primary)]">crowd- &nbsp; (blur)0.6</span>
                <span className="font-sans text-amber-400">Softer</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-primary)]">(golden hour)1.3</span>
                <span className="font-sans text-indigo-400">Exact (no colon)</span>
              </div>
            </div>

            <div className="text-[10px] leading-snug" style={{ color: 'var(--text-tertiary)' }}>
              Highlight words below and click a button to wrap them. Best kept between <strong>0.6–1.4</strong> (SDXL / Pony / SD 1.5 Text-to-Image).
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

      {/* Quick Tags — Hidden in Basic Mode */}
      {!hideQuickTags && !isBasicMode && (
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
            {isBasicMode ? t('basicMode.thingsToAvoid', 'Things to Avoid (Optional)') : t('viewer.negativePrompt', 'Negative Prompt')}
          </label>
          <textarea
            spellCheck={false}
            value={negativePrompt}
            onChange={e => setNegativePrompt(e.target.value)}
            placeholder={isBasicMode ? t('basicMode.thingsToAvoidPlaceholder', 'Optional — e.g. glasses, hats, dark background...') : t('promptEditor.negativePlaceholder', "Things to avoid in the generation...")}
            rows={2}
            className="w-full bg-[var(--surface-0)] border-2 border-[var(--border-subtle)] rounded-xl p-3 text-[12px] text-[var(--text-primary)] placeholder-slate-600 focus:outline-none focus:ring-3 focus:ring-inset focus:ring-red-500/30 focus:ring-offset-2 focus:ring-offset-[var(--surface-0)] focus:border-red-500/50 transition-all resize-none shadow-inner"
            style={{ outline: 'none' }}
          />
        </div>
    </div>
  );
}
