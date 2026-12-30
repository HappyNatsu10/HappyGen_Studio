import React from 'react';
import {
  Camera,
  Sparkles,
  Palette,
  Box,
  Check,
  Wand2,
  ShieldCheck,
  ScanFace,
  RectangleVertical,
  Square,
  RectangleHorizontal,
} from 'lucide-react';
import {
  BASIC_MODE_CATEGORIES,
  BASIC_ASPECT_RATIOS,
  getBasicCategory,
  getBasicModel,
} from '../../data/basicModeCatalog';

const CATEGORY_ICONS = {
  realistic: Camera,
  anime: Sparkles,
  cartoon: Palette,
  '3d': Box,
};

const CATEGORY_ACCENT = {
  realistic: {
    pill: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    ring: 'border-emerald-500 ring-2 ring-emerald-500/25',
    badge: 'bg-emerald-500 text-white',
  },
  anime: {
    pill: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
    ring: 'border-pink-500 ring-2 ring-pink-500/25',
    badge: 'bg-pink-500 text-white',
  },
  cartoon: {
    pill: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    ring: 'border-amber-500 ring-2 ring-amber-500/25',
    badge: 'bg-amber-500 text-white',
  },
  '3d': {
    pill: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    ring: 'border-sky-500 ring-2 ring-sky-500/25',
    badge: 'bg-sky-500 text-white',
  },
};

const SHAPE_ICONS = {
  portrait: RectangleVertical,
  square: Square,
  landscape: RectangleHorizontal,
};

