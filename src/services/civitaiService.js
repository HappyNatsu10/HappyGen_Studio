/**
 * HappyGen Studio v2.0 — CivitAI REST API Service
 * Wraps CivitAI's public API for model/LoRA browsing.
 */

import useAppStore from '../store/useAppStore';
import { extractCreatorRecommendedPreset } from '../utils/modelPresets';

const getBaseUrl = () => {
  const isAdultMode = useAppStore.getState().isAdultMode;
  return isAdultMode ? 'https://civitai.red/api/v1' : 'https://civitai.com/api/v1';
};

// In-memory session cache
const cache = new Map();

function cacheKey(url) {
  return url;
}

async function cachedFetch(url, ttlMs = 120000, signal = undefined) {
  const key = cacheKey(url);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < ttlMs) {
    return cached.data;
  }

  // NOTE: CivitAI's /api/v1/models/{id} endpoint returns 503 to CORS preflight (OPTIONS)
  // requests triggered by custom Authorization headers. Passing the API key via the
  // `?token=` query parameter keeps it a CORS "simple GET" request with zero preflight.
  const civitaiKey = typeof window !== 'undefined' ? (localStorage.getItem('omnigen_civitai_key') || '').trim() : '';
  const buildFetchUrl = (includeToken) => {
    if (!includeToken || !civitaiKey) return url;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}token=${encodeURIComponent(civitaiKey)}`;
  };

  try {
    let res = await fetch(buildFetchUrl(true), signal ? { signal } : undefined);
    // If an expired/invalid saved CivitAI token causes 401/403 on public metadata, retry anonymously
    if ((res.status === 401 || res.status === 403) && civitaiKey) {
      res = await fetch(buildFetchUrl(false), signal ? { signal } : undefined);
    }

    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.message || errJson?.error || '';
      } catch {}
      throw new Error(`CivitAI API error: ${res.status} ${res.statusText}${detail ? ` - ${detail}` : ''}`);
    }

    const data = await res.json();
    cache.set(key, { data, ts: Date.now() });
    return data;
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw err;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('CivitAI connection error: You appear to be offline. Please check your internet connection.');
    }
    const msg = (err?.message || '').toLowerCase();
    if (msg.includes('failed to fetch') || msg.includes('networkerror') || err?.name === 'TypeError') {
      throw new Error('CivitAI connection error: Unable to reach CivitAI servers. Please check your internet connection.');
    }
    throw err;
  }
}

/**
 * Search models on CivitAI.
 * @param {Object} params
 * @param {string} params.query - Search term
 * @param {string} params.type - "Checkpoint" | "LORA" | "TextualInversion" | undefined (all)
 * @param {string} params.baseModel - "SDXL 1.0" | "Pony" | "SD 1.5" | "Illustrious" | undefined
 * @param {string} params.sort - "Highest Rated" | "Most Downloaded" | "Newest"
 * @param {boolean} params.nsfw - include NSFW results
 * @param {number} params.limit - results per page (max 100)
 * @param {string} params.cursor - pagination cursor
 */
export async function searchModels({
  query = '',
  type,
  baseModel,
  sort = 'Most Downloaded',
  nsfw = false,
  limit = 20,
  tag,
  cursor,
  signal,
} = {}) {
  const params = new URLSearchParams();
  
  let actualQuery = query;
  let actualBaseModel = baseModel;

  // Civitai doesn't have an "Animagine" base model (it's SDXL 1.0), so we use a keyword search instead
  if (baseModel === 'Animagine') {
    actualBaseModel = 'SDXL 1.0';
    actualQuery = actualQuery ? `${actualQuery} Animagine` : 'Animagine';
  }

  if (actualQuery) params.set('query', actualQuery);
  if (type) params.set('types', type);
  if (actualBaseModel && actualBaseModel !== 'All') params.set('baseModels', actualBaseModel);
  if (tag) params.set('tag', tag);
  // IMPORTANT: On CivitAI's REST API, passing `sort=Most Downloaded` together with `query`
  // disables full-phrase relevance ranking and returns popular results matching only a single word.
  // Omitting `sort` when `sort === 'Relevance'` (the default while searching) preserves full multi-word matching.
  if (sort && sort !== 'Relevance') {
    params.set('sort', sort);
  } else if (!actualQuery) {
    params.set('sort', 'Most Downloaded');
  }
  
  // If we're on the .red domain, nsfw is effectively implied/allowed, but we can pass it anyway
  // If we're on .com, it'll respect it up to their safety limits
  params.set('nsfw', (nsfw || useAppStore.getState().isAdultMode).toString());
  params.set('limit', limit.toString());
  if (cursor) params.set('cursor', cursor);

  const url = `${getBaseUrl()}/models?${params.toString()}`;
  const data = await cachedFetch(url, actualQuery ? 60000 : 300000, signal);

  return {
    items: (data.items || []).map(normalizeModel),
    metadata: data.metadata || {},
  };
}

/**
 * Get a single model by ID (with automatic .com <-> .red fallback for NSFW/favourited models).
 */
export async function getModelById(modelId) {
  const primaryBase = getBaseUrl();
  const fallbackBase = primaryBase.includes('civitai.red')
    ? 'https://civitai.com/api/v1'
    : 'https://civitai.red/api/v1';

  try {
    const data = await cachedFetch(`${primaryBase}/models/${modelId}`, 300000);
    return normalizeModel(data);
  } catch (primaryErr) {
    try {
      const data = await cachedFetch(`${fallbackBase}/models/${modelId}`, 300000);
      return normalizeModel(data);
    } catch {
      throw primaryErr;
    }
  }
}

/**
 * Get a model version by version ID.
 */
export async function getModelVersionById(versionId) {
  const primaryBase = getBaseUrl();
  const fallbackBase = primaryBase.includes('civitai.red')
    ? 'https://civitai.com/api/v1'
    : 'https://civitai.red/api/v1';

  try {
    const data = await cachedFetch(`${primaryBase}/model-versions/${versionId}`, 300000);
    return normalizeVersion(data);
  } catch (primaryErr) {
    try {
      const data = await cachedFetch(`${fallbackBase}/model-versions/${versionId}`, 300000);
      return normalizeVersion(data);
    } catch {
      throw primaryErr;
    }
  }
}

/**
 * Resolve CivitAI Paid / Early Access status for a model version.
 */
function resolvePaidAccessInfo(v) {
  if (!v) return { isPaid: false, isEarlyAccess: false, paidEndsAt: null };
  const pa = v.paidAccess;
  if (pa) {
    if (pa.permanent === true) {
      return { isPaid: true, isEarlyAccess: false, paidEndsAt: null };
    }
    if (pa.endsAt) {
      const endsMs = new Date(pa.endsAt).getTime();
      if (!Number.isNaN(endsMs) && endsMs > Date.now()) {
        return { isPaid: true, isEarlyAccess: true, paidEndsAt: pa.endsAt };
      }
      return { isPaid: false, isEarlyAccess: false, paidEndsAt: null };
    }
    return { isPaid: true, isEarlyAccess: false, paidEndsAt: null };
  }
  if (v.availability === 'EarlyAccess') {
    return { isPaid: true, isEarlyAccess: true, paidEndsAt: v.earlyAccessEndsAt || null };
  }
  if (v.availability === 'Private') {
    return { isPaid: true, isEarlyAccess: false, paidEndsAt: null };
  }
  if (v.earlyAccessEndsAt) {
    const endsMs = new Date(v.earlyAccessEndsAt).getTime();
    if (!Number.isNaN(endsMs) && endsMs > Date.now()) {
      return { isPaid: true, isEarlyAccess: true, paidEndsAt: v.earlyAccessEndsAt };
    }
  }
  return { isPaid: false, isEarlyAccess: false, paidEndsAt: null };
}

/**
 * Normalize a CivitAI model response into a clean shape.
 */
function normalizeModel(raw) {
  const latestVersion = raw.modelVersions?.[0];
  const previewImage = latestVersion?.images?.[0];
  const rawDesc = raw.description || '';
  const versions = (raw.modelVersions || []).map(v => normalizeVersion(v, rawDesc, raw.name));
  const primaryVersion = latestVersion ? (() => {
    const primaryFile = latestVersion.files?.find(f => f.primary) || latestVersion.files?.find(f => f.type === 'Model') || latestVersion.files?.[0];
    const rec = extractCreatorRecommendedPreset(rawDesc, latestVersion.description || '', {
      name: raw.name,
      baseModel: latestVersion.baseModel,
      fileName: primaryFile?.name,
    });
    const paidInfo = resolvePaidAccessInfo(latestVersion);
    return {
      id: latestVersion.id,
      name: latestVersion.name,
      baseModel: latestVersion.baseModel,
      trainedWords: latestVersion.trainedWords || [],
      downloadUrl: primaryFile?.downloadUrl || null,
      fileSize: primaryFile?.sizeKB
        ? Math.round(primaryFile.sizeKB / 1024)
        : null,
      fileName: primaryFile?.name || null,
      recommendedSettings: rec,
      ...paidInfo,
    };
  })() : null;

  const hasPaidVersions = Boolean(raw.hasActivePaidAccess || versions.some(v => v.isPaid) || primaryVersion?.isPaid);
  const hasFreeVersions = versions.length > 0 ? versions.some(v => !v.isPaid) : !primaryVersion?.isPaid;
  const isAllPaid = versions.length > 0 ? versions.every(v => v.isPaid) : Boolean(primaryVersion?.isPaid);

  return {
    id: raw.id,
    name: raw.name,
    type: raw.type, // "Checkpoint" | "LORA" | "TextualInversion"
    nsfw: raw.nsfw,
    nsfwLevel: raw.nsfwLevel,
    hasPaidVersions,
    hasFreeVersions,
    isAllPaid,
    creator: raw.creator?.username || 'Unknown',
    creatorAvatar: raw.creator?.image || null,
    tags: raw.tags || [],
    baseModels: raw.baseModels || [],
    stats: {
      downloads: raw.stats?.downloadCount || 0,
      thumbsUp: raw.stats?.thumbsUpCount || 0,
      rating: raw.stats?.thumbsUpCount
        ? Math.round((raw.stats.thumbsUpCount / (raw.stats.thumbsUpCount + (raw.stats?.thumbsDownCount || 0))) * 100)
        : 0,
    },
    // Latest version info
    version: primaryVersion,
    recommendedSettings: primaryVersion?.recommendedSettings || null,
    // All versions
    versions,
    // Preview
    thumbnailUrl: previewImage?.url
      ? getImageUrl(previewImage.url, 320)
      : null,
    previewUrl: previewImage?.url
      ? getImageUrl(previewImage.url, 768)
      : null,
    previewNsfwLevel: previewImage?.nsfwLevel || 1,
    // Description
    description: stripHtml(rawDesc),
  };
}

function normalizeVersion(v, modelDescription = '', modelName = '') {
  const primaryFile = v.files?.find(f => f.primary) || v.files?.find(f => f.type === 'Model') || v.files?.[0];
  const recommendedSettings = extractCreatorRecommendedPreset(modelDescription, v.description || '', {
    name: modelName || v.name,
    baseModel: v.baseModel,
    fileName: primaryFile?.name,
  });
  const paidInfo = resolvePaidAccessInfo(v);
  return {
    id: v.id,
    name: v.name,
    baseModel: v.baseModel,
    trainedWords: v.trainedWords || [],
    downloadUrl: primaryFile?.downloadUrl || null,
    fileSize: primaryFile?.sizeKB
      ? Math.round(primaryFile.sizeKB / 1024)
      : null,
    fileName: primaryFile?.name || null,
    recommendedSettings,
    ...paidInfo,
    images: (v.images || []).slice(0, 6).map(img => ({
      url: getImageUrl(img.url, 512),
      nsfwLevel: img.nsfwLevel || 1,
      width: img.width,
      height: img.height,
    })),
    stats: {
      downloads: v.stats?.downloadCount || 0,
      thumbsUp: v.stats?.thumbsUpCount || 0,
    },
  };
}

/**
 * CivitAI image URLs support width transformation.
 */
function getImageUrl(url, width = 320) {
  if (!url) return null;
  // CivitAI images support /width=X/ transforms
  return url.replace('/original=true/', `/width=${width}/`);
}

/**
 * Strip HTML tags from CivitAI descriptions.
 */
function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
}

/**
 * Format download count for display.
 */
export function formatCount(num) {
  if (!num) return '0';
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toString();
}
