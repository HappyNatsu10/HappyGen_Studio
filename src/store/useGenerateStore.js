import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const DEFAULT_NEGATIVE = "lowres, bad anatomy, bad hands, text, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality, normal quality, jpeg artifacts, signature, watermark, username, blurry";

const useGenerateStore = create(persist((set) => ({
  generationMode: 'create',
  setGenerationMode: (mode) => set({ generationMode: mode }),

  isGenerating: false,
  setIsGenerating: (isGenerating) => set({ isGenerating }),
  generationQueue: [],
  addToQueue: (task) => set((state) => ({ generationQueue: [...state.generationQueue, task] })),
  shiftQueue: () => set((state) => ({ generationQueue: state.generationQueue.slice(1) })),
  
  prompt: '',
  setPrompt: (prompt) => set((state) => ({ 
    prompt: typeof prompt === 'function' ? prompt(state.prompt) : prompt 
  })),

  negativePrompt: DEFAULT_NEGATIVE,
  setNegativePrompt: (negativePrompt) => set({ negativePrompt }),

  aspectRatio: { label: 'Square (1024 x 1024)', value: '1:1', w: 1024, h: 1024 },
  setAspectRatio: (aspectRatio) => set({ aspectRatio }),

  qualityPreset: 'quality',
  setQualityPreset: (qualityPreset) => set({ qualityPreset }),

  steps: 20,
  setSteps: (steps) => set({ steps }),

  cfg: 6.5,
  setCfg: (cfg) => set({ cfg }),

  seed: '-1',
  setSeed: (seed) => set({ seed }),

  batchCount: 1,
  setBatchCount: (batchCount) => set({ batchCount }),

  sampler: 'Euler a',
  setSampler: (sampler) => set({ sampler }),

  schedule: 'Automatic',
  setSchedule: (schedule) => set({ schedule }),

  denoisingStrength: 0.5,
  setDenoisingStrength: (denoisingStrength) => set({ denoisingStrength }),

  upscaleScale: 2,
  setUpscaleScale: (upscaleScale) => set({ upscaleScale }),

  upscaleModel: 'R-ESRGAN 4x+ Anime6B',
  setUpscaleModel: (upscaleModel) => set({ upscaleModel }),

  hiresScale: 1.5,
  setHiresScale: (hiresScale) => set({ hiresScale }),

  enableHiresFix: false,
  setEnableHiresFix: (enableHiresFix) => set({ enableHiresFix }),

  hiresUpscaler: 'R-ESRGAN 4x+ Anime6B',
  setHiresUpscaler: (hiresUpscaler) => set({ hiresUpscaler }),

  hiresSteps: 0,
  setHiresSteps: (hiresSteps) => set({ hiresSteps }),

  hiresDenoising: 0.4,
  setHiresDenoising: (hiresDenoising) => set({ hiresDenoising }),

  hiresCfg: 0,
  setHiresCfg: (hiresCfg) => set({ hiresCfg }),

  hiresWidth: 0,
  setHiresWidth: (hiresWidth) => set({ hiresWidth }),

  hiresHeight: 0,
  setHiresHeight: (hiresHeight) => set({ hiresHeight }),

  faceFixEngine: 'CodeFormer',
  setFaceFixEngine: (faceFixEngine) => set({ faceFixEngine }),

  faceFixDetector: 'face_anime',
  setFaceFixDetector: (faceFixDetector) => set({ faceFixDetector }),

  faceFixFidelity: 0.7,
  setFaceFixFidelity: (faceFixFidelity) => set({ faceFixFidelity }),

  faceFixDenoising: 0.4,
  setFaceFixDenoising: (faceFixDenoising) => set({ faceFixDenoising }),

  autoFaceFix: false,
  setAutoFaceFix: (autoFaceFix) => set({ autoFaceFix }),

  enableControlNet: false,
  setEnableControlNet: (enableControlNet) => set({ enableControlNet }),

  controlnetMode: 'openpose',
  setControlnetMode: (controlnetMode) => set({ controlnetMode }),

  controlnetStrength: 0.75,
  setControlnetStrength: (controlnetStrength) => set({ controlnetStrength }),

  controlnetStart: 0.0,
  setControlnetStart: (controlnetStart) => set({ controlnetStart }),

  controlnetEnd: 1.0,
  setControlnetEnd: (controlnetEnd) => set({ controlnetEnd }),

  controlnetSkipPreprocess: false,
  setControlnetSkipPreprocess: (controlnetSkipPreprocess) => set({ controlnetSkipPreprocess }),

  enableMultiCharacter: false,
  setEnableMultiCharacter: (enableMultiCharacter) => set({ enableMultiCharacter }),

  characterRegions: [
    { id: 'char-1', label: 'Character 1', prompt: '', x: 0.0, y: 0.0, w: 0.5, h: 1.0, weight: 1.0, feather: 0.1 },
    { id: 'char-2', label: 'Character 2', prompt: '', x: 0.5, y: 0.0, w: 0.5, h: 1.0, weight: 1.0, feather: 0.1 },
  ],
  setCharacterRegions: (characterRegions) => set((state) => ({
    characterRegions: typeof characterRegions === 'function' ? characterRegions(state.characterRegions) : characterRegions,
  })),

  regionalBaseRatio: 0.25,
  setRegionalBaseRatio: (regionalBaseRatio) => set({ regionalBaseRatio }),

  // Basic Mode dedicated selections (kept separate from Pro Mode's CivitAI picks & LoRA stack)
  basicCategory: 'realistic',
  setBasicCategory: (basicCategory) => set({ basicCategory, basicStyleId: null }),
  basicSpeedMode: 'fast',
  setBasicSpeedMode: (basicSpeedMode) => set({ basicSpeedMode }),

  basicModelId: 'basic-realvis-xl',
  setBasicModelId: (basicModelId) => set({ basicModelId, basicStyleId: null }),

  basicStyleId: null,
  setBasicStyleId: (basicStyleId) => set({ basicStyleId }),

  basicAspectId: 'portrait',
  setBasicAspectId: (basicAspectId) => set({ basicAspectId }),

}), { name: 'omnigen-generate-storage' }));

export default useGenerateStore;