export default function BasicModeControls({
  categoryId,
  onSelectCategory,
  modelId,
  onSelectModel,
  styleId,
  onSelectStyle,
  aspectId,
  onSelectAspect,
  autoFaceFix,
  setAutoFaceFix,
}) {
  const activeCategory = getBasicCategory(categoryId);
  const activeModel = getBasicModel(activeCategory.id, modelId);
  const accent = CATEGORY_ACCENT[activeCategory.id] || CATEGORY_ACCENT.realistic;

  const handleCategoryClick = (cat) => {
    onSelectCategory(cat.id);
    if (cat.models[0]) {
      onSelectModel(cat.models[0].id);
    }
    onSelectStyle(null);
  };

  return (
    <div className="space-y-5">
      {/* Step 1: Category + 5 Curated Looks */}
      <div id="tour-basic-look-picker" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              1. Pick a Category &amp; Look
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              {activeCategory.subtitle}
            </p>
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
            Basic Mode
          </span>
        </div>

        {/* 4 Category Tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl border" style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}>
          {BASIC_MODE_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id] || Sparkles;
            const isActive = cat.id === activeCategory.id;
            const catAccent = CATEGORY_ACCENT[cat.id] || CATEGORY_ACCENT.realistic;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className={`flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                  isActive
                    ? catAccent.pill
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* 5 Curated Models Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {activeCategory.models.map((m) => {
            const isSelected = activeModel?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectModel(m.id)}
                className={`group relative text-left rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                  isSelected
                    ? `${accent.ring} bg-[var(--surface-2)]`
                    : 'border-[var(--border-subtle)] bg-[var(--surface-0)] hover:border-[var(--accent)]/40'
                }`}
              >
                <div className="relative w-full aspect-[4/3] overflow-hidden" style={{ background: 'var(--surface-2)' }}>
                  <img
                    src={m.thumbnailUrl}
                    alt={m.label}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  {isSelected && (
                    <span className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow ${accent.badge}`}>
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                  <div className="absolute bottom-1.5 left-2 right-2">
                    <div className="text-[11px] font-bold text-white leading-tight truncate drop-shadow">
                      {m.label}
                    </div>
                  </div>
                </div>
                <div className="px-2 py-1.5">
                  <p className="text-[10px] leading-snug line-clamp-2" style={{ color: 'var(--text-tertiary)' }}>
                    {m.tagline}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Optional Style Picker (appears once a look is selected — 0 or 1 style max) */}
      {activeModel && (
        <div
          id="tour-basic-style-picker"
          className="space-y-2.5 pt-3 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <Wand2 className="w-3.5 h-3.5 text-purple-400" />
                2. Choose a Style
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                Optional — pick 1 style matched to <strong>{activeModel.label}</strong>, or keep it Natural.
              </p>
            </div>
            {styleId && (
              <button
                type="button"
                onClick={() => onSelectStyle(null)}
                className="text-[11px] font-medium text-purple-400 hover:text-purple-300 cursor-pointer shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {/* Natural / No Style Card */}
            <button
              type="button"
              onClick={() => onSelectStyle(null)}
              className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between min-h-[76px] ${
                !styleId
                  ? 'border-purple-500 bg-purple-500/12 ring-2 ring-purple-500/20'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-0)] hover:border-purple-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Natural
                </span>
                {!styleId && (
                  <span className="w-4 h-4 rounded-full bg-purple-500 text-white flex items-center justify-center">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <p className="text-[10px] leading-snug mt-1" style={{ color: 'var(--text-tertiary)' }}>
                Pure {activeModel.label} look with no extra style
              </p>
            </button>

            {/* 5 Compatible Curated Styles */}
            {activeCategory.styles.map((st) => {
              const isSelected = styleId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStyle(isSelected ? null : st.id)}
                  className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                    isSelected
                      ? 'border-purple-500 bg-purple-500/12 ring-2 ring-purple-500/20'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-0)] hover:border-purple-500/40'
                  }`}
                >
                  <div className="flex items-center gap-2 p-2">
                    <img
                      src={st.thumbnailUrl}
                      alt={st.label}
                      loading="lazy"
                      className="w-9 h-9 rounded-lg object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {st.label}
                        </span>
                        {isSelected && (
                          <span className="w-4 h-4 rounded-full bg-purple-500 text-white flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-[9.5px] leading-tight line-clamp-2 mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                        {st.tagline}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 3: Image Shape (3 Standard Ratios) + Optional Face Fix */}
      <div
        id="tour-basic-shape-picker"
        className="space-y-3 pt-3 border-t"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <h3 className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            3. Image Shape
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Choose Portrait, Square, or Landscape — crisp HD sharpness is tuned automatically.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {BASIC_ASPECT_RATIOS.map((shape) => {
            const Icon = SHAPE_ICONS[shape.id] || Square;
            const isSelected = (aspectId || 'portrait') === shape.id;
            return (
              <button
                key={shape.id}
                type="button"
                onClick={() => onSelectAspect(shape.id)}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-0)] text-[var(--text-secondary)] hover:border-[var(--accent)]/40'
                }`}
              >
                <Icon className={`w-5 h-5 ${isSelected ? 'text-[var(--accent)]' : 'opacity-70'}`} />
                <span className="text-[12px] font-semibold leading-none">{shape.label}</span>
                <span className="text-[10px] font-mono opacity-65">{shape.ratio}</span>
              </button>
            );
          })}
        </div>

        {/* Auto HD Quality Info Pill */}
        <div
          className="px-3 py-2 rounded-xl border flex items-center gap-2 text-[11px]"
          style={{
            background: 'var(--surface-0)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>HD Quality Boost</strong> &amp; anti-distortion settings are locked on automatically.
          </span>
        </div>

        {/* Optional Auto Face Fix Toggle */}
        <div
          className="p-3 rounded-xl border flex items-center justify-between gap-3"
          style={{
            background: 'var(--surface-0)',
            borderColor: autoFaceFix ? 'rgba(168,85,247,0.45)' : 'var(--border-subtle)',
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <ScanFace className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Auto Face Fix <span className="text-[10px] font-normal opacity-60">(Optional)</span>
              </div>
              <p className="text-[10.5px] leading-snug mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                Best for full-body shots where faces are small. Leave OFF for close-ups to avoid distortion.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAutoFaceFix(!autoFaceFix)}
            aria-label="Toggle Auto Face Fix"
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              autoFaceFix ? 'bg-purple-600' : ''
            }`}
            style={{ background: autoFaceFix ? undefined : 'var(--surface-4)' }}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                autoFaceFix ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
