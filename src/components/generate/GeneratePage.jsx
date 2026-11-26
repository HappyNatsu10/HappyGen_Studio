import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Settings, Loader2, Sparkles, AlertCircle, StopCircle, RefreshCw, 
  Image as ImageIcon, Upload, X, HelpCircle
} from 'lucide-react';
import { motion } from 'framer-motion';
import PromptEditor from './PromptEditor';
import ModelSelector from './ModelSelector';
import GenerationSettings, { ASPECT_RATIOS } from './GenerationSettings';
import OutputGallery from './OutputGallery';
import GenerationModeSelector from './GenerationModeSelector';
import ImageUploadZone from './ImageUploadZone';
import InpaintCanvas from './InpaintCanvas';
import Tooltip from '../common/Tooltip';
import CustomSelect from '../common/CustomSelect';
import { generateImageAI, generateImg2Img, upscaleImage, faceFixImage, inpaintImage, interrogateImage, cancelGeneration, initGeneration } from '../../services/aiService';
import EngineSelector from '../common/EngineSelector';
import { IMAGE_ENGINES, isEngineClosed } from '../../config/engines';
import useAppStore from '../../store/useAppStore';
import { useAuth } from '../../context/AuthContext';
import useModelStore from '../../store/useModelStore';
import useWorkspaceStore from '../../store/useWorkspaceStore';
import useGenerateStore from '../../store/useGenerateStore';
import QueueAlertModal from './QueueAlertModal';
import { notifyGenerationDone, requestNotificationPermission } from '../../services/notificationService';
import ErrorCard from '../common/ErrorCard';
import { isCancelledError } from '../../utils/errorHandler';

const DEFAULT_NEGATIVE = 'bad quality, low quality, blurry, bad anatomy, bad hands, extra fingers, missing fingers, deformed, watermark, text, worst quality';

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 }
  }
};

const itemVariants = {
  hidden: { opacity: 0, x: -20 },
  show: { opacity: 1, x: 0 }
};

