/**
 * HappyGen Studio v2.0 — AI Generation Service
 * Communicates with configured backend (Local GPU / Google Colab).
 */

import useGenerateStore from '../store/useGenerateStore';
import { App } from '@capacitor/app';
import { BackgroundTask } from '@capawesome/capacitor-background-task';
import { Capacitor } from '@capacitor/core';

let activeGenerations = 0;
let currentBgTaskId = null;

if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
  try {
    const isBusy = () => {
      try {
        return activeGenerations > 0 || !!useGenerateStore.getState().isGenerating;
      } catch (e) {
        return activeGenerations > 0;
      }
    };

    App.addListener('appStateChange', async ({ isActive }) => {
      if (!isActive && isBusy()) {
        try {
          currentBgTaskId = await BackgroundTask.beforeExit(async () => {
            while (isBusy()) {
              await new Promise(r => setTimeout(r, 1000));
            }
            if (currentBgTaskId) {
              BackgroundTask.finish({ taskId: currentBgTaskId });
              currentBgTaskId = null;
            }
          });
        } catch (bgErr) {
          console.warn("Background task registration notice:", bgErr);
        }
      } else if (isActive && currentBgTaskId) {
        BackgroundTask.finish({ taskId: currentBgTaskId });
        currentBgTaskId = null;
      }
    });
  } catch (e) {
    console.warn("Capacitor background tasks not available:", e);
  }
}

export const getTunnelHeaders = (url = '') => {
  const lower = String(url || '').toLowerCase();
  if (lower.includes('pinggy')) return { 'X-Pinggy-No-Screen': 'true' };
  if (lower.includes('ngrok')) return { 'ngrok-skip-browser-warning': 'true' };
  if (lower.includes('loca.lt')) return { 'Bypass-Tunnel-Reminder': 'true' };
  return {};
};

const resolveBackendUrl = (baseModel = null) => {
  if (typeof window === 'undefined') return 'http://localhost:8000';
  
  const backendType = localStorage.getItem('omnigen_backend_type') || 'local';

  
  const rawUrl = localStorage.getItem('omnigen_backend_url') || 'http://localhost:8000';
  return rawUrl.trim().replace(/\/+$/, '');
};

const DEFAULT_NEGATIVE_PROMPT = "score_6, score_5, score_4, bad quality, low quality, blurry, bad anatomy, bad hands, extra fingers, missing fingers, deformed, watermark, text, worst quality";



export const translateToEnglish = async (text) => {
  if (!text || text.trim() === '') return text;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return text;
    const data = await res.json();
    if (data && data[0]) {
      return data[0].map(segment => segment[0]).join('');
    }
  } catch (error) {
    console.warn("[AI Service] Translation failed, using original text:", error);
  }
  return text;
};

export let globalAbortController = null;

export const initGeneration = () => {
  globalAbortController = new AbortController();
};

export const cancelGeneration = () => {
  if (globalAbortController) {
    try {
      globalAbortController.abort();
    } catch (err) {
      console.warn("Abort error:", err);
    }
  }
  
  // Forcefully reset the UI state instantly
  try {
    useGenerateStore.getState().setIsGenerating(false);
  } catch(e) {}

  
  // Attempt to stop generation gracefully on the backend
  try {
    const backendUrl = resolveBackendUrl();
    if (backendUrl) {
      fetch(`${backendUrl}/sdapi/v1/interrupt`, { method: 'POST', headers: getTunnelHeaders(backendUrl) }).catch(() => {});
    }
  } catch (e) {
    // Ignore error
  }
};
const formatBackendCatchError = (err, backendUrl, context = 'generation') => {
  if (err?.name === 'AbortError' || globalAbortController?.signal?.aborted) {
    const cancelErr = new Error('Generation cancelled');
    cancelErr.name = 'AbortError';
    return cancelErr;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new Error('You appear to be offline. Please check your internet connection.');
  }
  let errorMessage = err?.message || 'Connection failed';
  const lower = errorMessage.toLowerCase();
  const isRemoteTunnel = /trycloudflare\.com|ngrok|loca\.lt|lhr\.life|localhost\.run|pinggy|serveo/i.test(backendUrl || '');
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    if (isRemoteTunnel) {
      errorMessage = context === 'generation'
        ? 'Connection dropped. If you just changed models, the backend might still be downloading it (Cloudflare proxies timeout after 100s), or your Colab/Kaggle session disconnected.'
        : 'Connection dropped. The backend may still be loading the model or your Colab/Kaggle session may have disconnected.';
    } else {
      errorMessage = `Connection refused at ${backendUrl}. Make sure your backend server is running or connect a Colab/Kaggle GPU.`;
    }
  }
  return new Error(`Backend Error (${backendUrl}): ${errorMessage}`);
};

let liveProgressListener = null;

export const setGenerationProgressListener = (fn) => {
  liveProgressListener = typeof fn === 'function' ? fn : null;
};

const emitLiveProgress = (msg) => {
  if (liveProgressListener && msg) {
    try {
      liveProgressListener(msg);
    } catch {}
  }
};

const ASYNC_JOB_TASK_MAP = {
  '/sdapi/v1/txt2img': 'txt2img',
  '/sdapi/v1/img2img': 'img2img',
  '/sdapi/v1/extra-single-image': 'upscale',
  '/sdapi/v1/face-fix': 'facefix',
  '/sdapi/v1/interrogate': 'interrogate',
  '/sdapi/v1/controlnet/preprocess': 'controlnet_preprocess',
};

