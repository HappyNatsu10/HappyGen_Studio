/**
 * HappyGen Studio — On-Demand UI Language Translation & Permanent Local Cache
 *
 * Used only for Tier 2 languages (not pre-bundled in src/locales/).
 * Translates en.json once in fast protected batches, then caches permanently in localStorage
 * so every subsequent app launch is instant and 100% offline.
 */

const CACHE_PREFIX = 'happygen_locale_cache_v1_';

// Terms & placeholders that must survive machine translation intact
const PROTECTED_PATTERN =
  /(\{\{[^}]+\}\}|HappyGen Studio|HappyGen|AUTOMATIC1111|Real-ESRGAN|Google Colab|CivitAI|ComfyUI|SD-WebUI-Forge|ADetailer|GFPGAN|ESRGAN|Face ID|Touch ID|SDXL|LoRAs?|VRAM|CFG|API|URL|GPU|TPU|Colab|Kaggle|Forge|Compel|Flux|Anima|Pony|Illustrious|CLIP|VLM|WD14|NSFW|PNG|JPG|WebP|PIN|4K|18\+)/g;

// Google Translate uses 'iw' for Hebrew and 'zh-CN' for Simplified Chinese
const GOOGLE_LANG_MAP = {
  he: 'iw',
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
};

function flattenObject(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenObject(v, key));
    } else if (typeof v === 'string') {
      out[key] = v;
    }
  }
  return out;
}

function unflattenObject(flat) {
  const result = {};
  for (const [dottedKey, value] of Object.entries(flat)) {
    const parts = dottedKey.split('.');
    let cur = result;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') {
        cur[parts[i]] = {};
      }
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }
  return result;
}

function protectText(text) {
  const tokens = [];
  const protectedStr = String(text).replace(PROTECTED_PATTERN, (match) => {
    const idx = tokens.length;
    tokens.push(match);
    return `__HG${idx}__`;
  });
  return { protectedStr: protectedStr.replace(/\n/g, ' '), tokens };
}

function restoreText(text, tokens) {
  let out = String(text);
  tokens.forEach((tok, idx) => {
    const re = new RegExp(`__\\s*HG\\s*${idx}\\s*__`, 'gi');
    out = out.replace(re, () => tok);
  });
  return out;
}

export function hasCachedLanguage(code) {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${code}`);
    return Boolean(raw && raw.length > 20);
  } catch {
    return false;
  }
}

export function getCachedLanguage(code) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.bundle || null;
  } catch {
    return null;
  }
}

export function saveCachedLanguage(code, bundle) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${CACHE_PREFIX}${code}`,
      JSON.stringify({
        savedAt: Date.now(),
        bundle,
      })
    );
  } catch (err) {
    console.warn('[TranslationService] Could not cache language locally:', err);
  }
}

async function translateBatchGoogle(strings, targetCode) {
  const gCode = GOOGLE_LANG_MAP[targetCode] || targetCode;
  const protectedItems = strings.map(protectText);
  const sep = '\n|||HGSEP|||\n';
  const payload = protectedItems.map((p) => p.protectedStr).join(sep);

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(gCode)}&dt=t&q=${encodeURIComponent(payload)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const joined = (data?.[0] || []).map((seg) => seg?.[0] || '').join('');
  const parts = joined.split(/\s*\|\|\|\s*HGSEP\s*\|\|\|\s*/i);

  if (parts.length === strings.length) {
    return parts.map((p, i) => restoreText(p.trim(), protectedItems[i].tokens));
  }
  // If separator count shifted, split batch in half
  if (strings.length > 1) {
    const mid = Math.floor(strings.length / 2);
    const left = await translateBatchGoogle(strings.slice(0, mid), targetCode);
    const right = await translateBatchGoogle(strings.slice(mid), targetCode);
    return [...left, ...right];
  }
  return [restoreText(joined.trim(), protectedItems[0].tokens)];
}

async function translateBatchMyMemory(strings, targetCode) {
  const results = [];
  for (const str of strings) {
    const { protectedStr, tokens } = protectText(str);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(protectedStr)}&langpair=en|${encodeURIComponent(targetCode)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
    const data = await res.json();
    const translated = data?.responseData?.translatedText || protectedStr;
    results.push(restoreText(translated, tokens));
  }
  return results;
}

async function translateBatchWithFallback(strings, targetCode) {
  try {
    return await translateBatchGoogle(strings, targetCode);
  } catch (googleErr) {
    try {
      return await translateBatchMyMemory(strings, targetCode);
    } catch {
      throw googleErr;
    }
  }
}

/**
 * Translate the full English bundle into targetCode in parallel batches,
 * reporting 0–100 progress and permanently caching the result in localStorage.
 */
export async function translateBundleOnDemand(targetCode, enBundle, onProgress) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('OFFLINE');
  }

  const enFlat = flattenObject(enBundle);
  const keys = Object.keys(enFlat);

  // Chunk into character-safe batches (~1400 chars / up to 20 strings per request)
  const batches = [];
  let curKeys = [];
  let curVals = [];
  let curLen = 0;

  for (const k of keys) {
    const val = enFlat[k];
    if (curKeys.length > 0 && (curLen + val.length > 1400 || curKeys.length >= 20)) {
      batches.push({ keys: curKeys, vals: curVals });
      curKeys = [];
      curVals = [];
      curLen = 0;
    }
    curKeys.push(k);
    curVals.push(val);
    curLen += val.length + 15;
  }
  if (curKeys.length > 0) {
    batches.push({ keys: curKeys, vals: curVals });
  }

  const translatedFlat = {};
  let completed = 0;
  let successBatches = 0;
  const CONCURRENCY = 3;

  onProgress?.(5);

  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const slice = batches.slice(i, i + CONCURRENCY);
    await Promise.all(
      slice.map(async (batch) => {
        try {
          const translatedVals = await translateBatchWithFallback(batch.vals, targetCode);
          batch.keys.forEach((k, idx) => {
            translatedFlat[k] = translatedVals[idx] || batch.vals[idx];
          });
          successBatches++;
        } catch {
          // Graceful per-batch fallback to English if a single batch fails
          batch.keys.forEach((k, idx) => {
            translatedFlat[k] = batch.vals[idx];
          });
        } finally {
          completed++;
          const pct = Math.min(99, Math.round((completed / batches.length) * 100));
          onProgress?.(pct);
        }
      })
    );
  }

  if (successBatches === 0) {
    throw new Error('TRANSLATION_FAILED');
  }

  const bundle = unflattenObject(translatedFlat);
  saveCachedLanguage(targetCode, bundle);
  onProgress?.(100);
  return bundle;
}