export default function GeneratePage() {
  const { t } = useTranslation();
  const { isAdultMode, openModelModal } = useAppStore();
  const { isAuthenticated, openAuth, incrementGeneratedCount, updateProfile } = useAuth();
  const { 
    imageEngine, setImageEngine, 
    baseModel, loras, embeddings,
    removeLora, updateLoraWeight, clearLoras,
    removeEmbedding, clearEmbeddings,
    modelProfiles, saveModelProfile
  } = useModelStore();
  const { addGeneratedAssets, setCanvasTargetImage } = useWorkspaceStore();
  const onSendToCanvas = (url) => {
    setCanvasTargetImage(url);
    useAppStore.getState().setActiveTab('canvas');
  };
  const [sourceImage, setSourceImage] = useState(null);
  const [maskImage, setMaskImage] = useState(null);

  const {
    generationMode, setGenerationMode,
    prompt, setPrompt,
    negativePrompt, setNegativePrompt,
    aspectRatio, setAspectRatio,
    qualityPreset, setQualityPreset,
    steps, setSteps,
    cfg, setCfg,
    seed, setSeed,
    batchCount, setBatchCount,
    sampler, setSampler,
    schedule, setSchedule,
    denoisingStrength, setDenoisingStrength,
    upscaleScale, setUpscaleScale,
    upscaleModel, setUpscaleModel,
    autoFaceFix, setAutoFaceFix
  } = useGenerateStore();

  const { isGenerating, setIsGenerating } = useGenerateStore();
  const [results, setResults] = useState([]);
  const [error, setError] = useState(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [faceFixEngine, setFaceFixEngine] = useState('GFPGAN');
  const [showQueueAlert, setShowQueueAlert] = useState(false);
  const [queuedParams, setQueuedParams] = useState(null);

  // Queue runner
  useEffect(() => {
    if (!isGenerating && queuedParams) {
      const params = queuedParams;
      setQueuedParams(null);
      executeGeneration(params);
    }
  }, [isGenerating, queuedParams]);

  const prevLorasRef = useRef(loras);

  // Sync prevLorasRef for changes
  useEffect(() => {
    prevLorasRef.current = loras;
  }, [loras]);

  // Auto-apply custom saved model profiles or general fallbacks
  useEffect(() => {
    if (!baseModel) return;
    
    // 1. Check if user saved a custom profile for this exact model
    if (modelProfiles && modelProfiles[baseModel.id]) {
      const profile = modelProfiles[baseModel.id];
      if (profile.steps) setSteps(profile.steps);
      if (profile.cfg) setCfg(profile.cfg);
      if (profile.sampler) setSampler(profile.sampler);
      return; // Stop here, use their custom settings
    }

    // 2. Fallback to generalized settings based on architecture
    const arch = baseModel.version?.baseModel || baseModel.baseModel || "";
    const name = (baseModel.name || "").toLowerCase();

    if (name.includes('lightning')) {
      setSteps(6);
      setCfg(1.5);
      setSampler('DPM++ SDE Karras');
    } else if (name.includes('turbo') || name.includes('lcm')) {
      setSteps(6);
      setCfg(2.0);
      setSampler('Euler a');
    } else if (arch.includes('Flux')) {
      setSteps(25);
      setCfg(3.5);
      setSampler('Euler'); 
    } else if (arch.includes('SDXL') || arch.includes('Pony')) {
      setSteps(30);
      setCfg(6.5);
      setSampler('DPM++ 2M Karras');
    } else {
      setSteps(25);
      setCfg(7.0);
      setSampler('Euler a');
    }
  }, [baseModel?.id]); // Only trigger when model changes

  // Listen to custom events to change generation mode from external components (like modals)
  useEffect(() => {
    const handleSetMode = (e) => {
      setGenerationMode(e.detail);
    };
    window.addEventListener('set-generation-mode', handleSetMode);
    return () => window.removeEventListener('set-generation-mode', handleSetMode);
  }, []);

  const handleModeSelect = (newMode) => {
    setGenerationMode(newMode);
    if (newMode === 'draft') {
      setSteps(6);
      setCfg(4.5);
      setQualityPreset('fast');
    }
  };

  const handleGenerate = async () => {
    if ((generationMode !== 'upscale' && generationMode !== 'facefix' && generationMode !== 'interrogate') && !prompt.trim()) {
      setError('Please enter a prompt describing what you want to create.');
      return;
    }
    if (['variations', 'img2img', 'upscale', 'facefix', 'interrogate'].includes(generationMode) && !sourceImage) {
      setError('Please upload a source image for this mode.');
      return;
    }

    if (isGenerating) {
      setShowQueueAlert(true);
      return;
    }
    
    executeGeneration();
  };

  const executeGeneration = async (overrideParams = null) => {
    initGeneration();
    setIsGenerating(true);
    setError(null);
    requestNotificationPermission().catch(() => {});

    // Handle interrogate separately — it returns a prompt string, not images
    if (generationMode === 'interrogate') {
      try {
        const caption = await interrogateImage({ sourceImage });
        setPrompt(caption);
        setError(null);
      } catch (err) {
        if (!isCancelledError(err)) setError(err);
      } finally {
        setIsGenerating(false);
      }
      return;
    }

    try {
      let fullPrompt = prompt.trim();

      if (!isAdultMode && ['create', 'draft', 'hires', 'img2img', 'variations', 'inpaint'].includes(generationMode)) {
        const explicitWords = ['nsfw', 'nude', 'naked', 'nipple', 'porn', 'sex', 'genital', 'uncensored', 'pussy', 'penis', 'breast', 'boob', 'milf', 'topless'];
        const promptLower = fullPrompt.toLowerCase();
        const foundWord = explicitWords.find(word => promptLower.includes(word));
        if (foundWord) {
          setError(`Adult mode is disabled. Please remove explicit terms like "${foundWord}" or enable the +18 switch.`);
          setIsGenerating(false);
          return;
        }
      }

      const parsedSeed = seed === '-1' || !seed.trim()
        ? Math.floor(Math.random() * 2147483647)
        : parseInt(seed, 10);

      const params = overrideParams || {
        prompt: fullPrompt,
        negativePrompt,
        width: aspectRatio.w,
        height: aspectRatio.h,
        seed: parsedSeed,
        batchCount,
        steps,
        guidanceScale: cfg,
        isAdultMode,
        engine: imageEngine,
        baseModel: baseModel,
        loras: loras,
        embeddings: embeddings,
        sampler: sampler,
        schedule: schedule,
        generationMode,
        sourceImage,
        denoisingStrength,
        upscaleScale,
        upscaleModel,
        faceFixEngine
      };

      let images = [];
      const mode = params.generationMode || generationMode;
      
      if (['create', 'draft', 'hires'].includes(mode)) {
        images = await generateImageAI(params);
      } else if (['img2img', 'variations'].includes(mode)) {
        images = await generateImg2Img({ ...params, sourceImage: params.sourceImage, denoisingStrength: mode === 'variations' ? 0.7 : params.denoisingStrength });
      } else if (mode === 'upscale') {
        images = await upscaleImage({ sourceImage: params.sourceImage, scale: params.upscaleScale || 2 });
      } else if (mode === 'facefix') {
        images = await faceFixImage({ sourceImage: params.sourceImage, prompt: params.prompt, engine: params.faceFixEngine, baseModel: params.baseModel, civitaiApiKey: localStorage.getItem('omnigen_civitai_key') || '' });
      }

      // ------------------------------------
      // Auto Face Fix Logic
      // ------------------------------------
      if (autoFaceFix && ['create', 'draft', 'hires', 'img2img', 'variations'].includes(mode)) {
        const p = (params.prompt || "").toLowerCase();
        // Skip if landscape/scenery
        if (!p.includes("landscape") && !p.includes("scenery") && !p.includes("empty room") && !p.includes("city streets")) {
          // Determine engine
          let engine = 'ADetailer'; // Default to ADetailer to preserve style
          if (p.includes('photo') || p.includes('realistic') || p.includes('8k') || p.includes('raw') || (params.baseModel?.tags && params.baseModel.tags.some(t => t.toLowerCase() === 'photorealistic'))) {
            engine = 'GFPGAN';
          }
          
          let faceFixedImages = [];
          for (let img of images) {
            try {
              const fixed = await faceFixImage({ 
                sourceImage: img.url, 
                prompt: params.prompt, 
                engine: engine, 
                baseModel: params.baseModel, 
                civitaiApiKey: localStorage.getItem('omnigen_civitai_key') || '' 
              });
              faceFixedImages = [...faceFixedImages, ...fixed];
            } catch(e) {
              console.warn("Auto face fix failed on an image", e);
            }
          }
          images = [...images, ...faceFixedImages];
        }
      }
      
      const timestampedImages = images.map((img, idx) => ({
        id: img.id || `asset_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 7)}`,
        ...img, 
        timestamp: img.timestamp || Date.now()
      }));
      setResults(timestampedImages);
      addGeneratedAssets(timestampedImages);
      if (timestampedImages && timestampedImages.length) {
        incrementGeneratedCount(timestampedImages.length);
        notifyGenerationDone({
          title: '✨ Image Generated!',
          body: `Successfully generated ${timestampedImages.length} image${timestampedImages.length > 1 ? 's' : ''}!`,
          count: timestampedImages.length
        });
      }
      
      const warnedImage = timestampedImages.find(img => img.hasWarning);
      if (warnedImage) {
        setError("⚠️ Quality Warning: " + warnedImage.warningReason);
      }
      
    } catch (err) {
      if (!isCancelledError(err)) setError(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateVariant = (image) => {
    setGenerationMode('variations');
    setSourceImage(image.url);
    if (image.prompt) {
      setPrompt(image.prompt);
    }
  };

  const handleDirectUpscale = async (imageUrl) => {
    initGeneration();
    setIsGenerating(true);
    setError(null);
    requestNotificationPermission().catch(() => {});
    try {
      const images = await upscaleImage({ sourceImage: imageUrl, scale: upscaleScale, upscalerName: upscaleModel });
      const timestampedImages = images.map(img => ({...img, timestamp: img.timestamp || Date.now()}));
      setResults(timestampedImages);
      addGeneratedAssets(timestampedImages);
      if (timestampedImages && timestampedImages.length) {
        incrementGeneratedCount(timestampedImages.length);
        notifyGenerationDone({
          title: '✨ Upscale Complete!',
          body: 'Your upscaled image is ready!',
          count: timestampedImages.length
        });
      }
    } catch (err) {
      if (!isCancelledError(err)) setError(err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-5 p-5 overflow-y-auto md:overflow-hidden pb-24 md:pb-5 bg-[var(--surface-0)] relative">
      {showQueueAlert && (
        <QueueAlertModal 
          onClose={() => setShowQueueAlert(false)}
          onCancelCurrent={() => {
            setShowQueueAlert(false);
            // In a real app we'd abort the fetch, but for now we just reset state and fire new
            setIsGenerating(false);
            setTimeout(() => executeGeneration(), 100);
          }}
          onQueue={() => {
            setShowQueueAlert(false);
            const parsedSeed = seed === '-1' || !seed.trim() ? Math.floor(Math.random() * 2147483647) : parseInt(seed, 10);
            setQueuedParams({
              prompt: prompt.trim(),
              negativePrompt,
              width: aspectRatio.w,
              height: aspectRatio.h,
              seed: parsedSeed,
              batchCount,
              steps,
              guidanceScale: cfg,
              isAdultMode,
              engine: imageEngine,
              baseModel,
              loras,
              embeddings,
              sampler,
              schedule,
              generationMode,
              sourceImage,
              denoisingStrength,
              upscaleScale,
              upscaleModel,
              faceFixEngine
            });
          }}
        />
      )}
      {/* Background Decorative Blur - Removed to fix GPU freeze on low-end hardware */}

      {/* Left Panel: Controls */}
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="flex flex-col gap-6 w-full md:w-[450px] flex-shrink-0 md:overflow-y-auto z-10 glass-panel border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 backdrop-blur-md rounded-[22px] p-6 shadow-xl relative scrollbar-hide"
      >
        
        {/* Mode Selector */}
        <motion.div variants={itemVariants}>
          <GenerationModeSelector currentMode={generationMode} onSelectMode={handleModeSelect} />
        </motion.div>

        {/* Upload Zone (conditionally shown) */}
        {['variations', 'img2img', 'upscale', 'facefix'].includes(generationMode) && (
          <motion.div variants={itemVariants}>
            <ImageUploadZone 
              label={generationMode === 'upscale' ? 'Image to Upscale' : (generationMode === 'facefix' ? 'Image to Fix' : 'Source Image')} 
              value={sourceImage} 
              onChange={setSourceImage} 
            />
          </motion.div>
        )}

        {/* Inpaint Canvas */}
        {generationMode === 'inpaint' && (
          <motion.div variants={itemVariants}>
            <InpaintCanvas
              sourceImage={sourceImage}
              onChangeSource={(img) => { setSourceImage(img); setMaskImage(null); }}
              onMaskChange={setMaskImage}
            />
          </motion.div>
        )}

        {/* Denoising Strength for Img2Img */}
        {generationMode === 'img2img' && (
          <motion.div variants={itemVariants}>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                {t('generate.denoisingStrength', 'Denoising Strength')}
                <Tooltip text={t('generate.denoisingTooltip', 'Controls how much the reference image is altered. Lower values keep the original, higher values allow more creative changes.')}>
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                </Tooltip>
              </label>
              <span className="text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>{denoisingStrength}</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={denoisingStrength}
              onChange={e => setDenoisingStrength(parseFloat(e.target.value))}
            />
          </motion.div>
        )}

        {/* Engine Selection for Face Fix */}
        {generationMode === 'facefix' && (
          <motion.div variants={itemVariants}>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                {t('generate.faceFixEngine', 'Face Fix Engine')}
                <Tooltip text={t('generate.faceFixTooltip', 'The AI model used to detect and restore faces. GFPGAN is fast and versatile; ADetailer provides fine-grained control.')}>
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                </Tooltip>
              </label>
            </div>
            <CustomSelect
              value={faceFixEngine}
              onChange={(val) => setFaceFixEngine(val)}
              options={[
                { label: 'GFPGAN', value: 'GFPGAN' },
                { label: 'ADetailer', value: 'ADetailer' }
              ]}
              className="bg-[var(--surface-2)]"
            />
          </motion.div>
        )}

        {/* Engine Selection */}
        {!['upscale', 'facefix', 'interrogate'].includes(generationMode) && (
          <motion.div variants={itemVariants}>
            <EngineSelector 
              engines={IMAGE_ENGINES} 
              selectedEngineId={imageEngine} 
              onSelectEngine={setImageEngine} 
              label={t('generate.baseEngine', 'Base Inference Engine')}
            />
          </motion.div>
        )}

        {/* Model Selection (hidden for upscale/facefix and closed engines) */}
        {!['upscale', 'facefix', 'interrogate'].includes(generationMode) && !isEngineClosed(imageEngine) && (
          <motion.div variants={itemVariants} id="tour-model-selector">
            <ModelSelector
              baseModel={baseModel}
              loras={loras}
              embeddings={embeddings}
              onOpenExplorerBase={() => openModelModal({ intent: 'base' })}
              onOpenExplorerLora={() => {
                const name = (baseModel?.name || baseModel?.version?.fileName || '').toLowerCase();
                const isAnima = name.includes('anima') && !name.includes('animagine');
                const isAnimagine = name.includes('animagine');
                const isPony = name.includes('pony');
                const isIllustrious = name.includes('illustrious');
                const isNoob = name.includes('noob');
                const isChroma = name.includes('chroma');
                
                let arch = baseModel?.version?.baseModel;
                if (isAnima) arch = 'Anima';
                if (isAnimagine) arch = 'Animagine';
                if (isPony) arch = 'Pony';
                if (isIllustrious) arch = 'Illustrious';
                if (isNoob) arch = 'NoobAI';
                if (isChroma) arch = 'Chroma';

                openModelModal({ intent: 'lora', arch });
              }}
              onOpenExplorerEmbedding={() => openModelModal({ intent: 'embedding' })}
              onRemoveLora={removeLora}
              onUpdateLoraWeight={updateLoraWeight}
              onClearLoras={clearLoras}
              onRemoveEmbedding={removeEmbedding}
              onClearEmbeddings={clearEmbeddings}
            />
          </motion.div>
        )}

        {/* Prompt (hidden for upscale) */}
        {generationMode !== 'upscale' && generationMode !== 'interrogate' && (
          <motion.div variants={itemVariants} id="tour-prompt-box">
            <PromptEditor
              prompt={prompt}
              setPrompt={setPrompt}
              negativePrompt={negativePrompt}
              setNegativePrompt={setNegativePrompt}
            />
          </motion.div>
        )}

        {/* Batch Count */}
        {!['upscale', 'facefix', 'interrogate'].includes(generationMode) && (
          <motion.div variants={itemVariants}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[12px] font-semibold text-slate-300 flex items-center gap-1.5">
                {t('generate.batchSize', 'Batch Count')}
              </label>
              <span className="text-[12px] font-mono bg-white/5 px-2 py-0.5 rounded text-purple-300">{batchCount}</span>
            </div>
            <input
              type="range"
              min="1"
              max="4"
              step="1"
              value={batchCount}
              onChange={e => setBatchCount(Number(e.target.value))}
              className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400 transition-all"
            />
          </motion.div>
        )}

        {/* Settings Button */}
        {!['upscale', 'facefix', 'interrogate'].includes(generationMode) && (
          <motion.div variants={itemVariants}>
            <button
              onClick={() => setShowSettingsModal(true)}
              className="w-full flex items-center justify-center gap-2 bg-[var(--surface-0)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[var(--text-primary)] py-3 px-4 rounded-xl transition-all font-medium text-[13px]"
            >
              <Settings className="w-4 h-4 text-purple-400" />
              {t('generate.advancedSettings', 'Advanced Settings')}
            </button>
          </motion.div>
        )}

        {/* Error */}
        {error && (
          <motion.div variants={itemVariants} className="w-full shrink-0">
            <ErrorCard 
              error={error} 
              onDismiss={() => setError(null)} 
              onRetry={handleGenerate} 
            />
          </motion.div>
        )}

        {/* Generate Button */}
        <motion.div id="tour-generate-button" variants={itemVariants} className="pt-2">
          {isGenerating ? (
            <button
              onClick={() => { cancelGeneration(); }}
              className="btn w-full py-4 rounded-xl text-[15px] font-bold tracking-wide shadow-xl shadow-red-500/20 bg-red-500/20 text-red-500 hover:bg-red-500/30 border border-red-500/50 flex items-center justify-center gap-2"
            >
              <StopCircle className="w-5 h-5" />
              Cancel Generation
            </button>
          ) : (
            <button
              onClick={handleGenerate}
              disabled={generationMode !== 'upscale' && generationMode !== 'facefix' && generationMode !== 'interrogate' && !prompt.trim()}
              className="btn btn-primary btn-primary-glow w-full py-4 rounded-xl text-[15px] font-bold tracking-wide disabled:opacity-40 disabled:cursor-not-allowed shadow-xl shadow-purple-500/20 flex items-center justify-center gap-2"
            >
              <ImageIcon className="w-5 h-5" />
              {generationMode === 'upscale' ? 'Upscale Image' : (generationMode === 'facefix' ? 'Fix Faces' : (generationMode === 'interrogate' ? 'Extract Prompt' : t('generate.generateBtn', 'Generate')))}
            </button>
          )}
        </motion.div>
      </motion.div>

      {/* Right Panel: Output */}
      <div className="flex-1 min-h-[400px] z-10">
        <OutputGallery
          isGenerating={isGenerating}
          results={results}
          error={error}
          onCreateVariant={handleCreateVariant}
          onSendToCanvas={onSendToCanvas}
          onUpscale={handleDirectUpscale}
          onDelete={(img) => setResults(prev => prev.filter(r => r.url !== img.url))}
        />
      </div>

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="card max-w-sm w-full bg-[var(--surface-1)] border border-[var(--border-subtle)] shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh] animate-fade-in-up">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--surface-2)]">
              <h3 className="font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Settings className="w-4 h-4 text-purple-400" />
                {t('generate.advancedSettings', 'Advanced Settings')}
              </h3>
              <button onClick={() => setShowSettingsModal(false)} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-1 rounded-lg transition-colors hover:bg-[var(--surface-3)]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <GenerationSettings
                aspectRatio={aspectRatio}
                setAspectRatio={setAspectRatio}
                qualityPreset={qualityPreset}
                setQualityPreset={setQualityPreset}
                steps={steps}
                setSteps={setSteps}
                cfg={cfg}
                setCfg={setCfg}
                seed={seed}
                setSeed={setSeed}
                sampler={sampler}
                setSampler={setSampler}
                schedule={schedule}
                setSchedule={setSchedule}
                autoFaceFix={autoFaceFix}
                setAutoFaceFix={setAutoFaceFix}
                baseModel={baseModel}
                hasCustomProfile={baseModel ? !!modelProfiles[baseModel.id] : false}
                onSaveProfile={() => {
                  saveModelProfile(baseModel.id, { steps, cfg, sampler });
                  const newProfiles = { ...modelProfiles, [baseModel.id]: { steps, cfg, sampler } };
                  updateProfile({ modelProfiles: newProfiles });
                }}
              />
            </div>
            <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-2)]">
              <button 
                onClick={() => setShowSettingsModal(false)}
                className="btn btn-primary w-full py-2.5 rounded-xl font-semibold text-sm"
              >
                {t('common.applyAndClose', 'Apply & Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