const combineAbortSignal = (signal, timeoutMs) => {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function') {
    return signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
  }
  return signal;
};

const sleepAbortable = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) {
    const e = new Error('Generation cancelled');
    e.name = 'AbortError';
    return reject(e);
  }
  const timer = setTimeout(() => {
    signal?.removeEventListener('abort', onAbort);
    resolve();
  }, ms);
  const onAbort = () => {
    clearTimeout(timer);
    const e = new Error('Generation cancelled');
    e.name = 'AbortError';
    reject(e);
  };
  signal?.addEventListener('abort', onAbort, { once: true });
});

const parseHttpErrorResponse = async (res) => {
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const errData = await res.json().catch(() => ({}));
    const detail = errData.error || errData.message || errData.detail || '';
    return new Error(detail ? `${detail} (HTTP ${res.status})` : `Server returned HTTP ${res.status}`);
  }
  const rawText = await res.text().catch(() => '');
  const statusHint = res.status === 530 ? 'Tunnel unreachable (Error 1033 / HTTP 530)'
    : res.status === 524 ? 'Gateway Timeout (HTTP 524)'
    : res.status === 502 ? 'Bad Gateway (HTTP 502)'
    : res.status === 503 ? 'Service Unavailable (HTTP 503)'
    : `Server returned HTTP ${res.status}`;
  const snippet = rawText && !rawText.trim().startsWith('<') ? ` — ${rawText.slice(0, 180)}` : '';
  return new Error(`${statusHint}${snippet}`);
};

const asyncFetch = async (url, options) => {
  if (!globalAbortController || globalAbortController.signal.aborted) {
    globalAbortController = new AbortController();
  }
  if (!options) options = {};
  const abortSignal = globalAbortController.signal;
  options.signal = abortSignal;
  const tunnelHeaders = getTunnelHeaders(url);
  if (Object.keys(tunnelHeaders).length > 0) {
    options.headers = { ...tunnelHeaders, ...(options.headers || {}) };
  }

  activeGenerations++;
  try {
    // Zero-timeout async job polling for all long-running GPU endpoints (falls back seamlessly on older servers)
    const matchedPath = Object.keys(ASYNC_JOB_TASK_MAP).find((p) => url.endsWith(p));
    if (matchedPath && (options.method || 'GET').toUpperCase() === 'POST' && typeof options.body === 'string') {
      const baseUrl = url.slice(0, url.length - matchedPath.length);
      const taskName = ASYNC_JOB_TASK_MAP[matchedPath];
      let parsedPayload = null;
      try {
        parsedPayload = JSON.parse(options.body);
      } catch {}

      if (parsedPayload !== null) {
        emitLiveProgress('Submitting job to GPU...');
        const submitRes = await fetch(`${baseUrl}/sdapi/v1/jobs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...tunnelHeaders },
          body: JSON.stringify({ task: taskName, payload: parsedPayload }),
          signal: combineAbortSignal(abortSignal, 60000),
        });

        // Older backend without /sdapi/v1/jobs -> fall through to legacy direct POST below
        if (submitRes.status !== 404 && submitRes.status !== 405) {
          if (!submitRes.ok) {
            throw await parseHttpErrorResponse(submitRes);
          }
          const submitData = await submitRes.json();
          const jobId = submitData?.job_id;
          if (!jobId) {
            throw new Error('Backend did not return a job_id.');
          }

          let consecutiveErrors = 0;
          while (true) {
            if (abortSignal.aborted) {
              const e = new Error('Generation cancelled');
              e.name = 'AbortError';
              throw e;
            }
            try {
              const pollRes = await fetch(`${baseUrl}/sdapi/v1/jobs/${jobId}`, {
                method: 'GET',
                headers: tunnelHeaders,
                signal: combineAbortSignal(abortSignal, 20000),
              });

              if (pollRes.status === 404) {
                throw new Error('Job expired on GPU server (the Colab/Kaggle runtime may have restarted). Please try again.');
              }
              if (!pollRes.ok) {
                const httpErr = await parseHttpErrorResponse(pollRes);
                if ([502, 503, 504, 524, 530].includes(pollRes.status) && consecutiveErrors < 6) {
                  consecutiveErrors++;
                  emitLiveProgress(`Reconnecting to GPU server (${consecutiveErrors}/6)...`);
                  await sleepAbortable(2500, abortSignal);
                  continue;
                }
                throw httpErr;
              }

              consecutiveErrors = 0;
              const pollData = await pollRes.json();
              if (pollData.status === 'done') {
                return pollData.result || {};
              }
              if (pollData.status === 'error') {
                throw new Error(pollData.error || 'GPU job failed.');
              }

              const label = pollData.progress || 'Working on GPU...';
              const elapsed = Number(pollData.elapsed_sec || 0);
              emitLiveProgress(elapsed >= 4 ? `${label} (${Math.round(elapsed)}s)` : label);
              await sleepAbortable(1600, abortSignal);
            } catch (pollErr) {
              if (pollErr?.name === 'AbortError' || abortSignal.aborted) {
                throw pollErr;
              }
              const msg = String(pollErr?.message || '').toLowerCase();
              const isTransient = msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('timeout') || msg.includes('timed out');
              if (isTransient && consecutiveErrors < 6) {
                consecutiveErrors++;
                emitLiveProgress(`Reconnecting to GPU server (${consecutiveErrors}/6)...`);
                await sleepAbortable(2500, abortSignal);
                continue;
              }
              throw pollErr;
            }
          }
        }
      }
    }

    const res = await fetch(url, options);
    if (!res.ok) {
      throw await parseHttpErrorResponse(res);
    }
    const data = await res.json();
    return data;
  } finally {
    activeGenerations--;
  }
};

let lastUsedModelName = null;

const flushMemoryIfModelChanged = async (backendUrl, targetModelName) => {
  if (targetModelName && lastUsedModelName && targetModelName !== lastUsedModelName) {
    try {
      console.log(`[AI Service] Model changed from ${lastUsedModelName} to ${targetModelName}. Flushing VRAM...`);
      await fetch(`${backendUrl}/sdapi/v1/unload-checkpoint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getTunnelHeaders(backendUrl) },
        signal: globalAbortController ? globalAbortController.signal : undefined
      });
      // Pause briefly to allow backend garbage collection to run
      await new Promise(r => setTimeout(r, 1500));
    } catch (e) {
      console.warn("[AI Service] Failed to flush VRAM:", e);
    }
  }
  if (targetModelName) lastUsedModelName = targetModelName;
};

