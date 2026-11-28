/**
 * HappyGen Studio — On-Demand UI Language Translation & Permanent Local Cache
 *
 * Used for Tier 2 languages (not pre-bundled in src/locales/), and as an automatic
 * fallback if a lazy locale chunk fails to fetch.
 * Translates en.json once in fast protected batches, then caches permanently in localStorage
 * so every subsequent app launch is instant and 100% offline.
 */

const CACHE_PREFIX = 'happygen_locale_cache_v1_';

// Terms & placeholders that must survive machine translation intact
const PROTECTED_PATTERN =
  /(\{\{[^}]+\}\}|HappyGen Studio|HappyGen|AUTOMATIC1111|Real-ESRGAN|Google Colab|CivitAI|ComfyUI|SD-WebUI-Forge|ADetailer|GFPGAN|ESRGAN|Face ID|Touch ID|SDXL|LoRAs?|VRAM|CFG|API|URL|GPU|TPU|Colab|Kaggle|Forge|Compel|Flux|Anima|Pony|Illustrious|CLIP|VLM|WD14|NSFW|PNG|JPG|WebP|PIN|4K|18\+)/g;

// Google Translate language code aliases
const GOOGLE_LANG_MAP = {
  he: 'iw',
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
  jv: 'jw',
  tw: 'ak',
};

function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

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

  // Use POST with form-urlencoded (CORS simple request — no preflight & no URL length limit)
  const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(gCode)}&dt=t`;
  let res;
  try {
    res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: new URLSearchParams({ q: payload }).toString(),
      },
      12000
    );
  } catch {
    // Fallback to GET if a proxy blocks POST
    res = await fetchWithTimeout(
      `${endpoint}&q=${encodeURIComponent(payload)}`,
      { method: 'GET' },
      12000
    );
  }

  if (!res.ok) throw new Error(`Google Translate HTTP ${res.status}`);
  const data = await res.json();
  const joined = (data?.[0] || []).map((seg) => seg?.[0] || '').join('');
  const parts = joined.split(/\s*\|\|\|\s*HGSEP\s*\|\|\|\s*/i);

  if (parts.length === strings.length) {
    return parts.map((p, i) => restoreText(p.trim(), protectedItems[i].tokens));
  }
  if (strings.length > 1) {
    const mid = Math.floor(strings.length / 2);
    const left = await translateBatchGoogle(strings.slice(0, mid), targetCode);
    const right = await translateBatchGoogle(strings.slice(mid), targetCode);
    return [...left, ...right];
  }
  return [restoreText(joined.trim(), protectedItems[0].tokens)];
}

async function translateBatchLingva(strings, targetCode) {
  const gCode = GOOGLE_LANG_MAP[targetCode] || targetCode;
  const protectedItems = strings.map(protectText);
  const sep = ' |||HGSEP||| ';
  const payload = protectedItems.map((p) => p.protectedStr).join(sep);
  const url = `https://lingva.ml/api/v1/en/${encodeURIComponent(gCode)}/${encodeURIComponent(payload)}`;
  const res = await fetchWithTimeout(url, { method: 'GET' }, 10000);
  if (!res.ok) throw new Error(`Lingva HTTP ${res.status}`);
  const data = await res.json();
  const joined = data?.translation || '';
  const parts = joined.split(/\s*\|\|\|\s*HGSEP\s*\|\|\|\s*/i);
  if (parts.length === strings.length) {
    return parts.map((p, i) => restoreText(p.trim(), protectedItems[i].tokens));
  }
  throw new Error('Lingva separator mismatch');
}

async function translateBatchWithFallback(strings, targetCode) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await translateBatchGoogle(strings, targetCode);
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  try {
    return await translateBatchLingva(strings, targetCode);
  } catch {
    throw lastErr;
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

  // Compact batches (~950 chars / up to 16 strings) so requests are fast and never hit rate/size limits
  const batches = [];
  let curKeys = [];
  let curVals = [];
  let curLen = 0;

  for (const k of keys) {
    const val = enFlat[k];
    if (curKeys.length > 0 && (curLen + val.length > 950 || curKeys.length >= 16)) {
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
  let firstError = null;
  const CONCURRENCY = 2;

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
        } catch (err) {
          if (!firstError) firstError = err;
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
    const reason = firstError?.message || 'Translation service unreachable';
    throw new Error(`TRANSLATION_FAILED: ${reason}`);
  }

  const bundle = unflattenObject(translatedFlat);
  saveCachedLanguage(targetCode, bundle);
  onProgress?.(100);
  return bundle;
}
