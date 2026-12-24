import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  ChevronDown,
  Plus,
  Trash2,
  SlidersHorizontal,
  AlertTriangle,
  Move,
  Sparkles,
} from 'lucide-react';

export const REGION_COLORS = [
  { hex: '#6366f1', bg: 'rgba(99, 102, 241, 0.22)', border: 'rgba(99, 102, 241, 0.75)', label: 'Indigo' },
  { hex: '#ec4899', bg: 'rgba(236, 72, 153, 0.22)', border: 'rgba(236, 72, 153, 0.75)', label: 'Pink' },
  { hex: '#10b981', bg: 'rgba(16, 185, 129, 0.22)', border: 'rgba(16, 185, 129, 0.75)', label: 'Emerald' },
  { hex: '#f59e0b', bg: 'rgba(245, 158, 11, 0.22)', border: 'rgba(245, 158, 11, 0.75)', label: 'Amber' },
  { hex: '#06b6d4', bg: 'rgba(6, 182, 212, 0.22)', border: 'rgba(6, 182, 212, 0.75)', label: 'Cyan' },
  { hex: '#a855f7', bg: 'rgba(168, 85, 247, 0.22)', border: 'rgba(168, 85, 247, 0.75)', label: 'Purple' },
];

export const LAYOUT_TEMPLATES = [
  {
    id: '2-side',
    label: '2 Side-by-Side',
    boxes: [
      { x: 0.0, y: 0.0, w: 0.5, h: 1.0 },
      { x: 0.5, y: 0.0, w: 0.5, h: 1.0 },
    ],
  },
  {
    id: '3-trio',
    label: '3 Trio',
    boxes: [
      { x: 0.0, y: 0.0, w: 0.33, h: 1.0 },
      { x: 0.33, y: 0.0, w: 0.34, h: 1.0 },
      { x: 0.67, y: 0.0, w: 0.33, h: 1.0 },
    ],
  },
  {
    id: '4-squad',
    label: '4 Squad',
    boxes: [
      { x: 0.0, y: 0.0, w: 0.25, h: 1.0 },
      { x: 0.25, y: 0.0, w: 0.25, h: 1.0 },
      { x: 0.5, y: 0.0, w: 0.25, h: 1.0 },
      { x: 0.75, y: 0.0, w: 0.25, h: 1.0 },
    ],
  },
  {
    id: '5-lineup',
    label: '5 Lineup',
    boxes: [
      { x: 0.0, y: 0.0, w: 0.2, h: 1.0 },
      { x: 0.2, y: 0.0, w: 0.2, h: 1.0 },
      { x: 0.4, y: 0.0, w: 0.2, h: 1.0 },
      { x: 0.6, y: 0.0, w: 0.2, h: 1.0 },
      { x: 0.8, y: 0.0, w: 0.2, h: 1.0 },
    ],
  },
  {
    id: '2-stacked',
    label: 'Top / Bottom',
    boxes: [
      { x: 0.0, y: 0.0, w: 1.0, h: 0.5 },
      { x: 0.0, y: 0.5, w: 1.0, h: 0.5 },
    ],
  },
];

export const createDefaultRegions = () => [
  { id: 'char-1', label: 'Character 1', prompt: '', x: 0.0, y: 0.0, w: 0.5, h: 1.0, weight: 1.0, feather: 0.06 },
  { id: 'char-2', label: 'Character 2', prompt: '', x: 0.5, y: 0.0, w: 0.5, h: 1.0, weight: 1.0, feather: 0.06 },
];

const DEFAULT_LABEL_RE = /^Character\s+\d+$/i;
const normalizeRegionLabels = (list) =>
  list.map((r, idx) => {
    const raw = (r?.label || '').trim();
    const label = !raw || DEFAULT_LABEL_RE.test(raw) ? `Character ${idx + 1}` : raw;
    return { ...r, label };
  });

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
const round2 = (val) => Math.round(val * 100) / 100;