const ensureDataUrl = async (imgInput) => {
  if (!imgInput || typeof imgInput !== 'string') return imgInput;
  if (imgInput.startsWith('data:') || imgInput.startsWith('server_img:')) return imgInput;
  if (imgInput.startsWith('blob:') || imgInput.startsWith('http://') || imgInput.startsWith('https://')) {
    try {
      const res = await fetch(imgInput);
      const blob = await res.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : imgInput);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (e) {
      console.warn('ensureDataUrl conversion failed:', e);
    }
  }
  return imgInput;
};

const isRemoteTunnelUrl = (url = '') =>
  /trycloudflare\.com|ngrok|loca\.lt|lhr\.life|localhost\.run|pinggy|serveo/i.test(String(url || ''));

/**
 * Compress oversized uncompressed PNG data URLs to visually lossless WebP/JPEG before uploading
 * across remote tunnels (Serveo/Cloudflare/Pinggy), cutting 8–12 MB Hires Fix uploads down to ~400–700 KB.
 */
const compressImageForTunnel = async (imgInput, backendUrl, thresholdChars = 1100000) => {
  const resolved = await ensureDataUrl(imgInput);
  if (!resolved || typeof resolved !== 'string') return resolved;
  if (resolved.startsWith('server_img:')) return resolved;
  if (!isRemoteTunnelUrl(backendUrl) || resolved.length <= thresholdChars) return resolved;
  if (typeof window === 'undefined' || typeof document === 'undefined') return resolved;

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = resolved;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return resolved;
    ctx.drawImage(img, 0, 0);

    let best = resolved;
    for (const [mime, quality] of [['image/webp', 0.94], ['image/jpeg', 0.93]]) {
      const candidate = canvas.toDataURL(mime, quality);
      if (candidate.startsWith(`data:${mime}`) && candidate.length < best.length) {
        best = candidate;
      }
    }
    return best;
  } catch (e) {
    console.warn('[AI Service] Tunnel image compression skipped:', e);
    return resolved;
  }
};

const serializeBaseModel = (baseModel, fallback = '') => {
  if (typeof baseModel === 'object' && baseModel) {
    const firstVer = baseModel.modelVersions?.[0];
    const firstFile = baseModel.version?.files?.[0] || firstVer?.files?.[0];
    return {
      name: baseModel.name || '',
      fileName: baseModel.version?.fileName || baseModel.fileName || firstFile?.name || '',
      downloadUrl: baseModel.version?.downloadUrl || baseModel.downloadUrl || firstFile?.downloadUrl || firstVer?.downloadUrl || '',
      architecture: baseModel.version?.baseModel || baseModel.baseModel || firstVer?.baseModel || 'SDXL 1.0',
    };
  }
  return baseModel || fallback;
};

const prepareControlNetPayload = async (controlnet) => {
  if (!controlnet || !controlnet.enabled) return null;
  const img = controlnet.image ? await ensureDataUrl(controlnet.image) : null;
  return { ...controlnet, ...(img ? { image: img } : {}) };
};

const prepareRegionsPayload = async (regions) => {
  if (!Array.isArray(regions) || regions.length === 0) return null;
  const valid = regions.filter((r) => r && typeof r.prompt === 'string' && r.prompt.trim().length > 0);
  if (valid.length === 0) return null;
  return Promise.all(
    valid.map(async (r) => ({
      label: r.label || '',
      prompt: await translateToEnglish(r.prompt.trim()),
      x: Number(r.x ?? 0),
      y: Number(r.y ?? 0),
      w: Number(r.w ?? 1),
      h: Number(r.h ?? 1),
      weight: Number(r.weight ?? 1.0),
      feather: Number(r.feather ?? 0.1),
    }))
  );
};

export const preprocessControlNet = async ({
  image,
  mode = 'canny',
  width = 1024,
  height = 1024,
  lowThreshold = 100,
  highThreshold = 200,
  baseModel = null,
}) => {
  const backendUrl = resolveBackendUrl(baseModel);
  try {
    const resolvedImage = await ensureDataUrl(image);
    const data = await asyncFetch(`${backendUrl}/sdapi/v1/controlnet/preprocess`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: resolvedImage,
        mode,
        width,
        height,
        low_threshold: lowThreshold,
        high_threshold: highThreshold,
      }),
    });
    if (data.error) throw new Error(data.error);
    if (!data.image) throw new Error('Backend did not return a preprocessed control map.');
    return data.image.startsWith('data:') ? data.image : `data:image/png;base64,${data.image}`;
  } catch (err) {
    throw formatBackendCatchError(err, backendUrl, 'controlnet_preprocess');
  }
};

