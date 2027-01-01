import React from 'react';
import { useTranslation } from 'react-i18next';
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
  Zap,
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
  speedMode = 'fast',
  onSelectSpeedMode,
  batchCount,
  setBatchCount,
  autoFaceFix,
  setAutoFaceFix,
}) {
  const { t } = useTranslation();
  const activeCategory = getBasicCategory(categoryId);
  const activeModel = getBasicModel(activeCategory.id, modelId);

  const getCategoryLabel = (cat) => {
    if (cat.id === 'realistic') return t('basicMode.cat.realistic', 'Realistic');
    if (cat.id === 'anime') return t('basicMode.cat.anime', 'Anime');
    if (cat.id === 'cartoon') return t('basicMode.cat.cartoon', 'Cartoon');
    if (cat.id === '3d') return t('basicMode.cat.3d', '3D');
    return cat.label;
  };

  const getCategorySubtitle = (cat) => {
    if (cat.id === 'realistic') return t('basicMode.catDesc.realistic', 'True-to-life photos & portraits');
    if (cat.id === 'anime') return t('basicMode.catDesc.anime', 'Crisp anime, manga & illustrations');
    if (cat.id === 'cartoon') return t('basicMode.catDesc.cartoon', '2D cartoons, comics & storybooks');
    if (cat.id === '3d') return t('basicMode.catDesc.3d', 'Pixar-style 3D, CGI & stylized renders');
    return cat.subtitle;
  };

  const getShapeLabel = (shape) => {
    if (shape.id === 'portrait') return t('generate.portrait', 'Portrait');
    if (shape.id === 'square') return t('generate.square', 'Square');
    if (shape.id === 'landscape') return t('generate.landscape', 'Landscape');
    return shape.label;
  };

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
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {t('basicMode.step1Title', '1. Pick a Category & Look')}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              {getCategorySubtitle(activeCategory)}
            </p>
          </div>
          <span
            className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0"
            style={{
              background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
              borderColor: 'color-mix(in srgb, var(--accent) 32%, transparent)',
              color: 'var(--accent)',
            }}
          >
            {t('basicMode.badge', 'Basic Mode')}
          </span>
        </div>

        {/* 4 Category Tabs */}
        <div
          className="grid grid-cols-4 gap-1.5 p-1 rounded-xl border"
          style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
        >
          {BASIC_MODE_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id] || Sparkles;
            const isActive = cat.id === activeCategory.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className="flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer"
                style={
                  isActive
                    ? {
                        background: 'var(--accent)',
                        borderColor: 'var(--accent)',
                        color: '#ffffff',
                        boxShadow: '0 2px 10px -2px color-mix(in srgb, var(--accent) 55%, transparent)',
                      }
                    : {
                        background: 'transparent',
                        borderColor: 'transparent',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{getCategoryLabel(cat)}</span>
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
                className="group relative text-left rounded-xl overflow-hidden border-2 transition-all cursor-pointer flex flex-col"
                style={{
                  background: isSelected ? 'var(--surface-2)' : 'var(--surface-0)',
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                  boxShadow: isSelected
                    ? '0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent)'
                    : 'none',
                }}
              >
                <div className="relative w-full aspect-[4/3] overflow-hidden" style={{ background: 'var(--surface-2)' }}>
                  <img
                    src={m.thumbnailUrl}
                    alt={m.label}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                  {isSelected && (
                    <span
                      className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow text-white"
                      style={{ background: 'var(--accent)' }}
                    >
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
                  <p className="text-[10px] leading-snug line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                    {t(`basicMode.modelTagline.${m.id}`, m.tagline)}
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
                <Wand2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                {t('basicMode.step2Title', '2. Choose a Style')}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                {t('basicMode.step2Subtitle', 'Optional — pick 1 matching style, or keep it Natural.')}
              </p>
            </div>
            {styleId && (
              <button
                type="button"
                onClick={() => onSelectStyle(null)}
                className="text-[11px] font-semibold cursor-pointer shrink-0 hover:opacity-80 transition-opacity"
                style={{ color: 'var(--accent)' }}
              >
                {t('basicMode.clearStyle', 'Clear')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {/* Natural / No Style Card */}
            <button
              type="button"
              onClick={() => onSelectStyle(null)}
              className="text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between min-h-[76px]"
              style={{
                background: !styleId
                  ? 'color-mix(in srgb, var(--accent) 10%, var(--surface-0))'
                  : 'var(--surface-0)',
                borderColor: !styleId ? 'var(--accent)' : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {t('basicMode.styleNatural', 'Natural')}
                </span>
                {!styleId && (
                  <span
                    className="w-4 h-4 rounded-full text-white flex items-center justify-center"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <p className="text-[10px] leading-snug mt-1" style={{ color: 'var(--text-secondary)' }}>
                {t('basicMode.styleNaturalDesc', 'Clean default look with no extra style')}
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
                  className="group text-left rounded-xl overflow-hidden border-2 transition-all cursor-pointer flex flex-col"
                  style={{
                    background: isSelected
                      ? 'color-mix(in srgb, var(--accent) 10%, var(--surface-0))'
                      : 'var(--surface-0)',
                    borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-2 p-2">
                    <img
                      src={st.thumbnailUrl}
                      alt={st.label}
                      loading="lazy"
                      className="w-9 h-9 rounded-lg object-cover shrink-0 border"
                      style={{ borderColor: 'var(--border-default)' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {t(`basicMode.styleLabel.${st.id}`, st.label)}
                        </span>
                        {isSelected && (
                          <span
                            className="w-4 h-4 rounded-full text-white flex items-center justify-center shrink-0"
                            style={{ background: 'var(--accent)' }}
                          >
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-[9.5px] leading-tight line-clamp-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {t(`basicMode.styleTagline.${st.id}`, st.tagline)}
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
            {t('basicMode.step3Title', '3. Image Shape')}
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            {t('basicMode.step3Subtitle', 'Choose Portrait, Square, or Landscape — crisp HD sharpness is tuned automatically.')}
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
                className="p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer flex flex-col items-center gap-1"
                style={{
                  background: isSelected
                    ? 'color-mix(in srgb, var(--accent) 12%, var(--surface-0))'
                    : 'var(--surface-0)',
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                  color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-5 h-5" style={{ color: isSelected ? 'var(--accent)' : 'var(--text-tertiary)' }} />
                <span className="text-[12px] font-semibold leading-none">{getShapeLabel(shape)}</span>
                <span className="text-[10px] font-mono" style={{ color: 'var(--text-tertiary)' }}>{shape.ratio}</span>
              </button>
            );
          })}
        </div>

        {/* Generation Speed (Fast DMD2 vs High Quality) */}
        <div
          className="p-3 rounded-xl border space-y-2"
          style={{
            background: 'var(--surface-0)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t('basicMode.speedTitle', 'Generation Speed')}
              </div>
              <p className="text-[10.5px] leading-snug" style={{ color: 'var(--text-tertiary)' }}>
                {speedMode === 'fast'
                  ? t('basicMode.speedFastHint', '~3× faster HD generation with DMD2 Speed Boost')
                  : t('basicMode.speedQualityHint', 'Full 26–28 step rendering for maximum fine detail')}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              {
                id: 'fast',
                label: t('basicMode.speedFast', 'Fast'),
                sub: t('basicMode.speedFastSub', '~3× faster'),
                icon: Zap,
              },
              {
                id: 'quality',
                label: t('basicMode.speedQuality', 'High Quality'),
                sub: t('basicMode.speedQualitySub', 'Max detail'),
                icon: Sparkles,
              },
            ].map((opt) => {
              const Icon = opt.icon;
              const isSelected = (speedMode || 'fast') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectSpeedMode?.(opt.id)}
                  className="px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer flex items-center gap-2"
                  style={
                    isSelected
                      ? {
                          background: 'color-mix(in srgb, var(--accent) 14%, var(--surface-1))',
                          borderColor: 'var(--accent)',
                          color: 'var(--text-primary)',
                        }
                      : {
                          background: 'var(--surface-1)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: isSelected ? 'var(--accent)' : 'var(--text-tertiary)' }}
                  />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold leading-tight truncate">{opt.label}</div>
                    <div className="text-[10px] leading-tight truncate" style={{ color: 'var(--text-tertiary)' }}>
                      {opt.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Number of Images (Batch Count) */}
        <div
          className="p-3 rounded-xl border space-y-2"
          style={{
            background: 'var(--surface-0)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t('basicMode.imageCount', 'Number of Images')}
              </div>
              <p className="text-[10.5px] leading-snug" style={{ color: 'var(--text-tertiary)' }}>
                {t('basicMode.imageCountHint', 'How many variations to generate at once')}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg border shrink-0" style={{ background: 'var(--surface-1)', borderColor: 'var(--border-default)' }}>
              {[1, 2, 3, 4].map((num) => {
                const active = Number(batchCount || 1) === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setBatchCount(num)}
                    className="w-7 h-7 rounded-md text-[12px] font-bold transition-all cursor-pointer flex items-center justify-center"
                    style={
                      active
                        ? { background: 'var(--accent)', color: '#ffffff' }
                        : { background: 'transparent', color: 'var(--text-secondary)' }
                    }
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>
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
          <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--success)' }} />
          <span>
            {t('basicMode.hdQualityAuto', 'HD Quality Boost & anti-distortion settings are locked on automatically.')}
          </span>
        </div>

        {/* Optional Auto Face Fix Toggle */}
        <div
          className="p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors"
          style={{
            background: 'var(--surface-0)',
            borderColor: autoFaceFix ? 'var(--accent)' : 'var(--border-subtle)',
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <ScanFace className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <div className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t('basicMode.autoFaceFixLabel', 'Auto Face Fix (Optional)')}
              </div>
              <p className="text-[10.5px] leading-snug mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                {t('basicMode.autoFaceFixHint', 'Best for full-body shots where faces are small. Leave OFF for close-ups to avoid distortion.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAutoFaceFix(!autoFaceFix)}
            aria-label={t('basicMode.autoFaceFixLabel', 'Auto Face Fix (Optional)')}
            className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
            style={{ background: autoFaceFix ? 'var(--accent)' : 'var(--surface-4)' }}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                autoFaceFix ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