export default function MultiCharacterPanel({
  itemVariants,
  enabled,
  setEnabled,
  regions,
  setRegions,
  baseRatio,
  setBaseRatio,
  width = 1216,
  height = 832,
  baseModel,
}) {
  const [activeId, setActiveId] = useState(regions?.[0]?.id || 'char-1');
  const [expandedBoxId, setExpandedBoxId] = useState(null);
  const canvasRef = useRef(null);
  const dragRef = useRef(null);

  const safeRegions = Array.isArray(regions) && regions.length > 0 ? regions : createDefaultRegions();

  // Auto-repair stale/duplicate default labels (e.g. Character 2, 3, 4, 4, 5) saved in localStorage
  useEffect(() => {
    if (!Array.isArray(regions) || regions.length === 0) return;
    const needsFix = regions.some((r, idx) => {
      const raw = (r?.label || '').trim();
      return (!raw || DEFAULT_LABEL_RE.test(raw)) && raw !== `Character ${idx + 1}`;
    });
    if (needsFix) {
      setRegions(normalizeRegionLabels(regions));
    }
  }, [regions]);

  const arch = (baseModel?.version?.baseModel || baseModel?.baseModel || 'SDXL 1.0').toLowerCase();
  const modelName = (baseModel?.name || '').toLowerCase();
  const isUnsupportedArch =
    arch.includes('anima') ||
    arch.includes('flux') ||
    arch.includes('krea') ||
    arch.includes('moss') ||
    (modelName.includes('anima') && !modelName.includes('animagine')) ||
    modelName.includes('krea') ||
    modelName.includes('moss');

  const activeCount = safeRegions.filter((r) => (r.prompt || '').trim().length > 0).length;

  const applyTemplate = (tpl) => {
    const next = normalizeRegionLabels(
      tpl.boxes.map((box, idx) => {
        const existing = safeRegions[idx];
        return {
          id: existing?.id || `char-${idx + 1}-${Date.now()}`,
          label: existing?.label || `Character ${idx + 1}`,
          prompt: existing?.prompt || '',
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
          weight: existing?.weight ?? 1.0,
          feather: existing?.feather ?? 0.06,
        };
      })
    );
    setRegions(next);
    setActiveId(next[0]?.id || null);
  };

  const updateRegion = (id, patch) => {
    setRegions(safeRegions.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleAddCharacter = () => {
    if (safeRegions.length >= 6) return;
    const nextCount = safeRegions.length + 1;
    const colW = round2(1 / nextCount);
    const updated = safeRegions.map((r, i) => ({
      ...r,
      x: round2(i * colW),
      y: 0,
      w: round2(i === nextCount - 1 ? 1 - i * colW : colW),
      h: 1,
    }));
    const newId = `char-${Date.now()}`;
    updated.push({
      id: newId,
      label: `Character ${nextCount}`,
      prompt: '',
      x: round2((nextCount - 1) * colW),
      y: 0,
      w: round2(1 - (nextCount - 1) * colW),
      h: 1,
      weight: 1.0,
      feather: 0.06,
    });
    setRegions(normalizeRegionLabels(updated));
    setActiveId(newId);
  };

  const handleRemoveCharacter = (id) => {
    if (safeRegions.length <= 2) return;
    const remaining = normalizeRegionLabels(safeRegions.filter((r) => r.id !== id));
    setRegions(remaining);
    if (activeId === id) {
      setActiveId(remaining[0]?.id || null);
    }
  };

  // Interactive Pointer Drag (Move / Resize) on the visual zone map
  const startDrag = (e, region, mode) => {
    e.stopPropagation();
    if (!canvasRef.current) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setActiveId(region.id);
    const rect = canvasRef.current.getBoundingClientRect();
    dragRef.current = {
      id: region.id,
      mode, // 'move' | 'resize'
      startX: e.clientX,
      startY: e.clientY,
      rectW: Math.max(1, rect.width),
      rectH: Math.max(1, rect.height),
      origX: region.x,
      origY: region.y,
      origW: region.w,
      origH: region.h,
    };
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / d.rectW;
    const dy = (e.clientY - d.startY) / d.rectH;

    if (d.mode === 'move') {
      const nextX = round2(clamp(d.origX + dx, 0, 1 - d.origW));
      const nextY = round2(clamp(d.origY + dy, 0, 1 - d.origH));
      updateRegion(d.id, { x: nextX, y: nextY });
    } else if (d.mode === 'resize') {
      const nextW = round2(clamp(d.origW + dx, 0.12, 1 - d.origX));
      const nextH = round2(clamp(d.origH + dy, 0.18, 1 - d.origY));
      updateRegion(d.id, { w: nextW, h: nextH });
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const aspectVal = clamp((width || 1216) / Math.max(1, height || 832), 0.55, 2.2);

  return (
    <motion.div
      variants={itemVariants}
      className={`shrink-0 rounded-xl border transition-colors ${
        enabled
          ? 'bg-[var(--surface-0)] border-purple-500/40'
          : 'bg-[var(--surface-0)] border-[var(--border-subtle)]'
      }`}
    >
      {/* Collapsible Header Bar */}
      <div
        onClick={() => setEnabled(!enabled)}
        className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--surface-2)]/60 rounded-xl"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              e.stopPropagation();
              setEnabled(e.target.checked);
            }}
            className="w-4 h-4 rounded accent-purple-500 cursor-pointer shrink-0"
          />
          <Users className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          <span className="text-[12px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            Multi-Character Studio
          </span>
          <span
            className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full border shrink-0"
            style={{
              background: 'rgba(168, 85, 247, 0.14)',
              color: '#a855f7',
              borderColor: 'rgba(168, 85, 247, 0.3)',
            }}
          >
            Regional
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {enabled && (
            <span className="text-[10px] font-mono text-purple-400">
              {safeRegions.length} zones{activeCount > 0 ? ` • ${activeCount} set` : ''}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 transition-transform ${enabled ? 'rotate-180 text-purple-400' : ''}`}
            style={{ color: enabled ? undefined : 'var(--text-tertiary)' }}
          />
        </div>
      </div>

      {enabled && (
        <div className="px-3.5 pb-3.5 pt-2.5 space-y-3 border-t border-[var(--border-subtle)]">
          {/* Unsupported architecture warning */}
          {isUnsupportedArch && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-[11px] text-amber-400">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Regional Attention works on <strong>SDXL, Illustrious, NoobAI, Pony, and SD 1.5</strong> checkpoints.
                {' '}Models like Anima, Flux, Krea 2, and MOSS already understand multi-character descriptions in the main prompt.
              </span>
            </div>
          )}

          {/* Explainer */}
          <div className="flex items-start gap-2 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
            <span>
              Put the <strong style={{ color: 'var(--text-primary)' }}>shared scene, style &amp; background</strong> in the main prompt above, and describe each character below so colors and outfits never bleed together.
            </span>
          </div>

          {/* 1-Click Layout Templates */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                Layout Preset
              </span>
              <span className="text-[10px] flex items-center gap-1" style={{ color: 'var(--text-tertiary)' }}>
                <Move className="w-3 h-3" /> Drag boxes or corner handle
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LAYOUT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer bg-[var(--surface-1)] hover:bg-[var(--surface-2)] border-[var(--border-subtle)]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {tpl.label}
                </button>
              ))}
              {safeRegions.length < 6 && (
                <button
                  type="button"
                  onClick={handleAddCharacter}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium border border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Character
                </button>
              )}
            </div>
          </div>

          {/* Interactive Visual Zone Map */}
          <div className="flex justify-center">
            <div
              ref={canvasRef}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="relative w-full max-w-[380px] rounded-xl border overflow-hidden select-none touch-none"
              style={{
                aspectRatio: `${aspectVal}`,
                maxHeight: '200px',
                background:
                  'repeating-linear-gradient(45deg, var(--surface-1), var(--surface-1) 8px, var(--surface-2) 8px, var(--surface-2) 16px)',
                borderColor: 'var(--border-default, var(--border-subtle))',
              }}
            >
              {safeRegions.map((region, idx) => {
                const color = REGION_COLORS[idx % REGION_COLORS.length];
                const isActive = activeId === region.id;
                return (
                  <div
                    key={region.id}
                    onPointerDown={(e) => startDrag(e, region, 'move')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveId(region.id);
                    }}
                    className="absolute flex flex-col items-center justify-center p-1.5 cursor-grab active:cursor-grabbing transition-shadow"
                    style={{
                      left: `${region.x * 100}%`,
                      top: `${region.y * 100}%`,
                      width: `${region.w * 100}%`,
                      height: `${region.h * 100}%`,
                      background: color.bg,
                      border: `2px solid ${isActive ? color.hex : color.border}`,
                      zIndex: isActive ? 20 : 10 + idx,
                      boxShadow: isActive ? `inset 0 0 0 1px rgba(255,255,255,0.25)` : 'none',
                    }}
                  >
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-md text-white shadow-sm truncate max-w-full"
                      style={{ background: color.hex }}
                    >
                      {idx + 1}. {region.label || `Char ${idx + 1}`}
                    </span>
                    {region.prompt?.trim() && (
                      <span
                        className="text-[9px] text-center line-clamp-2 mt-1 px-1 rounded"
                        style={{
                          color: 'var(--text-primary)',
                          background: 'rgba(0,0,0,0.25)',
                          colorScheme: 'dark',
                        }}
                      >
                        {region.prompt.trim().slice(0, 48)}
                      </span>
                    )}

                    {/* Bottom-Right Resize Handle */}
                    <div
                      onPointerDown={(e) => startDrag(e, region, 'resize')}
                      className="absolute right-0 bottom-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5"
                      title="Drag to resize zone"
                    >
                      <span
                        className="w-2 h-2 rounded-xs block"
                        style={{ background: color.hex }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Character Prompt Cards */}
          <div className="space-y-2">
            {safeRegions.map((region, idx) => {
              const color = REGION_COLORS[idx % REGION_COLORS.length];
              const isActive = activeId === region.id;
              const isExpanded = expandedBoxId === region.id;

              return (
                <div
                  key={region.id}
                  onClick={() => setActiveId(region.id)}
                  className="rounded-xl border p-2.5 space-y-2 transition-colors"
                  style={{
                    background: 'var(--surface-1)',
                    borderColor: isActive ? color.hex : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className="w-5 h-5 rounded-md text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                        style={{ background: color.hex }}
                      >
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={region.label}
                        onChange={(e) => updateRegion(region.id, { label: e.target.value })}
                        placeholder={`Character ${idx + 1}`}
                        className="bg-transparent text-[12px] font-semibold focus:outline-none min-w-0 flex-1"
                        style={{ color: 'var(--text-primary)' }}
                      />
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono hidden sm:inline" style={{ color: 'var(--text-tertiary)' }}>
                        X:{Math.round(region.x * 100)}% W:{Math.round(region.w * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedBoxId(isExpanded ? null : region.id);
                        }}
                        className={`p-1 rounded-md text-[10px] border transition-colors cursor-pointer ${
                          isExpanded ? 'border-purple-500/40 bg-purple-500/15 text-purple-400' : 'border-transparent hover:bg-[var(--surface-2)]'
                        }`}
                        style={{ color: isExpanded ? undefined : 'var(--text-tertiary)' }}
                        title="Adjust zone coordinates & strength"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                      {safeRegions.length > 2 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCharacter(region.id);
                          }}
                          className="p-1 rounded-md hover:bg-rose-500/15 text-[var(--text-tertiary)] hover:text-rose-400 transition-colors cursor-pointer"
                          title="Remove character"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={region.prompt}
                    onChange={(e) => updateRegion(region.id, { prompt: e.target.value })}
                    placeholder={`Describe ${region.label || `Character ${idx + 1}`} (e.g. 1girl, long red hair, silver armor, smiling, hands on hips)...`}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-[12px] resize-none focus:outline-none"
                    style={{
                      background: 'var(--surface-0)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />

                  {isExpanded && (
                    <div
                      className="grid grid-cols-2 gap-2.5 pt-2 border-t text-[10px]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div>
                        <div className="flex justify-between mb-1">
                          <span style={{ color: 'var(--text-tertiary)' }}>Left (X)</span>
                          <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>{Math.round(region.x * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max={round2(Math.max(0, 1 - region.w))}
                          step="0.02"
                          value={region.x}
                          onChange={(e) => updateRegion(region.id, { x: parseFloat(e.target.value) })}
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span style={{ color: 'var(--text-tertiary)' }}>Width</span>
                          <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>{Math.round(region.w * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0.15"
                          max={round2(1 - region.x)}
                          step="0.02"
                          value={region.w}
                          onChange={(e) => updateRegion(region.id, { w: parseFloat(e.target.value) })}
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span style={{ color: 'var(--text-tertiary)' }}>Top (Y)</span>
                          <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>{Math.round(region.y * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max={round2(Math.max(0, 1 - region.h))}
                          step="0.02"
                          value={region.y}
                          onChange={(e) => updateRegion(region.id, { y: parseFloat(e.target.value) })}
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span style={{ color: 'var(--text-tertiary)' }}>Height</span>
                          <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>{Math.round(region.h * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0.2"
                          max={round2(1 - region.y)}
                          step="0.02"
                          value={region.h}
                          onChange={(e) => updateRegion(region.id, { h: parseFloat(e.target.value) })}
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span style={{ color: 'var(--text-tertiary)' }}>Prompt Strength</span>
                          <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>{(region.weight ?? 1.0).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min="0.4"
                          max="1.6"
                          step="0.05"
                          value={region.weight ?? 1.0}
                          onChange={(e) => updateRegion(region.id, { weight: parseFloat(e.target.value) })}
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span style={{ color: 'var(--text-tertiary)' }}>Edge Blend</span>
                          <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>{Math.round((region.feather ?? 0.1) * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0.02"
                          max="0.25"
                          step="0.01"
                          value={region.feather ?? 0.1}
                          onChange={(e) => updateRegion(region.id, { feather: parseFloat(e.target.value) })}
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Global Scene Blend Ratio */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                Scene &amp; Style Cohesion Blend
              </span>
              <span className="text-[11px] font-mono text-purple-400">
                {Math.round((baseRatio ?? 0.25) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.05"
              max="0.55"
              step="0.05"
              value={baseRatio ?? 0.25}
              onChange={(e) => setBaseRatio(parseFloat(e.target.value))}
              className="w-full accent-purple-500 cursor-pointer"
            />
            <div className="flex justify-between text-[9px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
              <span>Stricter separation</span>
              <span>Smoother shared lighting</span>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