export const flushVRAM = async () => {
  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);
  
  try {
    const res = await fetch(`${backendUrl}/sdapi/v1/unload-checkpoint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getTunnelHeaders(backendUrl) }
    });
    if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    throw new Error(`Failed to flush VRAM: ${err.message}`);
  }
};

export const generateImageAI = async ({
  prompt,
  baseModel = '',
  loras = [],
  embeddings = [],
  width = 512,
  height = 768,
  seed = Math.floor(Math.random() * 2147483647),
  batchCount = 1,
  steps = 20,
  guidanceScale = 6.5,
  isAdultMode = false,
  negativePrompt = '',
  sampler = 'Euler a',
  schedule = 'Automatic',
  controlnet = null,
  regions = null,
  regionalBaseRatio = 0.25,
}) => {
  const NSFW_BLOCKLIST = "nsfw, nude, naked, nipples, pornography, explicit, uncensored, genitalia, penis, vagina, pubic hair, sex";
  let activeNegativePrompt = negativePrompt?.trim() || DEFAULT_NEGATIVE_PROMPT;
  if (!isAdultMode) {
    activeNegativePrompt += `, ${NSFW_BLOCKLIST}`;
  }

  // Auto-translate prompt to English to ensure model compatibility
  const translatedPrompt = await translateToEnglish(prompt);

  const images = [];
  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);
  const civitaiApiKey = typeof window !== 'undefined' ? (localStorage.getItem('omnigen_civitai_key') || '') : '';
  const hfToken = typeof window !== 'undefined' ? (localStorage.getItem('omnigen_hf_token') || '').trim() : '';

  const currentModelName = typeof baseModel === 'object' && baseModel ? baseModel.name : baseModel;
  await flushMemoryIfModelChanged(backendUrl, currentModelName);
  const preparedControlNet = await prepareControlNetPayload(controlnet);
  const preparedRegions = await prepareRegionsPayload(regions);

  for (let i = 0; i < batchCount; i++) {
    const currentSeed = seed + i * 42;
    let imageUrl = '';
    let serverImageId = null;
    let usedEngineName = `GPU (${baseModel?.name || baseModel || 'default'})`;

    let hasWarning = false;
    let warningReason = '';

    try {
      const data = await asyncFetch(`${backendUrl}/sdapi/v1/txt2img`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: translatedPrompt,
          negative_prompt: activeNegativePrompt,
          steps: steps || 20,
          cfg_scale: guidanceScale || 6.5,
          width,
          height,
          seed: currentSeed,
          sampler: sampler,
          sampler_name: sampler,
          schedule: schedule,
          schedule_type: schedule,
          base_model: serializeBaseModel(baseModel, ''),
          loras: loras.map(l => ({
            name: l.id || l.name,
            weight: l.weight ?? 0.8,
            downloadUrl: l.version?.downloadUrl || l.downloadUrl,
            fileName: l.version?.fileName || l.fileName
          })),
          embeddings: embeddings.map(e => ({
            name: e.id || e.name,
            downloadUrl: e.version?.downloadUrl || e.downloadUrl,
            fileName: e.version?.fileName || e.fileName
          })),
          civitai_api_key: civitaiApiKey,
          hf_token: hfToken,
          ...(preparedControlNet && preparedControlNet.image ? { controlnet: preparedControlNet } : {}),
          ...(preparedRegions ? { regions: preparedRegions, regional_base_ratio: regionalBaseRatio } : {}),
        }),
      });

      if (data.error) throw new Error(data.error);

      if (data.warnings && data.warnings.length > 0) {
        hasWarning = true;
        warningReason = data.warnings.join(' | ');
      }

      if (data.images?.length > 0) {
        const rawB64 = data.images[0];
        serverImageId = data.image_ids?.[0] || null;
        
        // Quality heuristic: If base64 is suspiciously small (< 130KB), it's likely a corrupted flat image
        if (rawB64.length < 130000) {
          hasWarning = true;
          warningReason = (warningReason ? warningReason + ' | ' : '') + "Image size is suspiciously small. If using SDXL Lightning, ensure Steps=4 and CFG=1.5. If not, check for incompatible SD 1.5 LoRAs.";
        }
        
        imageUrl = rawB64.startsWith('data:') ? rawB64 : `data:image/png;base64,${rawB64}`;
        if (data.source) usedEngineName = data.source;
      }
    } catch (err) {
      throw formatBackendCatchError(err, backendUrl, 'generation');
    }

    if (!imageUrl) {
      throw new Error("No image data returned from inference server.");
    }

    images.push({
      id: `img-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}`,
      url: imageUrl,
      serverImageId,
      prompt,
      negativePrompt: activeNegativePrompt,
      modelUsed: usedEngineName,
      model: currentModelName,
      loras: loras ? loras.map(l => l.name || l.id || l) : [],
      steps: steps || 20,
      cfg: guidanceScale || 6.5,
      sampler: sampler || 'Euler a',
      schedule: schedule || 'Automatic',
      width,
      height,
      seed: currentSeed,
      createdAt: new Date().toISOString(),
      isAdult: isAdultMode,
      hasWarning,
      warningReason,
    });
  }

  return images;
};

// Shrink huge uploads so Vercel's 4.5 MB serverless body limit is never exceeded during VLM analysis
const compressImageForVlm = async (dataUrl, maxDim = 1400, quality = 0.86) => {
  if (typeof window === 'undefined' || !dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
  // Already small enough (< 1.2 MB base64)
  if (dataUrl.length < 1_200_000) return dataUrl;
  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale));
          const h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const jpegUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(jpegUrl && jpegUrl.length < dataUrl.length ? jpegUrl : dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  } catch {
    return dataUrl;
  }
};

export const interrogateImage = async ({ sourceImage, model = 'clip', vlmStyle = 'auto', returnMeta = false }) => {
  const resolvedSourceImage = await ensureDataUrl(sourceImage);
  if (model === 'vlm') {
    // This points to your Vercel deployment URL where the secret key is safely stored.
    const VERCEL_BASE_URL = 'https://happy-gen-studio.vercel.app';
    const compactImage = await compressImageForVlm(resolvedSourceImage);

    try {
      const res = await fetch(`${VERCEL_BASE_URL}/api/gemini`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceImage: compactImage, style: vlmStyle }),
        signal: globalAbortController ? globalAbortController.signal : undefined
      });
      
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Vercel proxy returned ${res.status}`);
      }
      
      if (!data.caption) throw new Error("No caption returned from Vercel proxy.");
      // Ensure HappyGen Studio Compel weight syntax "(tag)1.2" (no colon) even if the VLM or older proxy returns "(tag:1.2)"
      const a1111WeightRe = /\(([^():]+?)\s*:\s*((?:0\.\d+|[12](?:\.\d+)?))\)/g;
      let caption = String(data.caption).trim();
      const effectiveStyle =
        vlmStyle === 'realistic' || vlmStyle === 'anime'
          ? vlmStyle
          : (data.detectedStyle || (/\b(?:1girl|1boy|masterpiece|best quality|score_9)\b/i.test(caption) ? 'anime' : 'realistic'));

      if (effectiveStyle === 'realistic') {
        caption = caption
          .replace(a1111WeightRe, (_, inner) => inner.trim())
          .replace(/\(([^()]+?)\)(?:[+-]+|(?:0\.\d+|[12](?:\.\d+)?))/g, (_, inner) => inner.trim());
      } else {
        caption = caption.replace(a1111WeightRe, (_, inner, weight) => `(${inner.trim()})${weight}`);
      }
      return returnMeta ? { caption, detectedStyle: effectiveStyle } : caption;
    } catch (err) {
      throw new Error(`Detailed VLM Error: ${err.message}. Make sure your Vercel proxy is running and GEMINI_API_KEY is set.`);
    }
  }

  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);

  // Send image as data URL (backend handles stripping the data URI prefix)
  const imagePayload = resolvedSourceImage;

  try {
    const data = await asyncFetch(`${backendUrl}/sdapi/v1/interrogate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: imagePayload,
        model: model,
      }),
    });

    if (data.error) throw new Error(data.error);
    if (data.caption) return data.caption;
    throw new Error('No caption returned from the server.');
  } catch (err) {
    throw formatBackendCatchError(err, backendUrl, 'interrogate');
  }
};

export const upscaleImageAI = async ({
  sourceImage,
  serverImageId = null,
  skipImageReturn = false,
  scale = 2,
  upscalerName = "R-ESRGAN 4x+ Anime6B",
}) => {
  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);

  try {
    const resolvedSource = serverImageId
      ? `server_img:${serverImageId}`
      : await compressImageForTunnel(sourceImage, backendUrl);
    const data = await asyncFetch(`${backendUrl}/sdapi/v1/extra-single-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: resolvedSource,
        upscaling_resize: scale,
        upscaler_name: upscalerName,
        ...(skipImageReturn && serverImageId ? { skip_image_return: true } : {}),
      }),
    });

    if (data.error) throw new Error(data.error);

    const outServerId = data.image_ids?.[0] || null;
    if (data.images?.length > 0) {
      const rawB64 = data.images[0];
      const imageUrl = rawB64.startsWith('data:') ? rawB64 : `data:image/png;base64,${rawB64}`;
      return [{
        id: `up-${Date.now()}`,
        url: imageUrl,
        serverImageId: outServerId,
        prompt: 'Upscaled Image',
        modelUsed: data.source || 'Real-ESRGAN',
        createdAt: new Date().toISOString(),
      }];
    }
    if (skipImageReturn && outServerId) {
      return [{
        id: `up-${Date.now()}`,
        url: '',
        serverImageId: outServerId,
        prompt: 'Upscaled Image',
        modelUsed: data.source || 'Real-ESRGAN',
        createdAt: new Date().toISOString(),
      }];
    }
    throw new Error("No image data returned from upscaler.");
  } catch (err) {
    throw formatBackendCatchError(err, backendUrl, 'upscale');
  }
};

