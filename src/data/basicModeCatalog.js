/**
 * Curated, 100% Free, Distortion-Free Model & Style Catalog for HappyGen Studio Basic Mode.
 * Every checkpoint & LoRA below is verified Public & Free on CivitAI (no Paid / Early Access)
 * and architecture-matched so Basic Mode users never hit broken downloads or mismatched LoRAs.
 */

export const BASIC_ASPECT_RATIOS = [
  {
    id: 'portrait',
    label: 'Portrait',
    ratio: '2:3',
    hint: 'Best for people & posters',
    w: 832,
    h: 1216,
  },
  {
    id: 'square',
    label: 'Square',
    ratio: '1:1',
    hint: 'Balanced profile & icons',
    w: 1024,
    h: 1024,
  },
  {
    id: 'landscape',
    label: 'Landscape',
    ratio: '3:2',
    hint: 'Wide scenes & wallpapers',
    w: 1216,
    h: 832,
  },
];

// Silent background detailer LoRAs — automatically applied on Realistic models
// (and kept completely hidden from the Basic Mode UI)
const SILENT_SDXL_DETAILER = {
  id: 122359,
  versionId: 135867,
  name: 'Detail Tweaker XL',
  fileName: 'add-detail-xl.safetensors',
  downloadUrl: 'https://civitai.com/api/download/models/135867?fileId=99264',
  baseModel: 'SDXL 1.0',
  weight: 0.35,
  triggerWords: [],
};

// Official public Hugging Face DMD2 4-step fp16 distillation LoRA (100% open download, zero API key)
// Works cleanly across all SDXL 1.0 & Illustrious checkpoints in Basic Mode when Speed = 'fast'
export const SILENT_DMD2_SPEED_LORA = {
  id: 'dmd2-sdxl-4step-fp16',
  name: 'DMD2 Speed Boost',
  fileName: 'dmd2_sdxl_4step_lora_fp16.safetensors',
  downloadUrl: 'https://huggingface.co/tianweiy/DMD2/resolve/main/dmd2_sdxl_4step_lora_fp16.safetensors',
  baseModel: 'SDXL 1.0',
  weight: 0.7,
  triggerWords: [],
};

export const BASIC_FAST_SETTINGS = {
  sampler: 'LCM',
  schedule: 'Automatic',
  steps: 8,
  cfg: 1.6,
  hiresSteps: 8,
  hiresCfg: 1.6,
  hiresDenoising: 0.4,
};

// ── Curated Architecture-Matched Styles (5 per category, pick 0 or 1) ──

