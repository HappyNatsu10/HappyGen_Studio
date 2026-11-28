/**
 * HappyGen Studio — On-Demand UI Language Translation & Permanent Local Cache
 *
 * Used for Tier 2 languages (not pre-bundled in src/locales/), and as an automatic
 * fallback if a lazy locale chunk fails to fetch.
 * Primary: Google Translate POST batches (fast when unthrottled).
 * Fallback: Batched MyMemory API (50,000 chars/day per user IP, CORS-enabled) with
 * an automatic circuit breaker so a Google 429 switches cleanly to MyMemory right away.
 */

const CACHE_PREFIX = 'happygen_locale_cache_v1_';

// Terms & placeholders that must survive machine translation intact
const PROTECTED_PATTERN =
  /(\{\{[^}]+\}\}|HappyGen Studio|HappyGen|AUTOMATIC1111|Real-ESRGAN|Google Colab|CivitAI|ComfyUI|SD-WebUI-Forge|ADetailer|GFPGAN|ESRGAN|Face ID|Touch ID|SDXL|LoRAs?|VRAM|CFG|API|URL|GPU|TPU|Colab|Kaggle|Forge|Compel|Flux|Anima|Pony|Illustrious|CLIP|VLM|WD14|NSFW|PNG|JPG|WebP|PIN|4K|18\+)/g;

// Provider language code aliases
const GOOGLE_LANG_MAP = {
  he: 'iw',
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
  jv: 'jw',
  tw: 'ak',
};

const MYMEMORY_LANG_MAP = {
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
  he: 'he-IL',
  no: 'nb',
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
  return { protectedStr: protectedStr.replace(/\r?\n/g, ' '), tokens };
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

  const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(gCode)}&dt=t`;
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ q: payload }).toString(),
    },
    10000
  );

  if (!res.ok) throw new Error(`Google HTTP ${res.status}`);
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

async function translateSubBatchMyMemory(items, targetCode) {
  const mmCode = MYMEMORY_LANG_MAP[targetCode] || targetCode;
  const payload = items.map((p) => p.protectedStr).join('\n');
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(payload)}&langpair=en|${encodeURIComponent(mmCode)}&de=support@happygenstudio.online`;
  const res = await fetchWithTimeout(url, { method: 'GET' }, 12000);
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  const status = Number(data?.responseStatus || 200);
  const rawTranslated = data?.responseData?.translatedText || '';

  if (status === 429 || /MYMEMORY WARNING/i.test(rawTranslated)) {
    throw new Error('MyMemory daily quota reached');
  }
  if (status >= 400 || !rawTranslated) {
    throw new Error(data?.responseDetails || `MyMemory status ${status}`);
  }

  const lines = rawTranslated.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length === items.length) {
    return lines.map((line, i) => restoreText(line, items[i].tokens));
  }
  // If newline count shifted, split batch cleanly
  if (items.length > 1) {
    const mid = Math.floor(items.length / 2);
    const left = await translateSubBatchMyMemory(items.slice(0, mid), targetCode);
    const right = await translateSubBatchMyMemory(items.slice(mid), targetCode);
    return [...left, ...right];
  }
  return [restoreText(rawTranslated.trim(), items[0].tokens)];
}

/**
 * Batched MyMemory translation respecting MyMemory's 500-char request cap.
 */
async function translateBatchMyMemory(strings, targetCode) {
  const protectedItems = strings.map(protectText);
  const subBatches = [];
  let cur = [];
  let curLen = 0;

  for (const item of protectedItems) {
    // Keep well under MyMemory's 500-char limit
    if (cur.length > 0 && (curLen + item.protectedStr.length + 1 > 430 || cur.length >= 10)) {
      subBatches.push(cur);
      cur = [];
      curLen = 0;
    }
    cur.push(item);
    curLen += item.protectedStr.length + 1;
  }
  if (cur.length > 0) subBatches.push(cur);

  const output = [];
  for (const sub of subBatches) {
    // Single string longer than 480 chars: translate truncated/as-is fallback gracefully
    if (sub.length === 1 && sub[0].protectedStr.length > 480) {
      output.push(restoreText(sub[0].protectedStr, sub[0].tokens));
      continue;
    }
    const translated = await translateSubBatchMyMemory(sub, targetCode);
    output.push(...translated);
  }
  return output;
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

  // Compact batches (~850 chars / up to 14 strings)
  const batches = [];
  let curKeys = [];
  let curVals = [];
  let curLen = 0;

  for (const k of keys) {
    const val = enFlat[k];
    if (curKeys.length > 0 && (curLen + val.length > 850 || curKeys.length >= 14)) {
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

  // Circuit breaker: if Google returns 429/CORS-error on a batch, immediately switch
  // the remaining batches straight to Batched MyMemory without wasting retries.
  let googleHealthy = true;
  const CONCURRENCY = 2;

  onProgress?.(4);

  const runBatch = async (batch) => {
    if (googleHealthy) {
      try {
        return await translateBatchGoogle(batch.vals, targetCode);
      } catch {
        googleHealthy = false;
      }
    }
    return await translateBatchMyMemory(batch.vals, targetCode);
  };

  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const slice = batches.slice(i, i + CONCURRENCY);
    await Promise.all(
      slice.map(async (batch) => {
        try {
          const translatedVals = await runBatch(batch);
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
    const reason = firstError?.message || 'Translation service temporarily busy';
    throw new Error(`TRANSLATION_FAILED: ${reason}`);
  }

  const bundle = unflattenObject(translatedFlat);
  saveCachedLanguage(targetCode, bundle);
  onProgress?.(100);
  return bundle;
}