export const upscaleImage = upscaleImageAI;

export const generateImg2Img = async ({
  prompt,
  negativePrompt = '',
  sourceImage,
  serverImageId = null,
  denoisingStrength = 0.5,
  width = 512,
  height = 768,
  seed = Math.floor(Math.random() * 2147483647),
  batchCount = 1,
  baseModel = '',
  loras = [],
  embeddings = [],
  steps = 20,
  guidanceScale = 6.5,
  isAdultMode = false,
  sampler = 'Euler a',
  schedule = 'Automatic',
  controlnet = null,
  regions = null,
  regionalBaseRatio = 0.25,
}) => {
  const NSFW_BLOCKLIST = "nsfw, nude, naked, nipples, pornography, explicit, uncensored, genitalia, penis, vagina, pubic hair, sex";
  let activeNegativePrompt = negativePrompt?.trim() || DEFAULT_NEGATIVE_PROMPT;
  if (!isAdultMode) {
    activeNegativePrompt += `, ${NSFW_BLOCKLIST}`;
  }
  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);
  const civitaiApiKey = typeof window !== 'undefined' ? (localStorage.getItem('omnigen_civitai_key') || '') : '';
  const hfToken = typeof window !== 'undefined' ? (localStorage.getItem('omnigen_hf_token') || '').trim() : '';
  const translatedPrompt = await translateToEnglish(prompt);

  const currentModelName = typeof baseModel === 'object' && baseModel ? baseModel.name : baseModel;
  await flushMemoryIfModelChanged(backendUrl, currentModelName);
  const preparedControlNet = await prepareControlNetPayload(controlnet);
  const preparedRegions = await prepareRegionsPayload(regions);

  const images = [];
  const resolvedInitImage = serverImageId
    ? `server_img:${serverImageId}`
    : await compressImageForTunnel(sourceImage, backendUrl);

  for (let i = 0; i < batchCount; i++) {
    const currentSeed = seed + i * 42;
    try {
      const data = await asyncFetch(`${backendUrl}/sdapi/v1/img2img`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: translatedPrompt,
          negative_prompt: activeNegativePrompt,
          init_images: [resolvedInitImage],
          denoising_strength: denoisingStrength,
          steps: steps || 20,
          cfg_scale: guidanceScale || 6.5,
          width,
          height,
          seed: currentSeed,
          sampler: sampler,
          sampler_name: sampler,
          schedule: schedule,
          schedule_type: schedule,
          base_model: serializeBaseModel(baseModel, baseModel),
          loras: loras.map(l => ({
            name: l.id || l.name,
            weight: l.weight ?? 0.8,
            downloadUrl: l.version?.downloadUrl || l.downloadUrl,
            fileName: l.version?.fileName || l.fileName
          })),
          embeddings: embeddings.map(e => ({
            name: e.id || e.name,
            downloadUrl: e.version?.downloadUrl || e.downloadUrl,
            fileName: e.version?.fileName || e.fileName
          })),
          civitai_api_key: civitaiApiKey,
          hf_token: hfToken,
          ...(preparedControlNet ? { controlnet: preparedControlNet } : {}),
          ...(preparedRegions ? { regions: preparedRegions, regional_base_ratio: regionalBaseRatio } : {}),
        }),
      });

      if (data.error) throw new Error(data.error);

      let hasWarning = false;
      let warningReason = '';
      if (data.warnings && data.warnings.length > 0) {
        hasWarning = true;
        warningReason = data.warnings.join(' | ');
      }

      if (data.images?.length > 0) {
        const rawB64 = data.images[0];
        
        if (rawB64.length < 130000) {
          hasWarning = true;
          warningReason = (warningReason ? warningReason + ' | ' : '') + "Image size is suspiciously small. Check for incompatible LoRAs or settings.";
        }

        const imageUrl = rawB64.startsWith('data:') ? rawB64 : `data:image/png;base64,${rawB64}`;
        images.push({
          id: `img2img-${Date.now()}-${i}`,
          url: imageUrl,
          serverImageId: data.image_ids?.[0] || null,
          prompt,
          negativePrompt: activeNegativePrompt,
          modelUsed: data.source || `GPU (${currentModelName || 'default'})`,
          model: currentModelName,
          loras: loras ? loras.map(l => l.name || l.id || l) : [],
          steps: steps || 20,
          cfg: guidanceScale || 6.5,
          sampler: sampler || 'Euler a',
          schedule: schedule || 'Automatic',
          width,
          height,
          seed: currentSeed,
          createdAt: new Date().toISOString(),
          isAdult: isAdultMode,
          hasWarning,
          warningReason
        });
      }
    } catch (err) {
      throw formatBackendCatchError(err, backendUrl, 'generation');
    }
  }

  if (images.length === 0) {
    throw new Error("No image data returned from img2img.");
  }
  return images;
};