const REALISTIC_STYLES = [
  {
    id: 'real-candid',
    label: 'Candid Photo',
    tagline: 'Natural unedited camera look',
    modelId: 2973823,
    versionId: 3370283,
    fileName: 'Amateur_v1.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/3370283',
    baseModel: 'SDXL 1.0',
    weight: 0.55,
    triggerWords: [],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/996443bd-d6b5-44ed-a309-7f0b6e836dff/width=320/144228748.jpeg',
  },
  {
    id: 'real-cinematic',
    label: 'Movie Still',
    tagline: 'Dramatic cinema lighting & framing',
    modelId: 120663,
    versionId: 131991,
    fileName: 'JuggerCineXL2.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/131991?fileId=95870',
    baseModel: 'SDXL 1.0',
    weight: 0.6,
    triggerWords: ['Movie Still', 'Cinematic'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/60a7446c-62ee-4238-8687-dffa7324f844/width=320/1844260.jpeg',
  },
  {
    id: 'real-analog',
    label: 'Vintage Film',
    tagline: 'Warm 35mm analog film grain',
    modelId: 158945,
    versionId: 180569,
    fileName: 'SDXL_FILM_PHOTOGRAPHY_STYLE_BetaV0.4.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/180569',
    baseModel: 'SDXL 1.0',
    weight: 0.6,
    triggerWords: ['film photography style'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/8068f6f4-7031-4c7f-a918-fa87dd2f51c0/width=320/2923439.jpeg',
  },
  {
    id: 'real-golden',
    label: 'Golden Hour',
    tagline: 'Warm sunset sunlight & glow',
    modelId: 188248,
    versionId: 211400,
    fileName: 'polyhedron_golden_hour_000006.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/211400',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: ['golden hour'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a1baa7ec-fe0e-4502-9100-c9b61ab43bad/width=320/3368831.jpeg',
  },
  {
    id: 'real-moody',
    label: 'Moody Contrast',
    tagline: 'Dramatic shadows & rich studio light',
    modelId: 295530,
    versionId: 332071,
    fileName: 'zavy-cntrst-sdxl.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/332071',
    baseModel: 'SDXL 1.0',
    weight: 0.55,
    triggerWords: ['chiaroscuro'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a4deede0-d365-4b9e-b572-2a1ef2abd312/width=320/6341888.jpeg',
  },
];

const ANIME_STYLES = [
  {
    id: 'anime-manga-ink',
    label: 'Manga Ink',
    tagline: 'Bold inked manga panels & crisp lines',
    modelId: 2343280,
    versionId: 2635770,
    fileName: 'Manga_style.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/2635770',
    baseModel: 'Illustrious',
    weight: 0.65,
    triggerWords: ['Manga style', 'strong lines'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/0f682815-85a1-42c5-87e0-077901799c0a/width=320/119196843.jpeg',
  },
  {
    id: 'anime-watercolor',
    label: 'Soft Watercolor',
    tagline: 'Delicate pastel ink & light wash',
    modelId: 176554,
    versionId: 959419,
    fileName: 'USNR STYLE_XL_lokr.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/959419',
    baseModel: 'Illustrious',
    weight: 0.65,
    triggerWords: ['usnr'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/42d872a7-acd3-43bb-b203-258b5a281567/width=320/34753131.jpeg',
  },
  {
    id: 'anime-niji',
    label: 'Vibrant Niji',
    tagline: 'Colorful modern stylized anime art',
    modelId: 1261988,
    versionId: 2336579,
    fileName: 'niji_and_midj_mix217.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/2336579',
    baseModel: 'Illustrious',
    weight: 0.6,
    triggerWords: [],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/76fd71aa-580f-465c-8c4d-c6d949516136/width=320/107230329.jpeg',
  },
  {
    id: 'anime-semireal',
    label: 'Semi-Real Niji',
    tagline: 'Polished 2.5D illustrated anime',
    modelId: 534506,
    versionId: 2854725,
    fileName: 'Niji_Semi_realism_F_N_R_epoch_10.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/2854725?fileId=2740836',
    baseModel: 'Illustrious',
    weight: 0.6,
    triggerWords: ['SemiFrealism'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/fd582376-b9d2-460a-afe8-3e8dba39d419/width=320/127386155.jpeg',
  },
  {
    id: 'anime-artistic',
    label: 'Artistic Painterly',
    tagline: 'Expressive brushwork & dramatic lighting',
    modelId: 1586542,
    versionId: 2536829,
    fileName: 'Anime_artistic_2.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/2536829',
    baseModel: 'Illustrious',
    weight: 0.6,
    triggerWords: ['Art8st'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/e276323f-0a05-4936-bd77-ec06f091398d/width=320/115199387.jpeg',
  },
];

const CARTOON_STYLES = [
  {
    id: 'cartoon-ghibli',
    label: 'Hand-Painted Film',
    tagline: 'Warm Ghibli-inspired animation art',
    modelId: 137562,
    versionId: 221390,
    fileName: 'StudioGhibli.Redmond-StdGBRRedmAF-StudioGhibli.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/221390?fileId=170596',
    baseModel: 'SDXL 1.0',
    weight: 0.7,
    triggerWords: ['Studio Ghibli'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/81ba5f5e-bf93-4ce1-b500-18eb6899e92c/width=320/3546707.jpeg',
  },
  {
    id: 'cartoon-storybook',
    label: 'Picture Book',
    tagline: 'Soft children’s storybook illustration',
    modelId: 176435,
    versionId: 198105,
    fileName: 'flat childrenXX.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/198105?fileId=151647',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: ["children's picture books"],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/d83accc9-1e8d-493b-b924-ce738e999c28/width=320/3155582.jpeg',
  },
  {
    id: 'cartoon-comic',
    label: 'Comic Book',
    tagline: 'Bold inked comic book artwork',
    modelId: 262880,
    versionId: 305491,
    fileName: 'EldritchComicsXL1.2.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/305491',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: ['comic book'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/09e5cda5-31bb-4601-8e71-462b1ebc7ba6/width=320/5678307.jpeg',
  },
  {
    id: 'cartoon-doodle',
    label: 'Cute Doodle',
    tagline: 'Playful clean hand-drawn cartoon art',
    modelId: 132578,
    versionId: 190859,
    fileName: 'cutedoodle_XL-000012.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/190859',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: ['cute doodle'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a080783e-b6d4-4b63-ba57-4e7f7b1a6955/width=320/3050046.jpeg',
  },
  {
    id: 'cartoon-pixel',
    label: 'Pixel Art',
    tagline: 'Crisp retro game sprite artwork',
    modelId: 120096,
    versionId: 135931,
    fileName: 'pixel-art-xl-v1.1.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/135931?fileId=99321',
    baseModel: 'SDXL 1.0',
    weight: 0.75,
    triggerWords: [],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/0770e5fc-4260-4e3c-a0ee-bf2253028e9f/width=320/1918193.jpeg',
  },
];

const THREED_STYLES = [
  {
    id: '3d-render',
    label: 'Polished 3D Render',
    tagline: 'Smooth studio CGI materials & lighting',
    modelId: 194138,
    versionId: 218206,
    fileName: '3DRedmond-3DRenderStyle-3DRenderAF.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/218206?fileId=168019',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: ['3D Render Style'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/013e513c-3592-4cc1-9fb5-715133e676b5/width=320/3489002.jpeg',
  },
  {
    id: '3d-movie',
    label: '3D Animated Movie',
    tagline: 'Expressive animated film characters',
    modelId: 121932,
    versionId: 132727,
    fileName: 'Samaritan 3d Cartoon SDXL.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/132727?fileId=96532',
    baseModel: 'SDXL 1.0',
    weight: 0.6,
    triggerWords: [],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/cd89a49e-6a18-44c0-9404-43bafbd2b009/width=320/1859186.jpeg',
  },
  {
    id: '3d-sculpt',
    label: 'Sculpted 3D',
    tagline: 'Rich stylized 3D depth & shading',
    modelId: 119303,
    versionId: 129573,
    fileName: '3D XL.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/129573',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: [],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/4737f0a6-cbf1-4ce3-961e-f33069cee08d/width=320/1795369.jpeg',
  },
  {
    id: '3d-diorama',
    label: 'Miniature World',
    tagline: 'Cute isometric 3D diorama scenes',
    modelId: 118775,
    versionId: 255347,
    fileName: 'Stylized_Setting_SDXL.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/255347?fileId=198054',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: ['Isometric_Setting'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/b11a37d1-4cb1-47da-8b34-64633e428de5/width=320/5179048.jpeg',
  },
  {
    id: '3d-retro',
    label: 'Retro 3D Game',
    tagline: 'Classic nostalgic low-poly console look',
    modelId: 129556,
    versionId: 147912,
    fileName: 'ps1_style_SDXL_v2.safetensors',
    downloadUrl: 'https://civitai.com/api/download/models/147912?fileId=109667',
    baseModel: 'SDXL 1.0',
    weight: 0.65,
    triggerWords: ['ps1 style'],
    thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/3f6c35e8-e330-425e-9c2f-d0b05f14a2a5/width=320/2194463.jpeg',
  },
];

// ── 4 Categories × 5 Curated Free Checkpoints ──

export const BASIC_MODE_CATEGORIES = [
  {
    id: 'realistic',
    label: 'Realistic',
    subtitle: 'True-to-life photos & portraits',
    accent: 'emerald',
    defaultSettings: {
      sampler: 'DPM++ 2M SDE',
      schedule: 'Karras',
      steps: 28,
      cfg: 4.8,
      hiresUpscaler: '4x-UltraSharp',
      hiresScale: 1.5,
      hiresDenoising: 0.36,
      hiresSteps: 18,
      defaultNegative:
        'anime, cartoon, illustration, 3d render, cgi, plastic skin, waxy skin, airbrushed, blurry, low quality, bad anatomy, bad hands, extra fingers, deformed, watermark, text',
    },
    styles: REALISTIC_STYLES,
    models: [
      {
        id: 'basic-realvis-xl',
        label: 'RealVisXL V5',
        tagline: 'Natural candid photography & lighting',
        civitaiId: 139562,
        versionId: 789646,
        versionName: 'V5.0 (BakedVAE)',
        baseModel: 'SDXL 1.0',
        fileName: 'RealVisXL_V5.0_fp16.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/789646?fileId=703211',
        fileSize: 6617,
        creator: 'SG_161222',
        tags: ['photorealistic', 'realistic'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/406aa4b0-f010-448f-b529-bb25ed7c52e2/width=320/27027075.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 4.8 },
      },
      {
        id: 'basic-juggernaut-xl',
        label: 'Juggernaut XL',
        tagline: 'Rich cinematic photos & scenes',
        civitaiId: 133005,
        versionId: 1759168,
        versionName: 'Ragnarok',
        baseModel: 'SDXL 1.0',
        fileName: 'JuggernautXL_Ragnarok_ByRunDiffusion.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/1759168?fileId=1659952',
        fileSize: 6776,
        creator: 'KandooAI',
        tags: ['photorealistic', 'realistic'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/37f9b909-e7ef-479a-b3db-1f59409d25cb/width=320/74821598.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 4.8 },
      },
      {
        id: 'basic-epicrealism-xl',
        label: 'epiCRealism XL',
        tagline: 'Crisp camera clarity & raw textures',
        civitaiId: 277058,
        versionId: 2514955,
        versionName: 'Pure_fix',
        baseModel: 'SDXL 1.0',
        fileName: 'epiCRealismXL-Pure_fix.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/2514955?fileId=2402914',
        fileSize: 6617,
        creator: 'epinikion',
        tags: ['photorealistic', 'realistic'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a09380fd-dfcf-4842-a9a8-795bd1e79d9c/width=320/114295538.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 4.8 },
      },
      {
        id: 'basic-nightvision-xl',
        label: 'NightVision XL',
        tagline: 'Clean portraits & rich natural lighting',
        civitaiId: 128607,
        versionId: 577919,
        versionName: 'v9.0.0',
        baseModel: 'SDXL 1.0',
        fileName: 'NightVisionXL_0.9.0.0.fp16.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/577919?fileId=493411',
        fileSize: 6617,
        creator: 'socalguitarist',
        tags: ['photorealistic', 'realistic'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/4e35ff58-5e91-4f1e-91e6-f76fb89def1f/width=320/16068005.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 4.8 },
      },
      {
        id: 'basic-helloworld-xl',
        label: 'HelloWorld XL',
        tagline: 'Versatile global & editorial photography',
        civitaiId: 43977,
        versionId: 570138,
        versionName: 'HelloWorld XL 7.0',
        baseModel: 'SDXL 1.0',
        fileName: 'LeosamHelloWorldV7.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/570138?fileId=485879',
        fileSize: 6617,
        creator: 'LEOSAM',
        tags: ['photorealistic', 'realistic'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/4ca7ef4e-58c3-4ac4-ac89-1ed2c0cddb77/width=320/15650061.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.0 },
      },
    ],
  },
  {
    id: 'anime',
    label: 'Anime',
    subtitle: 'Crisp anime, manga & illustrations',
    accent: 'pink',
    defaultSettings: {
      sampler: 'Euler a',
      schedule: 'Automatic',
      steps: 26,
      cfg: 5.5,
      hiresUpscaler: 'R-ESRGAN 4x+ Anime6B',
      hiresScale: 1.5,
      hiresDenoising: 0.38,
      hiresSteps: 18,
      defaultNegative:
        'photorealistic, 3d render, blurry, low quality, worst quality, bad anatomy, bad hands, extra fingers, missing fingers, deformed, watermark, text',
    },
    styles: ANIME_STYLES,
    models: [
      {
        id: 'basic-nova-anime',
        label: 'Nova Anime',
        tagline: 'Bright, crisp modern anime art',
        civitaiId: 376130,
        versionId: 2940478,
        versionName: 'IL v19.0',
        baseModel: 'Illustrious',
        fileName: 'NovaAnimeILV190.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/2940478?fileId=2819621',
        fileSize: 6618,
        creator: 'Crody',
        tags: ['anime'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/c2ac76e4-8bcb-48c0-abde-a8594288bfef/width=320/130519340.jpeg',
        silentDetailers: [],
        settings: { sampler: 'Euler a', schedule: 'Automatic', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-wai-illustrious',
        label: 'WAI Anime',
        tagline: 'All-around clean character anime',
        civitaiId: 827184,
        versionId: 2883731,
        versionName: 'v17.0',
        baseModel: 'Illustrious',
        fileName: 'WAI-Nsfw-Illustrious-17.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/2883731?fileId=2763986',
        fileSize: 6617,
        creator: 'WAI0731',
        tags: ['anime'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/bf704a4b-9e7c-4651-9387-91f121b24ef3/width=320/128374653.jpeg',
        silentDetailers: [],
        settings: { sampler: 'Euler a', schedule: 'Automatic', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-hassaku-xl',
        label: 'Hassaku Anime',
        tagline: 'Expressive faces & soft shading',
        civitaiId: 140272,
        versionId: 2615702,
        versionName: 'v3.4',
        baseModel: 'Illustrious',
        fileName: 'hassakuV3_4.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/2615702?fileId=2503211',
        fileSize: 6617,
        creator: 'Ikena',
        tags: ['anime'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/ea4c627d-91f2-486a-bc8f-026d316684e2/width=320/118186280.jpeg',
        silentDetailers: [],
        settings: { sampler: 'Euler a', schedule: 'Automatic', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-plant-milk',
        label: 'Plant Milk',
        tagline: 'Dreamy pastel & atmospheric anime',
        civitaiId: 1162518,
        versionId: 1714002,
        versionName: 'Walnut',
        baseModel: 'Illustrious',
        fileName: 'Plant Milk-Walnut 1.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/1714002?fileId=1614831',
        fileSize: 6617,
        creator: 'Ocean3',
        tags: ['anime'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/20e1f277-0cb0-4745-a2dc-a71ad3749144/width=320/76502870.jpeg',
        silentDetailers: [],
        settings: { sampler: 'Euler a', schedule: 'Automatic', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-obsidian-manga',
        label: 'Obsidian Manga',
        tagline: 'Crisp Japanese manga & bold lineart',
        civitaiId: 2143097,
        versionId: 2424033,
        versionName: 'v1.0',
        baseModel: 'Illustrious',
        fileName: 'Nickel Saffron Manga.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/2424033',
        fileSize: 6617,
        creator: 'Sexiam',
        tags: ['anime', 'manga'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/10ca7773-3427-4240-a4a9-79a15b7534c9/width=320/110915478.jpeg',
        silentDetailers: [],
        settings: { sampler: 'Euler a', schedule: 'Automatic', steps: 26, cfg: 5.5 },
      },
    ],
  },
  {
    id: 'cartoon',
    label: 'Cartoon',
    subtitle: '2D cartoons, comics & storybooks',
    accent: 'amber',
    defaultSettings: {
      sampler: 'DPM++ 2M SDE',
      schedule: 'Karras',
      steps: 26,
      cfg: 5.5,
      hiresUpscaler: 'R-ESRGAN 4x+ Anime6B',
      hiresScale: 1.5,
      hiresDenoising: 0.38,
      hiresSteps: 18,
      defaultNegative:
        'photorealistic, photograph, blurry, low quality, worst quality, bad anatomy, bad hands, extra fingers, deformed, watermark, text',
    },
    styles: CARTOON_STYLES,
    models: [
      {
        id: 'basic-realcartoon-xl',
        label: 'RealCartoon XL',
        tagline: 'Expressive modern 2D cartoon look',
        civitaiId: 125907,
        versionId: 171099,
        versionName: 'V4',
        baseModel: 'SDXL 1.0',
        fileName: 'RealCartoonXLV4.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/171099',
        fileSize: 6776,
        creator: '7whitefire7',
        tags: ['cartoon'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/f1764cb0-5722-4f97-9a4c-a974af015b82/width=320/2693208.jpeg',
        silentDetailers: [],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-cheyenne',
        label: 'CHEYENNE',
        tagline: 'Bold graphic novel & comic art',
        civitaiId: 198051,
        versionId: 1640059,
        versionName: 'v2.2',
        baseModel: 'SDXL 1.0',
        fileName: '_Cheyenne_2.2_VAE_Baked_.fp16.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/1640059',
        fileSize: 6617,
        creator: 'Aurety',
        tags: ['cartoon', 'comic'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/c7e6d64f-ded7-4d99-8dbf-10e2a1a5b296/width=320/68937154.jpeg',
        silentDetailers: [],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-starlight-animated',
        label: 'Starlight Animated',
        tagline: 'Magical storybook & animated films',
        civitaiId: 143043,
        versionId: 182077,
        versionName: 'v3',
        baseModel: 'SDXL 1.0',
        fileName: 'starlightXLAnimated_v3.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/182077?fileId=139722',
        fileSize: 6617,
        creator: 'chillpixel',
        tags: ['cartoon'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/272417bf-05c7-4695-8fc1-ffa94d70d195/width=320/2937177.jpeg',
        silentDetailers: [],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-cute-cartoon',
        label: 'Cute Cartoon',
        tagline: 'Classic charming animated characters',
        civitaiId: 125491,
        versionId: 138482,
        versionName: 'Alpha',
        baseModel: 'SDXL 1.0',
        fileName: '[Lah]-CuteCartoon-Alpha.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/138482?fileId=101516',
        fileSize: 6617,
        creator: 'Lah_Inthe_Futureland',
        tags: ['cartoon'],
        trainedWords: ['cute cartoon'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/1ccd0360-4d21-4225-bf41-777e8a527568/width=320/1974661.jpeg',
        silentDetailers: [],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 26, cfg: 5.5 },
      },
      {
        id: 'basic-cartoon-xl',
        label: 'CartoonXL',
        tagline: 'Vibrant clean-line classic cartoons',
        civitaiId: 391852,
        versionId: 437130,
        versionName: 'v1.0',
        baseModel: 'SDXL 1.0',
        fileName: 'CartoonXL.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/437130?fileId=358008',
        fileSize: 6617,
        creator: 'generativeart_byUmut',
        tags: ['cartoon'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/96ad3d9a-728d-468f-91f3-fd28e4744170/width=320/9510175.jpeg',
        silentDetailers: [],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 26, cfg: 5.5 },
      },
    ],
  },
  {
    id: '3d',
    label: '3D',
    subtitle: 'Pixar-style 3D, CGI & stylized renders',
    accent: 'sky',
    defaultSettings: {
      sampler: 'DPM++ 2M SDE',
      schedule: 'Karras',
      steps: 28,
      cfg: 5.2,
      hiresUpscaler: '4x-UltraSharp',
      hiresScale: 1.5,
      hiresDenoising: 0.36,
      hiresSteps: 18,
      defaultNegative:
        'flat 2d, sketch, lineart, blurry, low quality, worst quality, bad anatomy, bad hands, extra fingers, deformed, watermark, text',
    },
    styles: THREED_STYLES,
    models: [
      {
        id: 'basic-dynavision-xl',
        label: 'DynaVision 3D',
        tagline: 'Vibrant stylized 3D & Pixar vibes',
        civitaiId: 122606,
        versionId: 297740,
        versionName: 'v0.6.1.0',
        baseModel: 'SDXL 1.0',
        fileName: 'DynaVisionXL_0.6.1.0.fp16.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/297740?fileId=234619',
        fileSize: 6617,
        creator: 'socalguitarist',
        tags: ['3d'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/cacaf675-aab6-4b17-9028-8b443e77847d/width=320/5462682.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.2 },
      },
      {
        id: 'basic-samaritan-3d',
        label: 'Samaritan 3D',
        tagline: 'Expressive 3D animated movie look',
        civitaiId: 81270,
        versionId: 144566,
        versionName: 'v4.0 SDXL',
        baseModel: 'SDXL 1.0',
        fileName: 'Samaritan 3d Cartoon SDXL.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/144566?fileId=106909',
        fileSize: 6617,
        creator: 'PromptSharingSamaritan',
        tags: ['3d'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/b252b178-0b3e-48c1-9951-2a6689a6565c/width=320/2117485.jpeg',
        silentDetailers: [],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.2 },
      },
      {
        id: 'basic-protovision-xl',
        label: 'ProtoVision 3D',
        tagline: 'High-fidelity cinematic CGI renders',
        civitaiId: 125703,
        versionId: 265938,
        versionName: 'v6.6.0',
        baseModel: 'SDXL 1.0',
        fileName: 'ProtoVisionXL_0.6.6.0.fp16.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/265938?fileId=207131',
        fileSize: 6617,
        creator: 'socalguitarist',
        tags: ['3d'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/1ca07218-edd1-4a6a-baba-467aac5630fc/width=320/4665992.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.2 },
      },
      {
        id: 'basic-albedobase-xl',
        label: 'AlbedoBase 3D',
        tagline: 'Rich studio lighting & sculptural 3D',
        civitaiId: 140737,
        versionId: 892880,
        versionName: 'v3-mini',
        baseModel: 'SDXL 1.0',
        fileName: 'albedobaseXL_V3_mini.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/892880',
        fileSize: 6617,
        creator: 'albedobond',
        tags: ['3d'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/a468112c-0a67-4e4f-8462-8f0ab1e56bad/width=320/31397091.jpeg',
        silentDetailers: [SILENT_SDXL_DETAILER],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.2 },
      },
      {
        id: 'basic-faetastic-3d',
        label: 'FaeTastic 3D',
        tagline: 'Whimsical fantasy 3D & glowing art',
        civitaiId: 129681,
        versionId: 291443,
        versionName: 'v24',
        baseModel: 'SDXL 1.0',
        fileName: 'SDXLFaetastic_v24.safetensors',
        downloadUrl: 'https://civitai.com/api/download/models/291443?fileId=229182',
        fileSize: 6617,
        creator: 'Faeia',
        tags: ['3d'],
        thumbnailUrl: 'https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/4f611a80-1ff1-4b08-a620-f47f05483d1c/width=320/5294181.jpeg',
        silentDetailers: [],
        settings: { sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.2 },
      },
    ],
  },
];

export function getBasicCategory(categoryId) {
  return BASIC_MODE_CATEGORIES.find((c) => c.id === categoryId) || BASIC_MODE_CATEGORIES[0];
}

export function getBasicModel(categoryId, modelId) {
  const cat = getBasicCategory(categoryId);
  return cat.models.find((m) => m.id === modelId) || cat.models[0];
}

export function getBasicStyle(categoryId, styleId) {
  if (!styleId) return null;
  const cat = getBasicCategory(categoryId);
  return cat.styles.find((s) => s.id === styleId) || null;
}

/**
 * Convert a Basic Mode curated model entry into the standard baseModel shape expected by aiService.js.
 */
export function toBasicBaseModelPayload(basicModel) {
  if (!basicModel) return null;
  return {
    id: basicModel.civitaiId,
    name: basicModel.label,
    type: 'Checkpoint',
    creator: basicModel.creator,
    tags: basicModel.tags || [],
    thumbnailUrl: basicModel.thumbnailUrl,
    baseModel: basicModel.baseModel,
    fileName: basicModel.fileName,
    downloadUrl: basicModel.downloadUrl,
    version: {
      id: basicModel.versionId,
      name: basicModel.versionName,
      baseModel: basicModel.baseModel,
      fileName: basicModel.fileName,
      downloadUrl: basicModel.downloadUrl,
      fileSize: basicModel.fileSize,
      trainedWords: basicModel.trainedWords || [],
    },
  };
}

/**
 * Resolve locked Basic Mode generation settings based on speedMode ('fast' | 'quality').
 * - 'fast': DMD2 Speed Boost (8 steps, LCM, CFG 1.6 + 8-step Hires Fix — ~3x faster)
 * - 'quality': Full standard settings (26-28 steps, DPM++ 2M SDE / Euler a, CFG 4.8-5.5)
 */
export function resolveBasicGenerationSettings(category, model, speedMode = 'fast') {
  const catDefaults = category?.defaultSettings || BASIC_MODE_CATEGORIES[0].defaultSettings;
  const modelSettings = model?.settings || catDefaults;

  if (speedMode === 'fast') {
    return {
      sampler: BASIC_FAST_SETTINGS.sampler,
      schedule: BASIC_FAST_SETTINGS.schedule,
      steps: BASIC_FAST_SETTINGS.steps,
      cfg: BASIC_FAST_SETTINGS.cfg,
      hiresUpscaler: catDefaults.hiresUpscaler,
      hiresScale: catDefaults.hiresScale,
      hiresSteps: BASIC_FAST_SETTINGS.hiresSteps,
      hiresCfg: BASIC_FAST_SETTINGS.hiresCfg,
      hiresDenoising: BASIC_FAST_SETTINGS.hiresDenoising,
      defaultNegative: catDefaults.defaultNegative,
    };
  }

  return {
    sampler: modelSettings.sampler || catDefaults.sampler,
    schedule: modelSettings.schedule || catDefaults.schedule,
    steps: modelSettings.steps || catDefaults.steps,
    cfg: modelSettings.cfg ?? catDefaults.cfg,
    hiresUpscaler: catDefaults.hiresUpscaler,
    hiresScale: catDefaults.hiresScale,
    hiresSteps: catDefaults.hiresSteps,
    hiresCfg: 0,
    hiresDenoising: catDefaults.hiresDenoising,
    defaultNegative: catDefaults.defaultNegative,
  };
}

/**
 * Build the backend LoRA array for a Basic Mode generation:
 * - Includes the optional user-picked Style LoRA (0 or 1)
 * - Silently appends any automatic detailer LoRA(s) for that model (e.g., Realistic models)
 * - Silently appends the official HuggingFace DMD2 Speed LoRA when speedMode === 'fast'
 */
export function buildBasicModeLoras(basicModel, selectedStyle, speedMode = 'fast') {
  const list = [];
  if (selectedStyle) {
    list.push({
      id: selectedStyle.modelId,
      versionId: selectedStyle.versionId,
      name: selectedStyle.label,
      weight: selectedStyle.weight ?? 0.6,
      fileName: selectedStyle.fileName,
      downloadUrl: selectedStyle.downloadUrl,
      baseModel: selectedStyle.baseModel,
      triggerWords: selectedStyle.triggerWords || [],
    });
  }
  if (Array.isArray(basicModel?.silentDetailers)) {
    for (const det of basicModel.silentDetailers) {
      if (!list.some((x) => x.fileName === det.fileName)) {
        list.push({ ...det });
      }
    }
  }
  if (speedMode === 'fast' && !list.some((x) => x.fileName === SILENT_DMD2_SPEED_LORA.fileName)) {
    list.push({ ...SILENT_DMD2_SPEED_LORA });
  }
  return list;
}

/**
 * Safely merge any required trigger words from the Basic Model or chosen Style into the user's prompt.
 */
export function applyBasicTriggerWords(prompt, basicModel, selectedStyle) {
  const base = String(prompt || '').trim();
  const triggers = [
    ...(basicModel?.trainedWords || []),
    ...(selectedStyle?.triggerWords || []),
  ].filter(Boolean);
  if (triggers.length === 0) return base;

  const lower = base.toLowerCase();
  const missing = triggers.filter((tw) => !lower.includes(tw.toLowerCase()));
  if (missing.length === 0) return base;
  return base ? `${base}, ${missing.join(', ')}` : missing.join(', ');
}
