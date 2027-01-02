import React, { useEffect, useState } from 'react';
import { X, Cpu, AlertTriangle, Info } from 'lucide-react';
import ModelExplorer from './ModelExplorer';
import {
  getPrimaryLoraFilterForBase,
  getCompatibleLoraFiltersForBase,
  getLoraCompatibilityTier,
  isCrossSdxlUtilityLora,
} from '../../utils/loraCompatibility';

import useAppStore from '../../store/useAppStore';
import useModelStore from '../../store/useModelStore';

export default function ModelSelectionModal() {
  const { showModelModal: isOpen, closeModelModal: onClose, isAdultMode, modalEngineContext: engineContext } = useAppStore();
  const { setBaseModel, addLora, addEmbedding } = useModelStore();
  const [animationClass, setAnimationClass] = useState('opacity-0 scale-95');
  const [validationError, setValidationError] = useState(null);
  const [crossFamilyConfirm, setCrossFamilyConfirm] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => setAnimationClass('opacity-100 scale-100'), 10);
    } else {
      setAnimationClass('opacity-0 scale-95');
      setValidationError(null);
      setCrossFamilyConfirm(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const intent = engineContext?.intent || 'base';
  const arch = engineContext?.arch;

  const forcedBaseModel = (intent === 'lora' && arch) ? getPrimaryLoraFilterForBase(arch) : 'All';
  const compatibleBaseModels = (intent === 'lora' && arch) ? getCompatibleLoraFiltersForBase(arch) : null;
  const hasCrossFamilyOptions = Boolean(compatibleBaseModels && compatibleBaseModels.some((o) => o.tier === 'cross-sdxl'));

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div 
      className={`fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 md:p-6 transition-all duration-200 bg-black/60 backdrop-blur-sm ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      onClick={handleBackdropClick}
    >
      <div 
        className={`w-full max-w-6xl h-[92dvh] sm:h-[88dvh] md:h-[85dvh] rounded-2xl flex flex-col shadow-2xl transition-all duration-200 transform overflow-hidden ${animationClass}`}
        style={{ 
          background: 'var(--surface-0)', 
          border: '1px solid var(--border-subtle)'
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h2 className="text-[16px] font-semibold flex items-center gap-2 text-[var(--text-primary)]">
              <Cpu className="w-4 h-4 text-purple-400" />
              {intent === 'lora' ? 'Browse & Add LoRA' : (intent === 'embedding' ? 'Browse & Add Embedding' : 'Select Base Model')}
            </h2>
            {forcedBaseModel !== 'All' && intent === 'lora' && (
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                Best match: <strong className="text-[var(--accent)] font-medium">{forcedBaseModel}</strong>
                {hasCrossFamilyOptions
                  ? ' — use the Base filter to switch to compatible SDXL / Pony / Illustrious LoRAs (e.g. DMD2 Speed or Detailer LoRAs).'
                  : ' compatible LoRAs matching your Base Model.'}
              </p>
            )}
            {intent === 'base' && (
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                Search all available base models.
              </p>
            )}
          </div>
          
          <button 
            onClick={onClose}
            className="p-2 rounded-xl transition-colors hover:bg-white/5 cursor-pointer"
            style={{ color: 'var(--text-tertiary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content (ModelExplorer) */}
        <div className="flex-1 overflow-hidden flex relative rounded-b-2xl">
          <ModelExplorer
            isAdultMode={isAdultMode}
            forcedBaseModel={forcedBaseModel === 'All' ? null : forcedBaseModel}
            compatibleBaseModels={compatibleBaseModels}
            forcedType={intent === 'lora' ? 'LORA' : (intent === 'embedding' ? 'TextualInversion' : 'Checkpoint')}
            allowedTypes={intent === 'lora' ? ['LORA', 'LoCon', 'DoRA'] : null}
            enableSizeFilter={intent === 'base'}
            onSelectBaseModel={(model) => {
              const chosenVer = model.selectedVersion || model.version;
              setBaseModel({
                id: model.id,
                name: model.name,
                thumbnailUrl: model.thumbnailUrl,
                version: chosenVer,
                recommendedSettings: chosenVer?.recommendedSettings || model.recommendedSettings || null,
                recommendedSettingsChecked: true,
              });
              onClose();
            }}
            onAddLora={(lora) => {
              if (intent === 'lora' && arch) {
                const loraArch = lora.version?.baseModel || lora.baseModel;
                const tier = getLoraCompatibilityTier(arch, loraArch);

                if (tier === 'incompatible') {
                  setValidationError({
                    title: 'Incompatible LoRA Architecture',
                    message: `Your current Base Model is ${arch}, while this LoRA is built for ${loraArch}. These architectures cannot be mixed — please choose a compatible LoRA.`
                  });
                  return;
                }

                if (tier === 'cross-sdxl' && !isCrossSdxlUtilityLora(lora)) {
                  setCrossFamilyConfirm({
                    lora,
                    loraArch,
                    baseArch: arch,
                  });
                  return;
                }
              }
              addLora(lora);
              onClose();
            }}
            onAddEmbedding={(embedding) => {
              addEmbedding(embedding);
              onClose();
            }}
            isModal={true}
          />
        </div>

        {/* Cross-Family SDXL Soft Notice (Non-blocking — lets user Add Anyway) */}
        {crossFamilyConfirm && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm rounded-2xl p-4">
            <div
              className="rounded-xl max-w-sm w-full p-5 shadow-2xl border"
              style={{ background: 'var(--surface-1)', borderColor: 'color-mix(in srgb, var(--warning, #f59e0b) 40%, transparent)' }}
            >
              <div className="flex items-center gap-2.5 mb-2.5" style={{ color: 'var(--warning, #f59e0b)' }}>
                <Info className="w-5 h-5 shrink-0" />
                <h3 className="font-semibold text-[14px]" style={{ color: 'var(--text-primary)' }}>
                  Cross-SDXL Family LoRA
                </h3>
              </div>
              <p className="text-[12.5px] leading-relaxed mb-4" style={{ color: 'var(--text-secondary)' }}>
                Your Base Model is <strong>{crossFamilyConfirm.baseArch}</strong> and this LoRA is trained for{' '}
                <strong>{crossFamilyConfirm.loraArch}</strong>. It will load cleanly — speed, lighting, and detailer LoRAs work great across SDXL/Pony/Illustrious, while character or outfit LoRAs work best on a matching model.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCrossFamilyConfirm(null)}
                  className="btn btn-secondary text-xs px-3 py-1.5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = crossFamilyConfirm.lora;
                    setCrossFamilyConfirm(null);
                    addLora(target);
                    onClose();
                  }}
                  className="btn btn-primary text-xs px-3.5 py-1.5 cursor-pointer"
                >
                  Add Anyway
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Validation Error Dialog Overlay (Truly Incompatible Architectures) */}
        {validationError && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm rounded-2xl p-4">
            <div className="bg-[var(--surface-1)] border border-red-500/30 rounded-xl max-w-sm w-full p-5 shadow-2xl">
              <div className="flex items-center gap-3 text-red-500 mb-3">
                <AlertTriangle className="w-6 h-6" />
                <h3 className="font-semibold text-[var(--text-primary)]">{validationError.title}</h3>
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-5">
                {validationError.message}
              </p>
              <div className="flex justify-end">
                <button 
                  onClick={() => setValidationError(null)}
                  className="btn btn-primary cursor-pointer"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