/**
 * True 2-Pass Image Hires Fix (A1111/Forge parity):
 *   Pass 1: Generate clean composition & anatomy at native base resolution (txt2img)
 *   Pass 2: Upscale with chosen upscaler (Real-ESRGAN / Anime6B / 4x-UltraSharp / Remacri / Lanczos)
 *           + configurable Hires steps, Hires CFG scale, and Denoising strength refinement
 */
export const generateHiresFixAI = async (params, { onProgress } = {}) => {
  const scale = Number(params.hiresScale || 1.5);
  const hiresUpscaler = params.hiresUpscaler || 'R-ESRGAN 4x+ Anime6B';
  const hiresDenoising = Number(params.hiresDenoising ?? 0.4);
  const hiresSteps = Number(params.hiresSteps || 0);
  const hiresCfg = Number(params.hiresCfg || 0);
  const overrideW = Number(params.hiresWidth || 0);
  const overrideH = Number(params.hiresHeight || 0);
  const baseW = Number(params.width || 1024);
  const baseH = Number(params.height || 1024);

  // Support explicit Resize width/height override (> 0) or Upscale by multiplier, capped at 2048px for T4 VRAM safety
  const rawW = overrideW > 0 ? overrideW : baseW * scale;
  const rawH = overrideH > 0 ? overrideH : baseH * scale;
  const maxEdge = Math.max(rawW, rawH);
  const capFactor = maxEdge > 2048 ? 2048 / maxEdge : 1;
  const targetW = Math.max(512, Math.round((rawW * capFactor) / 64) * 64);
  const targetH = Math.max(512, Math.round((rawH * capFactor) / 64) * 64);

  onProgress?.(`Pass 1/2: Generating base image (${baseW}×${baseH})...`);
  const baseImages = await generateImageAI(params);

  const refineSteps = hiresSteps > 0 ? hiresSteps : Math.max(12, Math.min(28, Number(params.steps || 20)));
  const refineCfg = hiresCfg > 0 ? hiresCfg : Number(params.guidanceScale || 6.5);
  const effectiveScale = Math.max(1.1, Math.min(4, Math.max(targetW / baseW, targetH / baseH)));

  const refinedImages = [];
  for (let idx = 0; idx < baseImages.length; idx++) {
    const baseImg = baseImages[idx];
    const batchTag = baseImages.length > 1 ? ` (${idx + 1}/${baseImages.length})` : '';

    // Pre-upscale Pass 1 output with selected upscaler (skip extra round-trip if Lanczos since img2img resizes with Lanczos)
    // When backend supports server-side image caching, pass tiny ~35-byte serverImageId tokens instead of uploading 5-12 MB PNGs over tunnels!
    let upscaledUrl = baseImg.url;
    let upscaledServerId = baseImg.serverImageId || null;
    if (hiresUpscaler.toLowerCase() !== 'lanczos') {
      try {
        onProgress?.(`Pass 2/2: Upscaling${batchTag} via ${hiresUpscaler} (${targetW}×${targetH})...`);
        const up = await upscaleImageAI({
          sourceImage: baseImg.url,
          serverImageId: baseImg.serverImageId || null,
          skipImageReturn: !!baseImg.serverImageId,
          scale: effectiveScale,
          upscalerName: hiresUpscaler,
        });
        if (up?.[0]?.serverImageId) {
          upscaledServerId = up[0].serverImageId;
          if (up[0].url) upscaledUrl = up[0].url;
        } else if (up?.[0]?.url) {
          upscaledUrl = up[0].url;
          upscaledServerId = null;
        }
      } catch (upErr) {
        if (upErr?.name === 'AbortError' || globalAbortController?.signal?.aborted) throw upErr;
        console.warn('[HiresFix] Pre-upscale skipped, falling back to Lanczos resize:', upErr?.message);
      }
    }

    onProgress?.(`Pass 2/2: Refining details${batchTag} (${targetW}×${targetH}, ${refineSteps} steps)...`);
    const refined = await generateImg2Img({
      ...params,
      sourceImage: upscaledUrl,
      serverImageId: upscaledServerId,
      width: targetW,
      height: targetH,
      seed: baseImg.seed || params.seed,
      batchCount: 1,
      steps: refineSteps,
      guidanceScale: refineCfg,
      denoisingStrength: hiresDenoising,
    });

    if (refined?.[0]) {
      refinedImages.push({
        ...refined[0],
        id: `hires-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
        // Preserve Pass 1 base generation settings separately from Pass 2 Hires Fix settings
        steps: baseImg.steps || params.steps || 20,
        cfg: baseImg.cfg ?? params.guidanceScale ?? 6.5,
        sampler: baseImg.sampler || params.sampler || 'Euler a',
        schedule: baseImg.schedule || params.schedule || 'Automatic',
        baseWidth: baseW,
        baseHeight: baseH,
        width: targetW,
        height: targetH,
        modelUsed: `${baseImg.modelUsed || refined[0].modelUsed} • Hires (${hiresUpscaler})`,
        isHires: true,
        hires: {
          steps: refineSteps,
          cfg: refineCfg,
          denoising: hiresDenoising,
          upscaler: hiresUpscaler,
          scale: Number(effectiveScale.toFixed(2)),
          baseWidth: baseW,
          baseHeight: baseH,
        },
      });
    }
  }

  return refinedImages.length > 0 ? refinedImages : baseImages;
};

export const faceFixImage = async ({
  sourceImage,
  prompt,
  engine = 'CodeFormer',
  detector = 'face_anime',
  fidelity = 0.7,
  denoisingStrength = 0.4,
  baseModel,
  civitaiApiKey,
  regions = null,
}) => {
  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);

  try {
    const resolvedFaceImg = await compressImageForTunnel(sourceImage, backendUrl);
    const preparedRegions = await prepareRegionsPayload(regions);
    const data = await asyncFetch(`${backendUrl}/sdapi/v1/face-fix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: resolvedFaceImg,
        prompt: prompt || '',
        engine,
        detector,
        fidelity,
        denoising_strength: denoisingStrength,
        base_model: typeof baseModel === 'object' && baseModel ? {
            name: baseModel.name,
            fileName: baseModel.version?.fileName || baseModel.fileName,
            downloadUrl: baseModel.version?.downloadUrl || baseModel.downloadUrl,
            architecture: baseModel.version?.baseModel || baseModel.baseModel || "SDXL 1.0"
        } : (baseModel || engine),
        civitai_api_key: civitaiApiKey || "",
        hf_token: typeof window !== 'undefined' ? (localStorage.getItem('omnigen_hf_token') || '').trim() : '',
        ...(preparedRegions ? { regions: preparedRegions } : {}),
      }),
    });

    if (data.error) throw new Error(data.error);

    const hasWarning = Array.isArray(data.warnings) && data.warnings.length > 0;
    const warningReason = hasWarning ? data.warnings.join(' | ') : '';

    if (data.images?.length > 0) {
      const rawB64 = data.images[0];
      const imageUrl = rawB64.startsWith('data:') ? rawB64 : `data:image/png;base64,${rawB64}`;
      return [{
        id: `fix-${Date.now()}`,
        url: imageUrl,
        prompt: prompt || `Face Fix (${engine})`,
        modelUsed: data.source || engine,
        createdAt: new Date().toISOString(),
        hasWarning,
        warningReason,
      }];
    }
    throw new Error("No image data returned from face fix.");
  } catch (err) {
    throw formatBackendCatchError(err, backendUrl, 'facefix');
  }
};

