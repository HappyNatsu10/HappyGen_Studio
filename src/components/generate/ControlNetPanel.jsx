import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Upload, X, Eye, RefreshCw, AlertTriangle, Layers } from 'lucide-react';
import CustomSelect from '../common/CustomSelect';
import { preprocessControlNet } from '../../services/aiService';

const CONTROLNET_MODES = [
  { label: 'OpenPose (Character Pose & Hands)', value: 'openpose', short: 'OpenPose' },
  { label: 'Canny (Crisp Edges & Outlines)', value: 'canny', short: 'Canny' },
  { label: 'Depth (3D Layout & Camera Angle)', value: 'depth', short: 'Depth' },
  { label: 'Lineart (Anime / Sketch to Render)', value: 'lineart', short: 'Lineart' },
  { label: 'SoftEdge (Loose Composition Guide)', value: 'softedge', short: 'SoftEdge' },
  { label: 'Tile (Detail & Texture Refinement)', value: 'tile', short: 'Tile' },
];

export default function ControlNetPanel({
  itemVariants,
  enabled,
  setEnabled,
  mode,
  setMode,
  strength,
  setStrength,
  startStep,
  setStartStep,
  endStep,
  setEndStep,
  skipPreprocess,
  setSkipPreprocess,
  controlImage,
  setControlImage,
  fallbackSourceImage = null,
  previewImage,
  setPreviewImage,
  width,
  height,
  baseModel,
}) {
  const fileInputRef = useRef(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const effectiveImage = controlImage || fallbackSourceImage || null;
  const isUsingFallbackSource = !controlImage && Boolean(fallbackSourceImage);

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

  const activeModeLabel = CONTROLNET_MODES.find((m) => m.value === mode)?.short || 'OpenPose';

  const handleFileChange = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      setControlImage(reader.result);
      setPreviewImage(null);
      setPreviewError('');
    };
    reader.readAsDataURL(file);
  };

  const handlePreview = async () => {
    if (!effectiveImage || isPreviewing) return;
    setIsPreviewing(true);
    setPreviewError('');
    try {
      const out = await preprocessControlNet({
        image: effectiveImage,
        mode,
        width: width || 1024,
        height: height || 1024,
        baseModel,
      });
      setPreviewImage({ url: out, mode, source: effectiveImage });
    } catch (err) {
      const msg = err?.message || 'Failed to generate ControlNet preview.';
      if (msg.includes('404') || msg.toLowerCase().includes('not found')) {
        setPreviewError(
          'Your connected Colab/Kaggle server does not have the ControlNet endpoint yet (HTTP 404). ' +
          'It is still running the older v2.1.0 backend script from happygenstudio.online — deploy/update the backend script and restart the notebook to use ControlNet.'
        );
      } else {
        setPreviewError(msg);
      }
    } finally {
      setIsPreviewing(false);
    }
  };

  const hasFreshPreview = Boolean(
    previewImage && previewImage.url && previewImage.mode === mode && previewImage.source === effectiveImage
  );

  return (
    <motion.div
      variants={itemVariants}
      className={`shrink-0 rounded-xl border transition-colors ${
        enabled
          ? 'bg-[var(--surface-0)] border-indigo-500/40'
          : 'bg-[var(--surface-0)] border-[var(--border-subtle)]'
      }`}
    >
      {/* Collapsible Header Bar */}
      <div
        onClick={() => setEnabled(!enabled)}
        className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--surface-2)]/60 rounded-xl"
      >
        <div className="flex items-center gap-2.5">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              e.stopPropagation();
              setEnabled(e.target.checked);
            }}
            className="w-4 h-4 rounded accent-indigo-500 cursor-pointer"
          />
          <Layers className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            ControlNet
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] font-mono">
          {enabled && effectiveImage ? (
            <span className="text-indigo-400 font-semibold">
              {activeModeLabel} • {strength.toFixed(2)}
            </span>
          ) : (
            <span style={{ color: 'var(--text-tertiary)' }}>
              {enabled ? 'Add reference image' : 'Pose, Depth, Lineart, Canny'}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${enabled ? 'rotate-180 text-indigo-400' : ''}`}
            style={{ color: enabled ? undefined : 'var(--text-tertiary)' }}
          />
        </div>
      </div>

      {/* Expanded Body */}
      {enabled && (
        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[var(--border-subtle)] space-y-3">
          {/* Architecture Compatibility Notice */}
          {isUnsupportedArch && (
            <div
              className="flex items-start gap-2 p-2.5 rounded-lg border text-[11px]"
              style={{
                background: 'rgba(245, 158, 11, 0.1)',
                borderColor: 'rgba(245, 158, 11, 0.35)',
                color: '#d97706',
              }}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                ControlNet is currently supported for <strong>SDXL, Illustrious, NoobAI, Pony &amp; SD 1.5</strong> checkpoints. Switch base model to apply ControlNet.
              </span>
            </div>
          )}

          {/* Reference Image + Preprocessor Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Upload Slot */}
            <div>
              <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--text-tertiary)' }}>
                Reference Image
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleFileChange(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {effectiveImage ? (
                <div className="relative rounded-lg overflow-hidden border border-[var(--border-default)] bg-[var(--surface-2)] h-36 flex items-center justify-center">
                  <img
                    src={effectiveImage}
                    alt="ControlNet reference"
                    className="max-h-full max-w-full object-contain"
                  />
                  {isUsingFallbackSource ? (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-indigo-600/85 text-white text-[9px] font-semibold">
                      Using Source Image
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setControlImage(null);
                        setPreviewImage(null);
                        setPreviewError('');
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-white hover:bg-black cursor-pointer"
                      title="Remove custom image"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium hover:bg-black cursor-pointer"
                  >
                    {isUsingFallbackSource ? 'Use Custom' : 'Replace'}
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileChange(e.dataTransfer.files?.[0]);
                  }}
                  className="h-36 rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--surface-1)] hover:border-indigo-500/60 hover:bg-[var(--surface-2)]/60 transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer px-3 text-center"
                >
                  <Upload className="w-5 h-5 text-indigo-400" />
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    Upload Reference Image
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                    Drag &amp; drop or click to choose
                  </span>
                </div>
              )}
            </div>

            {/* Preprocessor Preview Slot */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                  Extracted Control Map
                </label>
                {effectiveImage && !skipPreprocess && (
                  <button
                    type="button"
                    onClick={handlePreview}
                    disabled={isPreviewing}
                    className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {isPreviewing ? (
                      <>
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        Extracting...
                      </>
                    ) : (
                      <>
                        <Eye className="w-3 h-3" />
                        Preview {activeModeLabel}
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-2)] h-36 flex flex-col items-center justify-center text-center px-3">
                {skipPreprocess && effectiveImage ? (
                  <img
                    src={effectiveImage}
                    alt="Preprocessed map"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : hasFreshPreview ? (
                  <img
                    src={previewImage.url}
                    alt="ControlNet preview map"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <>
                    <Eye className="w-4 h-4 mb-1" style={{ color: 'var(--text-tertiary)' }} />
                    <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                      {effectiveImage
                        ? `Click "Preview ${activeModeLabel}" to inspect the map before generating (optional).`
                        : 'Upload a reference image to preview its extracted pose, depth, or edges.'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {previewError && (
            <div className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
              {previewError}
            </div>
          )}

          {/* Mode Selector */}
          <div>
            <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--text-tertiary)' }}>
              Control Type
            </label>
            <CustomSelect
              value={mode}
              onChange={(val) => {
                setMode(val);
                setPreviewError('');
              }}
              options={CONTROLNET_MODES.map(({ label, value }) => ({ label, value }))}
              className="bg-[var(--surface-2)]"
            />
          </div>

          {/* Already preprocessed toggle */}
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={skipPreprocess}
              onChange={(e) => setSkipPreprocess(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-indigo-500 cursor-pointer"
            />
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Reference image is already a control map (skip preprocessor)
            </span>
          </label>

          {/* Strength Slider */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span style={{ color: 'var(--text-tertiary)' }}>Control Strength</span>
              <span className="font-mono font-semibold text-indigo-400">{strength.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="2"
              step="0.05"
              value={strength}
              onChange={(e) => setStrength(parseFloat(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          {/* Guidance Start / End */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span style={{ color: 'var(--text-tertiary)' }}>Start Step</span>
                <span className="font-mono font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {Math.round(startStep * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="0.95"
                step="0.05"
                value={startStep}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setStartStep(v);
                  if (v > endStep) setEndStep(Math.min(1, v + 0.05));
                }}
                className="w-full accent-indigo-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span style={{ color: 'var(--text-tertiary)' }}>End Step</span>
                <span className="font-mono font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {Math.round(endStep * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={endStep}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setEndStep(v);
                  if (v < startStep) setStartStep(Math.max(0, v - 0.05));
                }}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
