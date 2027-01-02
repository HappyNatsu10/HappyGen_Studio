import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Settings, Loader2, Sparkles, AlertCircle, StopCircle, RefreshCw, 
  Image as ImageIcon, Upload, X, HelpCircle, ChevronDown
} from 'lucide-react';
import { motion } from 'framer-motion';
import PromptEditor from './PromptEditor';
import ModelSelector from './ModelSelector';
import BasicModeControls from './BasicModeControls';
import GenerationSettings, { ASPECT_RATIOS } from './GenerationSettings';
import {
  BASIC_ASPECT_RATIOS,
  getBasicCategory,
  getBasicModel,
  getBasicStyle,
  toBasicBaseModelPayload,
  buildBasicModeLoras,
  resolveBasicGenerationSettings,
  applyBasicTriggerWords,
} from '../../data/basicModeCatalog';
import OutputGallery from './OutputGallery';
import ControlNetPanel from './ControlNetPanel';
import MultiCharacterPanel from './MultiCharacterPanel';
import GenerationModeSelector from './GenerationModeSelector';
import ImageUploadZone from './ImageUploadZone';
import InpaintCanvas from './InpaintCanvas';
import Tooltip from '../common/Tooltip';
import CustomSelect from '../common/CustomSelect';
import { generateImageAI, generateHiresFixAI, generateImg2Img, upscaleImage, faceFixImage, inpaintImage, interrogateImage, cancelGeneration, initGeneration, setGenerationProgressListener } from '../../services/aiService';
import { getModelById } from '../../services/civitaiService';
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
import {
  getArchitectureDefaultPreset,
  resolveCreatorPresetForModel,
  normalizeSamplerAndSchedule,
  isSD15Model,
  isRealisticModel,
  getRecommendedUpscalerForModel,
} from '../../utils/modelPresets';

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
  const { isAdultMode, openModelModal, studioMode } = useAppStore();
  const isBasicMode = studioMode === 'basic';
  const { isAuthenticated, openAuth, incrementGeneratedCount, updateProfile } = useAuth();
  const { 
    imageEngine, setImageEngine, 
    baseModel, setBaseModel, loras, embeddings,
    removeLora, updateLoraWeight, clearLoras,
    removeEmbedding, clearEmbeddings,
    modelProfiles, saveModelProfile, deleteModelProfile
  } = useModelStore();
  const { addGeneratedAssets, setCanvasTargetImage } = useWorkspaceStore();
  const onSendToCanvas = (url) => {
    setCanvasTargetImage(url);
    useAppStore.getState().setActiveTab('canvas');
  };
  const [sourceImage, setSourceImage] = useState(null);
  const [maskImage, setMaskImage] = useState(null);
  const [controlnetImage, setControlnetImage] = useState(null);
  const [controlnetPreview, setControlnetPreview] = useState(null);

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
    enableHiresFix, setEnableHiresFix,
    hiresUpscaler, setHiresUpscaler,
    hiresScale, setHiresScale,
    hiresSteps, setHiresSteps,
    hiresDenoising, setHiresDenoising,
    hiresCfg, setHiresCfg,
    hiresWidth, setHiresWidth,
    hiresHeight, setHiresHeight,
    faceFixEngine, setFaceFixEngine,
    faceFixDetector, setFaceFixDetector,
    faceFixFidelity, setFaceFixFidelity,
    faceFixDenoising, setFaceFixDenoising,
    autoFaceFix, setAutoFaceFix,
    enableControlNet, setEnableControlNet,
    controlnetMode, setControlnetMode,
    controlnetStrength, setControlnetStrength,
    controlnetStart, setControlnetStart,
    controlnetEnd, setControlnetEnd,
    controlnetSkipPreprocess, setControlnetSkipPreprocess,
    enableMultiCharacter, setEnableMultiCharacter,
    characterRegions, setCharacterRegions,
    regionalBaseRatio, setRegionalBaseRatio,
    basicCategory, setBasicCategory,
    basicModelId, setBasicModelId,
    basicStyleId, setBasicStyleId,
    basicAspectId, setBasicAspectId,
    basicSpeedMode, setBasicSpeedMode,
  } = useGenerateStore();

  const activeBasicCategory = getBasicCategory(basicCategory);
  const activeBasicModel = getBasicModel(basicCategory, basicModelId);
  const activeBasicStyle = getBasicStyle(basicCategory, basicStyleId);
  const activeBasicShape = BASIC_ASPECT_RATIOS.find((r) => r.id === basicAspectId) || BASIC_ASPECT_RATIOS[0];
  const activeBasicBasePayload = toBasicBaseModelPayload(activeBasicModel);

  // Keep Basic Mode on clean Create Image flow
  useEffect(() => {
    if (isBasicMode && generationMode !== 'create') {
      setGenerationMode('create');
    }
  }, [isBasicMode, generationMode, setGenerationMode]);

  const { isGenerating, setIsGenerating } = useGenerateStore();
  const [results, setResults] = useState([]);
  const [error, setError] = useState(null);
  const [progressLabel, setProgressLabel] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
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

  const applyPresetValues = (preset) => {
    if (!preset) return;
    const norm = normalizeSamplerAndSchedule(preset.sampler, preset.schedule);
    if (preset.steps) setSteps(preset.steps);
    if (preset.cfg !== undefined && preset.cfg !== null) setCfg(preset.cfg);
    setSampler(norm.sampler);
    setSchedule(norm.schedule);
  };

  // Auto-apply model preset, safe native resolution, and matching Hires upscaler on model switch:
  // 1. Saved Custom Profile -> 2. Creator Recommended (from CivitAI description) -> 3. Architecture Standard
  useEffect(() => {
    if (!baseModel) return;

    // Auto SD 1.5 <-> SDXL resolution guard (prevents extra limbs/arms on SD 1.5 at 1024px)
    const sd15 = isSD15Model(baseModel);
    if (sd15 && (aspectRatio.w > 768 || aspectRatio.h > 768)) {
      if (aspectRatio.h > aspectRatio.w) {
        setAspectRatio({ label: 'SD 1.5 Portrait (512 x 768)', value: '2:3-sd15', w: 512, h: 768 });
      } else if (aspectRatio.w > aspectRatio.h) {
        setAspectRatio({ label: 'SD 1.5 Landscape (768 x 512)', value: '3:2-sd15', w: 768, h: 512 });
      } else {
        setAspectRatio({ label: 'SD 1.5 Square (512 x 512)', value: '1:1-sd15', w: 512, h: 512 });
      }
    } else if (!sd15 && aspectRatio.w <= 768 && aspectRatio.h <= 768 && String(aspectRatio.value || '').endsWith('-sd15')) {
      if (aspectRatio.h > aspectRatio.w) {
        setAspectRatio({ label: 'Normal Portrait (832 x 1216)', value: '13:19', w: 832, h: 1216 });
      } else if (aspectRatio.w > aspectRatio.h) {
        setAspectRatio({ label: 'Normal Landscape (1216 x 832)', value: '19:13', w: 1216, h: 832 });
      } else {
        setAspectRatio({ label: 'Normal Square (1024 x 1024)', value: '1:1', w: 1024, h: 1024 });
      }
    }

    // Auto-switch Hires upscaler between Anime6B (anime) and 4x-UltraSharp (realistic skin texture)
    const recUpscaler = getRecommendedUpscalerForModel(baseModel);
    if (isRealisticModel(baseModel) && hiresUpscaler === 'R-ESRGAN 4x+ Anime6B') {
      setHiresUpscaler(recUpscaler);
    } else if (!isRealisticModel(baseModel) && hiresUpscaler === '4x-UltraSharp') {
      setHiresUpscaler(recUpscaler);
    }

    const saved = modelProfiles && modelProfiles[baseModel.id];
    if (saved) {
      const std = getArchitectureDefaultPreset(baseModel);
      const norm = normalizeSamplerAndSchedule(saved.sampler || std.sampler, saved.schedule || std.schedule);
      setSteps(saved.steps || std.steps);
      setCfg(saved.cfg ?? std.cfg);
      setSampler(norm.sampler);
      setSchedule(norm.schedule);
      return;
    }

    const creator = resolveCreatorPresetForModel(baseModel);
    if (creator) {
      applyPresetValues(creator);
      return;
    }

    applyPresetValues(getArchitectureDefaultPreset(baseModel));
  }, [baseModel?.id, baseModel?.version?.id]);

  // If an already-selected model in localStorage pre-dates Creator Recommended parsing,
  // hydrate its recommendedSettings once in the background.
  useEffect(() => {
    if (
      !baseModel ||
      typeof baseModel !== 'object' ||
      !baseModel.id ||
      baseModel.recommendedSettingsChecked ||
      baseModel.version?.recommendedSettings ||
      baseModel.recommendedSettings
    ) {
      return;
    }

    let cancelled = false;
    getModelById(baseModel.id)
      .then((fresh) => {
        if (cancelled || !fresh) return;
        const targetVerId = baseModel.version?.id;
        const matchedVer = (targetVerId && fresh.versions?.find(v => v.id === targetVerId)) || fresh.version || fresh.versions?.[0];
        const rec = matchedVer?.recommendedSettings || fresh.recommendedSettings || null;
        const updatedBase = {
          ...baseModel,
          version: matchedVer ? { ...(baseModel.version || {}), ...matchedVer } : baseModel.version,
          recommendedSettings: rec,
          recommendedSettingsChecked: true,
        };
        setBaseModel(updatedBase);
        // Apply creator recommended automatically if the user has no saved custom profile for this model
        if (rec && !(modelProfiles && modelProfiles[baseModel.id])) {
          const resolved = resolveCreatorPresetForModel(updatedBase);
          if (resolved) applyPresetValues(resolved);
        }
      })
      .catch(() => {
        // Ignore network errors silently; standard defaults remain active
      });
    return () => { cancelled = true; };
  }, [baseModel?.id]);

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

  const hasActiveCharacterRegions =
    enableMultiCharacter &&
    (isBasicMode || ['create', 'hires', 'img2img', 'variations'].includes(generationMode)) &&
    Array.isArray(characterRegions) &&
    characterRegions.some((r) => (r?.prompt || '').trim().length > 0);

  const handleGenerate = async () => {
    const effMode = isBasicMode ? 'create' : generationMode;
    if ((effMode !== 'upscale' && effMode !== 'facefix' && effMode !== 'interrogate') && !prompt.trim() && !hasActiveCharacterRegions) {
      setError('Please enter a prompt describing what you want to create.');
      return;
    }
    if (!isBasicMode && ['variations', 'img2img', 'upscale', 'facefix', 'interrogate'].includes(effMode) && !sourceImage) {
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
    setProgressLabel('');
    setGenerationProgressListener((msg) => {
      if (msg) setProgressLabel(msg);
    });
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
        setGenerationProgressListener(null);
        setIsGenerating(false);
        setProgressLabel('');
      }
      return;
    }

    try {
      const effectiveGenMode = isBasicMode ? 'create' : generationMode;
      const activeRegions =
        enableMultiCharacter && ['create', 'hires', 'img2img', 'variations'].includes(effectiveGenMode) && Array.isArray(characterRegions)
          ? characterRegions.filter((r) => (r?.prompt || '').trim().length > 0)
          : [];
      let fullPrompt = prompt.trim();
      if (!fullPrompt && activeRegions.length > 0) {
        fullPrompt = isBasicMode && activeBasicCategory.id === 'realistic'
          ? `${activeRegions.length} people, natural lighting, sharp focus`
          : `masterpiece, best quality, ${activeRegions.length}people`;
      }

      if (isBasicMode) {
        fullPrompt = applyBasicTriggerWords(fullPrompt, activeBasicModel, activeBasicStyle);
      }

      if (!isBasicMode && !baseModel && ['create', 'draft', 'hires', 'img2img', 'variations', 'inpaint'].includes(effectiveGenMode)) {
        setError('Please select a Base Model in Model Explorer before generating.');
        setIsGenerating(false);
        return;
      }

      let resolvedBaseModel = isBasicMode ? activeBasicBasePayload : baseModel;
      let resolvedLoras = isBasicMode ? buildBasicModeLoras(activeBasicModel, activeBasicStyle, basicSpeedMode) : loras;
      let resolvedEmbeddings = isBasicMode ? [] : embeddings;

      if (!isBasicMode && resolvedBaseModel && typeof resolvedBaseModel === 'object' && ['create', 'draft', 'hires', 'img2img', 'variations', 'inpaint'].includes(effectiveGenMode)) {
        const bmArch = (resolvedBaseModel.version?.baseModel || resolvedBaseModel.baseModel || '').toLowerCase();
        let bmFile = resolvedBaseModel.version?.fileName || resolvedBaseModel.fileName || resolvedBaseModel.version?.files?.[0]?.name || resolvedBaseModel.modelVersions?.[0]?.files?.[0]?.name || '';
        let bmUrl = resolvedBaseModel.version?.downloadUrl || resolvedBaseModel.downloadUrl || resolvedBaseModel.version?.files?.[0]?.downloadUrl || resolvedBaseModel.modelVersions?.[0]?.files?.[0]?.downloadUrl || '';

        // Auto-heal older stripped favourite selections that are missing `fileName`
        if (!bmFile && resolvedBaseModel.id) {
          try {
            setProgressLabel('Restoring model file info…');
            const fresh = await getModelById(resolvedBaseModel.id);
            if (fresh) {
              const targetVerId = resolvedBaseModel.version?.id;
              const matchedVer = (targetVerId && fresh.versions?.find(v => v.id === targetVerId)) || fresh.version || fresh.versions?.[0];
              if (matchedVer) {
                resolvedBaseModel = {
                  ...resolvedBaseModel,
                  thumbnailUrl: resolvedBaseModel.thumbnailUrl || matchedVer.images?.[0]?.url || fresh.thumbnailUrl,
                  version: {
                    ...(resolvedBaseModel.version || {}),
                    ...matchedVer,
                  },
                };
                setBaseModel(resolvedBaseModel);
                bmFile = matchedVer.fileName || '';
                bmUrl = matchedVer.downloadUrl || bmUrl;
              }
            }
          } catch (hydrateErr) {
            console.warn('Could not auto-heal baseModel metadata:', hydrateErr);
          } finally {
            setProgressLabel('');
          }
        }

        if (!bmFile && !bmArch.includes('anima') && !bmArch.includes('moss') && !bmArch.includes('krea')) {
          setError('This CivitAI model does not provide a downloadable checkpoint file (it may be on-site only). Please pick another model in Model Explorer.');
          setIsGenerating(false);
          return;
        }
      }

      // Auto-heal any selected LoRAs / Embeddings saved from older stripped Favourites (missing fileName)
      if (Array.isArray(resolvedLoras) && resolvedLoras.some(l => l?.id && !(l.fileName || l.version?.fileName))) {
        resolvedLoras = await Promise.all(resolvedLoras.map(async (l) => {
          if (!l?.id || l.fileName || l.version?.fileName) return l;
          try {
            const fresh = await getModelById(l.id);
            const matchedVer = (l.versionId && fresh?.versions?.find(v => v.id === l.versionId)) || fresh?.version || fresh?.versions?.[0];
            if (matchedVer?.fileName) {
              return { ...l, fileName: matchedVer.fileName, downloadUrl: matchedVer.downloadUrl || l.downloadUrl, triggerWords: l.triggerWords?.length ? l.triggerWords : (matchedVer.trainedWords || []) };
            }
          } catch {}
          return l;
        }));
      }
      if (Array.isArray(resolvedEmbeddings) && resolvedEmbeddings.some(e => e?.id && !(e.fileName || e.version?.fileName))) {
        resolvedEmbeddings = await Promise.all(resolvedEmbeddings.map(async (e) => {
          if (!e?.id || e.fileName || e.version?.fileName) return e;
          try {
            const fresh = await getModelById(e.id);
            const matchedVer = (e.versionId && fresh?.versions?.find(v => v.id === e.versionId)) || fresh?.version || fresh?.versions?.[0];
            if (matchedVer?.fileName) {
              return { ...e, fileName: matchedVer.fileName, downloadUrl: matchedVer.downloadUrl || e.downloadUrl, triggerWords: e.triggerWords?.length ? e.triggerWords : (matchedVer.trainedWords || []) };
            }
          } catch {}
          return e;
        }));
      }

      if (!isAdultMode && ['create', 'draft', 'hires', 'img2img', 'variations', 'inpaint'].includes(generationMode)) {
        const explicitWords = ['nsfw', 'nude', 'naked', 'nipple', 'porn', 'sex', 'genital', 'uncensored', 'pussy', 'penis', 'breast', 'boob', 'milf', 'topless'];
        const combinedPromptLower = [fullPrompt, ...activeRegions.map((r) => r.prompt || '')].join(' ').toLowerCase();
        const foundWord = explicitWords.find(word => combinedPromptLower.includes(word));
        if (foundWord) {
          setError(`Adult mode is disabled. Please remove explicit terms like "${foundWord}" or enable the +18 switch.`);
          setIsGenerating(false);
          return;
        }
      }

      const parsedSeed = seed === '-1' || !seed.trim()
        ? Math.floor(Math.random() * 2147483647)
        : parseInt(seed, 10);

      const basicResolved = resolveBasicGenerationSettings(activeBasicCategory, activeBasicModel, basicSpeedMode);
      const effectiveNegPrompt = isBasicMode
        ? (negativePrompt.trim() ? `${negativePrompt.trim()}, ${basicResolved.defaultNegative}` : basicResolved.defaultNegative)
        : negativePrompt;

      const params = overrideParams || {
        prompt: fullPrompt,
        negativePrompt: effectiveNegPrompt,
        width: isBasicMode ? activeBasicShape.w : aspectRatio.w,
        height: isBasicMode ? activeBasicShape.h : aspectRatio.h,
        seed: isBasicMode ? Math.floor(Math.random() * 2147483647) : parsedSeed,
        batchCount,
        steps: isBasicMode ? basicResolved.steps : steps,
        guidanceScale: isBasicMode ? basicResolved.cfg : cfg,
        isAdultMode,
        engine: imageEngine,
        baseModel: resolvedBaseModel,
        loras: resolvedLoras,
        embeddings: resolvedEmbeddings,
        sampler: isBasicMode ? basicResolved.sampler : sampler,
        schedule: isBasicMode ? basicResolved.schedule : schedule,
        generationMode: effectiveGenMode,
        sourceImage: isBasicMode ? null : sourceImage,
        denoisingStrength,
        upscaleScale,
        upscaleModel,
        enableHiresFix: isBasicMode ? true : enableHiresFix,
        hiresUpscaler: isBasicMode ? basicResolved.hiresUpscaler : hiresUpscaler,
        hiresScale: isBasicMode ? basicResolved.hiresScale : hiresScale,
        hiresSteps: isBasicMode ? basicResolved.hiresSteps : hiresSteps,
        hiresDenoising: isBasicMode ? basicResolved.hiresDenoising : hiresDenoising,
        hiresCfg: isBasicMode ? basicResolved.hiresCfg : hiresCfg,
        hiresWidth: isBasicMode ? 0 : hiresWidth,
        hiresHeight: isBasicMode ? 0 : hiresHeight,
        faceFixEngine,
        faceFixDetector,
        faceFixFidelity,
        faceFixDenoising,
        regions: activeRegions.length > 0 ? activeRegions : null,
        regionalBaseRatio,
        controlnet: isBasicMode ? null : (() => {
          const isImg2ImgMode = ['img2img', 'variations'].includes(generationMode);
          const effectiveCnImg = controlnetImage || (isImg2ImgMode ? sourceImage : null);
          if (!enableControlNet || !effectiveCnImg) return null;
          const usePreview = !controlnetSkipPreprocess
            && controlnetPreview
            && controlnetPreview.url
            && controlnetPreview.mode === controlnetMode
            && controlnetPreview.source === effectiveCnImg;
          return {
            enabled: true,
            mode: controlnetMode,
            image: usePreview ? controlnetPreview.url : effectiveCnImg,
            strength: controlnetStrength,
            guidance_start: controlnetStart,
            guidance_end: controlnetEnd,
            skip_preprocess: controlnetSkipPreprocess || Boolean(usePreview),
          };
        })()
      };

      let images = [];
      const mode = params.generationMode || generationMode;
      const shouldRunHires = mode === 'hires' || (mode === 'create' && Boolean(params.enableHiresFix));
      
      if (shouldRunHires) {
        images = await generateHiresFixAI(params, { onProgress: setProgressLabel });
      } else if (['create', 'draft'].includes(mode)) {
        images = await generateImageAI(params);
      } else if (['img2img', 'variations'].includes(mode)) {
        images = await generateImg2Img({ ...params, sourceImage: params.sourceImage, denoisingStrength: mode === 'variations' ? 0.7 : params.denoisingStrength });
      } else if (mode === 'upscale') {
        images = await upscaleImage({ sourceImage: params.sourceImage, scale: params.upscaleScale || 2, upscalerName: params.upscaleModel || 'R-ESRGAN 4x+ Anime6B' });
      } else if (mode === 'facefix') {
        images = await faceFixImage({
          sourceImage: params.sourceImage,
          prompt: params.prompt,
          engine: params.faceFixEngine,
          detector: params.faceFixDetector,
          fidelity: params.faceFixFidelity,
          denoisingStrength: params.faceFixDenoising,
          baseModel: params.baseModel,
          civitaiApiKey: localStorage.getItem('omnigen_civitai_key') || '',
        });
      }

      // ------------------------------------
      // Auto Face Fix Logic
      // ------------------------------------
      if (autoFaceFix && ['create', 'draft', 'hires', 'img2img', 'variations'].includes(mode)) {
        const p = (params.prompt || "").toLowerCase();
        // Skip if landscape/scenery
        if (!p.includes("landscape") && !p.includes("scenery") && !p.includes("empty room") && !p.includes("city streets")) {
          // Determine engine: CodeFormer for photorealistic, Crop-and-Paste ADetailer for anime/stylized
          let engine = 'ADetailer';
          if (p.includes('photo') || p.includes('realistic') || p.includes('8k') || p.includes('raw') || (params.baseModel?.tags && params.baseModel.tags.some(t => t.toLowerCase() === 'photorealistic'))) {
            engine = 'CodeFormer';
          }
          setProgressLabel(`Running Auto Face Fix (${engine})...`);
          
          let faceFixedImages = [];
          for (let img of images) {
            try {
              const fixed = await faceFixImage({ 
                sourceImage: img.url, 
                prompt: params.prompt, 
                engine: engine,
                detector: 'face_anime',
                fidelity: 0.72,
                denoisingStrength: 0.38,
                baseModel: params.baseModel, 
                civitaiApiKey: localStorage.getItem('omnigen_civitai_key') || '',
                regions: params.regions || null,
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
      const savedAssets = (await addGeneratedAssets(timestampedImages)) || timestampedImages;
      setResults(savedAssets);
      if (savedAssets && savedAssets.length) {
        incrementGeneratedCount(savedAssets.length);
        notifyGenerationDone({
          title: '✨ Image Generated!',
          body: `Successfully generated ${savedAssets.length} image${savedAssets.length > 1 ? 's' : ''}!`,
          count: savedAssets.length
        });
      }
      
      const warnedImage = timestampedImages.find(img => img.hasWarning);
      if (warnedImage) {
        setError("⚠️ Quality Warning: " + warnedImage.warningReason);
      }
      
    } catch (err) {
      if (!isCancelledError(err)) setError(err);
    } finally {
      setGenerationProgressListener(null);
      setIsGenerating(false);
      setProgressLabel('');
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
    setProgressLabel('');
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
      setGenerationProgressListener(null);
      setIsGenerating(false);
      setProgressLabel('');
    }
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col @[880px]/main:flex-row gap-4 @[880px]/main:gap-5 p-3 sm:p-4 @[880px]/main:p-5 overflow-y-auto @[880px]/main:overflow-hidden pb-24 md:pb-5 bg-[var(--surface-0)] relative">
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
            if (isBasicMode) {
              const basicResolved = resolveBasicGenerationSettings(activeBasicCategory, activeBasicModel, basicSpeedMode);
              setQueuedParams({
                prompt: applyBasicTriggerWords(prompt.trim(), activeBasicModel, activeBasicStyle),
                negativePrompt: negativePrompt.trim() ? `${negativePrompt.trim()}, ${basicResolved.defaultNegative}` : basicResolved.defaultNegative,
                width: activeBasicShape.w,
                height: activeBasicShape.h,
                seed: Math.floor(Math.random() * 2147483647),
                batchCount,
                steps: basicResolved.steps,
                guidanceScale: basicResolved.cfg,
                isAdultMode,
                engine: imageEngine,
                baseModel: activeBasicBasePayload,
                loras: buildBasicModeLoras(activeBasicModel, activeBasicStyle, basicSpeedMode),
                embeddings: [],
                sampler: basicResolved.sampler,
                schedule: basicResolved.schedule,
                generationMode: 'create',
                enableHiresFix: true,
                hiresUpscaler: basicResolved.hiresUpscaler,
                hiresScale: basicResolved.hiresScale,
                hiresSteps: basicResolved.hiresSteps,
                hiresDenoising: basicResolved.hiresDenoising,
                hiresCfg: basicResolved.hiresCfg,
                faceFixEngine,
              });
              return;
            }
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

      {/* Left Panel: Controls — adapts via container query so iPad portrait / Split View / Stage Manager never squish the canvas */}
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="flex flex-col gap-5 w-full @[880px]/main:w-[370px] @[1080px]/main:w-[410px] @[1280px]/main:w-[450px] flex-shrink-0 @[880px]/main:overflow-y-auto z-10 glass-panel border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 backdrop-blur-md rounded-[22px] p-4 sm:p-5 @[1080px]/main:p-6 shadow-xl relative scrollbar-hide"
      >
        
        {/* Mode Selector (Pro Mode only) */}
        {!isBasicMode && (
          <motion.div variants={itemVariants}>
            <GenerationModeSelector currentMode={generationMode} onSelectMode={handleModeSelect} />
          </motion.div>
        )}

        {/* Basic Mode Guided Controls (Category -> 5 Looks -> 0/1 Style -> 3 Shapes -> Optional Face Fix) */}
        {isBasicMode && (
          <motion.div variants={itemVariants}>
            <BasicModeControls
              categoryId={basicCategory}
              onSelectCategory={setBasicCategory}
              modelId={basicModelId}
              onSelectModel={setBasicModelId}
              styleId={basicStyleId}
              onSelectStyle={setBasicStyleId}
              aspectId={basicAspectId}
              onSelectAspect={setBasicAspectId}
              speedMode={basicSpeedMode}
              onSelectSpeedMode={setBasicSpeedMode}
              batchCount={batchCount}
              setBatchCount={setBatchCount}
              autoFaceFix={autoFaceFix}
              setAutoFaceFix={setAutoFaceFix}
            />
          </motion.div>
        )}

        {/* Upload Zone (conditionally shown — Pro Mode only) */}
        {!isBasicMode && ['variations', 'img2img', 'upscale', 'facefix'].includes(generationMode) && (
          <motion.div variants={itemVariants}>
            <ImageUploadZone 
              label={generationMode === 'upscale' ? 'Image to Upscale' : (generationMode === 'facefix' ? 'Image to Fix' : 'Source Image')} 
              value={sourceImage} 
              onChange={setSourceImage} 
            />
          </motion.div>
        )}

        {/* Inpaint Canvas (Pro Mode only) */}
        {!isBasicMode && generationMode === 'inpaint' && (
          <motion.div variants={itemVariants}>
            <InpaintCanvas
              sourceImage={sourceImage}
              onChangeSource={(img) => { setSourceImage(img); setMaskImage(null); }}
              onMaskChange={setMaskImage}
            />
          </motion.div>
        )}

        {/* Denoising Strength for Img2Img (Pro Mode only) */}
        {!isBasicMode && generationMode === 'img2img' && (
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

        {/* Hires. fix Panel (Pro Mode only — always locked ON in Basic Mode) */}
        {!isBasicMode && (generationMode === 'create' || generationMode === 'hires') && (() => {
          const isHiresActive = generationMode === 'hires' || enableHiresFix;
          const baseW = aspectRatio?.w || 1024;
          const baseH = aspectRatio?.h || 1024;
          const rawW = hiresWidth > 0 ? hiresWidth : baseW * hiresScale;
          const rawH = hiresHeight > 0 ? hiresHeight : baseH * hiresScale;
          const cap = Math.max(rawW, rawH) > 2048 ? 2048 / Math.max(rawW, rawH) : 1;
          const outW = Math.max(512, Math.round((rawW * cap) / 64) * 64);
          const outH = Math.max(512, Math.round((rawH * cap) / 64) * 64);

          return (
            <motion.div
              variants={itemVariants}
              className={`shrink-0 rounded-xl border transition-colors ${
                isHiresActive
                  ? 'bg-[var(--surface-0)] border-purple-500/40'
                  : 'bg-[var(--surface-0)] border-[var(--border-subtle)]'
              }`}
            >
              {/* Collapsible Header Bar (A1111 / Forge style) */}
              <div
                onClick={() => {
                  if (generationMode === 'create') setEnableHiresFix(!enableHiresFix);
                }}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                  generationMode === 'create' ? 'cursor-pointer hover:bg-[var(--surface-2)]/60' : ''
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={isHiresActive}
                    disabled={generationMode === 'hires'}
                    onChange={(e) => {
                      e.stopPropagation();
                      if (generationMode === 'create') setEnableHiresFix(e.target.checked);
                    }}
                    className="w-4 h-4 rounded accent-purple-500 cursor-pointer"
                  />
                  <span className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Hires. fix
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono">
                  <span style={{ color: 'var(--text-tertiary)' }}>
                    from <strong style={{ color: 'var(--text-secondary)' }}>{baseW}×{baseH}</strong> to{' '}
                    <strong className="text-purple-400">{outW}×{outH}</strong>
                  </span>
                  {generationMode === 'create' && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${isHiresActive ? 'rotate-180 text-purple-400' : ''}`}
                      style={{ color: isHiresActive ? undefined : 'var(--text-tertiary)' }}
                    />
                  )}
                </div>
              </div>

              {/* Expanded Controls */}
              {isHiresActive && (
                <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border-subtle)] space-y-3">
                  {/* Upscaler */}
                  <div>
                    <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--text-tertiary)' }}>
                      Upscaler
                    </label>
                    <CustomSelect
                      value={hiresUpscaler}
                      onChange={(val) => setHiresUpscaler(val)}
                      options={[
                        { label: 'R-ESRGAN 4x+ Anime6B (Crisp Anime)', value: 'R-ESRGAN 4x+ Anime6B' },
                        { label: '4x_foolhardy_Remacri (Balanced Detail)', value: '4x_foolhardy_Remacri' },
                        { label: '4x-UltraSharp (Sharp Textures)', value: '4x-UltraSharp' },
                        { label: 'R-ESRGAN 4x+ (Realistic)', value: 'R-ESRGAN 4x+' },
                        { label: 'Lanczos (Fastest / No Extra Model)', value: 'Lanczos' },
                      ]}
                      className="bg-[var(--surface-2)]"
                    />
                  </div>

                  {/* Row: Upscale By & Denoising Strength */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                          Upscale by
                        </label>
                        <span className="text-[11px] font-mono text-purple-300">{Number(hiresScale).toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min="1.1"
                        max="2.0"
                        step="0.05"
                        value={hiresScale}
                        onChange={(e) => {
                          setHiresScale(parseFloat(e.target.value));
                          if (hiresWidth || hiresHeight) {
                            setHiresWidth(0);
                            setHiresHeight(0);
                          }
                        }}
                        className="w-full h-1.5 accent-purple-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-medium flex items-center gap-1" style={{ color: 'var(--text-tertiary)' }}>
                          Denoising strength
                          <Tooltip text="0.35–0.45 sharpens eyes, hair, and fine details while keeping the exact Pass 1 composition.">
                            <HelpCircle className="w-3 h-3 text-slate-500 cursor-help" />
                          </Tooltip>
                        </label>
                        <span className="text-[11px] font-mono text-purple-300">{Number(hiresDenoising).toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.1"
                        max="0.8"
                        step="0.05"
                        value={hiresDenoising}
                        onChange={(e) => setHiresDenoising(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-purple-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Row: Hires Steps & Hires CFG Scale */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                          Hires steps
                        </label>
                        <span className="text-[11px] font-mono text-purple-300">
                          {hiresSteps > 0 ? hiresSteps : 'Auto (0)'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="40"
                        step="1"
                        value={hiresSteps}
                        onChange={(e) => setHiresSteps(parseInt(e.target.value, 10))}
                        className="w-full h-1.5 accent-purple-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                          Hires CFG Scale
                        </label>
                        <span className="text-[11px] font-mono text-purple-300">
                          {hiresCfg > 0 ? Number(hiresCfg).toFixed(1) : 'Auto (0)'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="12"
                        step="0.5"
                        value={hiresCfg}
                        onChange={(e) => setHiresCfg(parseFloat(e.target.value))}
                        className="w-full h-1.5 accent-purple-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Row: Optional Exact Resize Width / Height Override */}
                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[var(--border-subtle)]/60">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                          Resize width to
                        </label>
                        <span className="text-[10px] font-mono" style={{ color: 'var(--text-secondary)' }}>
                          {hiresWidth > 0 ? hiresWidth : '0'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="2048"
                        step="64"
                        value={hiresWidth}
                        onChange={(e) => setHiresWidth(parseInt(e.target.value, 10))}
                        className="w-full h-1 accent-purple-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                          Resize height to
                        </label>
                        <span className="text-[10px] font-mono" style={{ color: 'var(--text-secondary)' }}>
                          {hiresHeight > 0 ? hiresHeight : '0'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="2048"
                        step="64"
                        value={hiresHeight}
                        onChange={(e) => setHiresHeight(parseInt(e.target.value, 10))}
                        className="w-full h-1 accent-purple-500 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          );
        })()}

        {/* ControlNet Panel (Pro Mode only) */}
        {!isBasicMode && ['create', 'hires', 'img2img', 'variations'].includes(generationMode) && (
          <ControlNetPanel
            itemVariants={itemVariants}
            enabled={enableControlNet}
            setEnabled={setEnableControlNet}
            mode={controlnetMode}
            setMode={setControlnetMode}
            strength={controlnetStrength}
            setStrength={setControlnetStrength}
            startStep={controlnetStart}
            setStartStep={setControlnetStart}
            endStep={controlnetEnd}
            setEndStep={setControlnetEnd}
            skipPreprocess={controlnetSkipPreprocess}
            setSkipPreprocess={setControlnetSkipPreprocess}
            controlImage={controlnetImage}
            setControlImage={setControlnetImage}
            fallbackSourceImage={['img2img', 'variations'].includes(generationMode) ? sourceImage : null}
            previewImage={controlnetPreview}
            setPreviewImage={setControlnetPreview}
            width={aspectRatio?.w || 1024}
            height={aspectRatio?.h || 1024}
            baseModel={baseModel}
          />
        )}

        {/* Multi-Character Studio (Available in both Basic & Pro Modes) */}
        {(isBasicMode || ['create', 'hires', 'img2img', 'variations'].includes(generationMode)) && (
          <MultiCharacterPanel
            itemVariants={itemVariants}
            enabled={enableMultiCharacter}
            setEnabled={setEnableMultiCharacter}
            regions={characterRegions}
            setRegions={setCharacterRegions}
            baseRatio={regionalBaseRatio}
            setBaseRatio={setRegionalBaseRatio}
            width={isBasicMode ? activeBasicShape.w : (aspectRatio?.w || 1024)}
            height={isBasicMode ? activeBasicShape.h : (aspectRatio?.h || 1024)}
            baseModel={isBasicMode ? activeBasicBasePayload : baseModel}
          />
        )}

        {/* Engine & Controls for Face Fix (Pro Mode only) */}
        {!isBasicMode && generationMode === 'facefix' && (
          <motion.div variants={itemVariants} className="shrink-0 p-3.5 rounded-xl bg-[var(--surface-0)] border border-[var(--border-subtle)] space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-medium flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  {t('generate.faceFixEngine', 'Face Fix Engine')}
                  <Tooltip text="CodeFormer excels on realistic portraits with adjustable fidelity. ADetailer crops and inpaints faces, eyes, or hands in your model's exact art style (best for Anime). GFPGAN is the fastest lightweight restorer.">
                    <HelpCircle className="w-3.5 h-3.5 text-slate-500 cursor-help" />
                  </Tooltip>
                </label>
              </div>
              <CustomSelect
                value={faceFixEngine}
                onChange={(val) => setFaceFixEngine(val)}
                options={[
                  { label: 'CodeFormer (Best Realistic)', value: 'CodeFormer' },
                  { label: 'ADetailer (Anime / Face / Eyes / Hands)', value: 'ADetailer' },
                  { label: 'GFPGAN (Fast Lightweight)', value: 'GFPGAN' },
                ]}
                className="bg-[var(--surface-2)]"
              />
            </div>

            {faceFixEngine === 'ADetailer' ? (
              <>
                <div>
                  <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                    Target Region (YOLO Detector)
                  </label>
                  <CustomSelect
                    value={faceFixDetector}
                    onChange={(val) => setFaceFixDetector(val)}
                    options={[
                      { label: 'Anime & Universal Face (v2)', value: 'face_anime' },
                      { label: 'Realistic Face (High Accuracy)', value: 'face_real' },
                      { label: 'Eyes Only', value: 'eyes' },
                      { label: 'Hands & Fingers', value: 'hands' },
                    ]}
                    className="bg-[var(--surface-2)]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                      Inpaint Strength (Denoising)
                    </label>
                    <span className="text-[11px] font-mono text-purple-300">{Number(faceFixDenoising).toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.2"
                    max="0.7"
                    step="0.05"
                    value={faceFixDenoising}
                    onChange={e => setFaceFixDenoising(parseFloat(e.target.value))}
                    className="w-full h-1.5 accent-purple-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                    <span>Subtle polish</span>
                    <span>Redraw warped features</span>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                    {faceFixEngine === 'CodeFormer' ? 'Fidelity Weight (w)' : 'Restoration Blend'}
                  </label>
                  <span className="text-[11px] font-mono text-purple-300">{Number(faceFixFidelity).toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="1.0"
                  step="0.05"
                  value={faceFixFidelity}
                  onChange={e => setFaceFixFidelity(parseFloat(e.target.value))}
                  className="w-full h-1.5 accent-purple-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                  <span>Strong fix</span>
                  <span>Balanced (0.7)</span>
                  <span>Preserve identity</span>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* Engine Selection (Pro Mode only) */}
        {!isBasicMode && !['upscale', 'facefix', 'interrogate'].includes(generationMode) && (
          <motion.div variants={itemVariants}>
            <EngineSelector 
              engines={IMAGE_ENGINES} 
              selectedEngineId={imageEngine} 
              onSelectEngine={setImageEngine} 
              label={t('generate.baseEngine', 'Base Inference Engine')}
            />
          </motion.div>
        )}

        {/* Model Selection (Pro Mode only) */}
        {!isBasicMode && !['upscale', 'facefix', 'interrogate'].includes(generationMode) && !isEngineClosed(imageEngine) && (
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

        {/* Prompt (hidden for upscale in Pro Mode) */}
        {(isBasicMode || (generationMode !== 'upscale' && generationMode !== 'interrogate')) && (
          <motion.div variants={itemVariants} id="tour-prompt-box">
            <PromptEditor
              prompt={prompt}
              setPrompt={setPrompt}
              negativePrompt={negativePrompt}
              setNegativePrompt={setNegativePrompt}
              baseModel={isBasicMode ? activeBasicBasePayload : baseModel}
            />
          </motion.div>
        )}

        {/* Batch Count (Pro Mode only) */}
        {!isBasicMode && !['upscale', 'facefix', 'interrogate'].includes(generationMode) && (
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

        {/* Settings Button (Pro Mode only) */}
        {!isBasicMode && !['upscale', 'facefix', 'interrogate'].includes(generationMode) && (
          <motion.div variants={itemVariants} id="tour-pro-settings-btn">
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
        <motion.div id="tour-generate-button" variants={itemVariants} className="pt-2 space-y-2">
          {isGenerating && progressLabel && (
            <div className="px-3 py-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-[11px] font-medium text-purple-300 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">{progressLabel}</span>
            </div>
          )}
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
              disabled={generationMode !== 'upscale' && generationMode !== 'facefix' && generationMode !== 'interrogate' && !prompt.trim() && !hasActiveCharacterRegions}
              className="btn btn-primary btn-primary-glow w-full py-4 rounded-xl text-[15px] font-bold tracking-wide disabled:opacity-40 disabled:cursor-not-allowed shadow-xl shadow-purple-500/20 flex items-center justify-center gap-2"
            >
              <ImageIcon className="w-5 h-5" />
              {generationMode === 'upscale' ? 'Upscale Image' : (generationMode === 'facefix' ? 'Fix Faces' : (generationMode === 'interrogate' ? 'Extract Prompt' : (generationMode === 'hires' ? 'Generate Hires Fix' : t('generate.generateBtn', 'Generate'))))}
            </button>
          )}
        </motion.div>
      </motion.div>

      {/* Right Panel: Output */}
      <div className="flex-1 min-w-0 min-h-[340px] @[880px]/main:min-h-0 @[880px]/main:overflow-y-auto z-10">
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
                savedProfile={baseModel && modelProfiles[baseModel.id] ? (() => {
                  const raw = modelProfiles[baseModel.id];
                  const std = getArchitectureDefaultPreset(baseModel);
                  const norm = normalizeSamplerAndSchedule(raw.sampler || std.sampler, raw.schedule || std.schedule);
                  return {
                    id: 'saved',
                    label: t('generate.savedPreset', 'Saved'),
                    steps: raw.steps || std.steps,
                    cfg: raw.cfg ?? std.cfg,
                    sampler: norm.sampler,
                    schedule: norm.schedule,
                  };
                })() : null}
                creatorPreset={resolveCreatorPresetForModel(baseModel)}
                standardPreset={baseModel ? getArchitectureDefaultPreset(baseModel) : null}
                onApplyPreset={applyPresetValues}
                onSaveProfile={() => {
                  if (!baseModel?.id) return;
                  const norm = normalizeSamplerAndSchedule(sampler, schedule);
                  const payload = { steps, cfg, sampler: norm.sampler, schedule: norm.schedule };
                  saveModelProfile(baseModel.id, payload);
                  const newProfiles = { ...modelProfiles, [baseModel.id]: payload };
                  updateProfile({ modelProfiles: newProfiles });
                }}
                onDeleteProfile={() => {
                  if (!baseModel?.id) return;
                  deleteModelProfile(baseModel.id);
                  const newProfiles = { ...modelProfiles };
                  delete newProfiles[baseModel.id];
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