export const inpaintImage = async ({
  prompt,
  negativePrompt = '',
  sourceImage,
  maskImage,
  width = 512,
  height = 768,
  seed = Math.floor(Math.random() * 2147483647),
  batchCount = 1,
  baseModel = '',
  loras = [],
  embeddings = [],
  steps = 20,
  guidanceScale = 6.5,
  isAdultMode = false,
  sampler = 'Euler a',
  denoisingStrength = 0.75
}) => {
  const NSFW_BLOCKLIST = "nsfw, nude, naked, nipples, pornography, explicit, uncensored, genitalia, penis, vagina, pubic hair, sex";
  let activeNegativePrompt = negativePrompt?.trim() || DEFAULT_NEGATIVE_PROMPT;
  if (!isAdultMode) {
    activeNegativePrompt += `, ${NSFW_BLOCKLIST}`;
  }
  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);
  const civitaiApiKey = typeof window !== 'undefined' ? (localStorage.getItem('omnigen_civitai_key') || '') : '';
  const hfToken = typeof window !== 'undefined' ? (localStorage.getItem('omnigen_hf_token') || '').trim() : '';

  const translatedPrompt = await translateToEnglish(prompt);

  const currentModelName = typeof baseModel === 'object' && baseModel ? baseModel.name : baseModel;
  await flushMemoryIfModelChanged(backendUrl, currentModelName);

  try {
    const resolvedInpaintSrc = await ensureDataUrl(sourceImage);
    const resolvedMaskImg = await ensureDataUrl(maskImage);
    const data = await asyncFetch(`${backendUrl}/sdapi/v1/img2img`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: translatedPrompt,
        negative_prompt: activeNegativePrompt,
        init_images: [resolvedInpaintSrc],
        mask: resolvedMaskImg,
        denoising_strength: denoisingStrength,
        steps: steps || 20,
        cfg_scale: guidanceScale || 6.5,
        width,
        height,
        seed,
        sampler_name: sampler,
        base_model: typeof baseModel === 'object' && baseModel ? {
          name: baseModel.name,
          fileName: baseModel.version?.fileName || baseModel.fileName,
          downloadUrl: baseModel.version?.downloadUrl || baseModel.downloadUrl,
          architecture: baseModel.version?.baseModel || baseModel.baseModel || "SDXL 1.0"
        } : baseModel,
        loras: loras.map(l => ({
          name: l.id || l.name,
          weight: l.weight ?? 0.8,
          downloadUrl: l.version?.downloadUrl || l.downloadUrl,
          fileName: l.version?.fileName || l.fileName
        })),
        embeddings: embeddings.map(e => ({
          name: e.id || e.name,
          downloadUrl: e.version?.downloadUrl || e.downloadUrl,
          fileName: e.version?.fileName || e.fileName
        })),
        civitai_api_key: civitaiApiKey,
        hf_token: hfToken,
      }),
    });

    if (data.error) throw new Error(data.error);
    if (data.images?.length > 0) {
      const rawB64 = data.images[0];
      const imageUrl = rawB64.startsWith('data:') ? rawB64 : `data:image/png;base64,${rawB64}`;
      return [{
        id: `inpaint-${Date.now()}`,
        url: imageUrl,
        prompt,
        seed,
        createdAt: new Date().toISOString(),
        isAdult: isAdultMode,
      }];
    }
    throw new Error("No image data returned from inpaint.");
  } catch (err) {
    throw formatBackendCatchError(err, backendUrl, 'inpaint');
  }
};

export const generateVideoAI = async ({
  prompt,
  motion = 'pan_right',
  duration = 5,
  sourceImage = null,
  isAdultMode = false,
}) => {
  const backendUrl = resolveBackendUrl(typeof baseModel !== 'undefined' ? baseModel : null);
  const translatedPrompt = await translateToEnglish(prompt);

  try {
    const res = await fetch(`${backendUrl}/api/video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: translatedPrompt,
        init_image: sourceImage,
        motion,
        duration
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return {
        id: `vid-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        title: prompt.substring(0, 40) + '...',
        prompt,
        motion,
        duration,
        posterUrl: sourceImage || '/vite.svg',
        videoUrl: data.video_url || '',
        createdAt: new Date().toISOString(),
        isAdult: isAdultMode,
        fps: 30,
        resolution: '1280x720',
        source: data.source || 'Unknown'
      };
    }
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || errData.message || `Server returned HTTP ${res.status}`);
  } catch (err) {
    throw new Error(`Video Backend Error (${backendUrl}): ${err.message || "Connection failed"}. Check your proxy server.`);
  }
};


