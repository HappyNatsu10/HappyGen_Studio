import { create } from 'zustand';
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval';

const LEGACY_STORE_KEY = 'omnigen-workspace-storage';
const META_STORE_KEY = 'omnigen-workspace-meta-v2';
const BLOB_KEY_PREFIX = 'omnigen-asset-blob:';

const blobKey = (id) => `${BLOB_KEY_PREFIX}${id}`;

/**
 * Convert a data URL or blob URL into a binary Blob using Chromium's native decoder
 * (avoids giant JS string copies and reduces IndexedDB storage by ~33%).
 */
async function urlToBlob(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const res = await fetch(url);
    if (res.ok) {
      return await res.blob();
    }
  } catch (err) {
    console.warn('fetch(url) blob conversion fallback:', err);
  }

  // Fallback manual base64 decode for data: URLs
  if (url.startsWith('data:')) {
    try {
      const [header, b64] = url.split(',');
      const mimeMatch = header.match(/data:([^;]+);base64/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      const binStr = atob(b64);
      const len = binStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    } catch (e) {
      console.warn('Manual base64->Blob decode failed:', e);
    }
  }
  return null;
}

function stripHeavyFields(asset) {
  const { url, ...meta } = asset;
  const isRemoteHttp = typeof url === 'string' && /^https?:\/\//i.test(url);
  return {
    ...meta,
    ...(isRemoteHttp ? { url, hasBlob: false } : { hasBlob: true }),
  };
}

async function persistMetaIndex(assets) {
  try {
    const metaList = assets.map(stripHeavyFields);
    await idbSet(META_STORE_KEY, metaList);
  } catch (err) {
    console.warn('IndexedDB metadata write warning:', err);
  }
}

async function storeAssetBlobAndBuildRuntime(rawAsset, idx = 0) {
  const id = rawAsset.id || `asset_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 7)}`;
  const timestamp = rawAsset.timestamp || Date.now();
  const baseAsset = { ...rawAsset, id, timestamp };

  const url = rawAsset.url;
  if (typeof url === 'string' && (url.startsWith('data:') || url.startsWith('blob:'))) {
    const blob = await urlToBlob(url);
    if (blob) {
      try {
        await idbSet(blobKey(id), blob);
      } catch (err) {
        console.warn(`IndexedDB blob write warning for ${id}:`, err);
      }
      const objectUrl = URL.createObjectURL(blob);
      return { ...baseAsset, url: objectUrl, hasBlob: true };
    }
  }

  return baseAsset;
}

const useWorkspaceStore = create((set, get) => ({
  // Global Assets (in memory, image URLs are lightweight blob: object URLs)
  generatedAssets: [],
  isHydrated: false,

  setGeneratedAssets: async (assets) => {
    const prepared = [];
    for (let i = 0; i < (assets || []).length; i++) {
      prepared.push(await storeAssetBlobAndBuildRuntime(assets[i], i));
    }
    set({ generatedAssets: prepared });
    await persistMetaIndex(prepared);
  },

  addGeneratedAssets: async (newAssets) => {
    if (!Array.isArray(newAssets) || newAssets.length === 0) return;

    // 1. Convert each new image into an individual IndexedDB Blob + lightweight blob: URL
    //    (Never JSON.stringify the entire gallery and never attempt >1MB Firestore writes!)
    const storedAssets = [];
    for (let i = 0; i < newAssets.length; i++) {
      storedAssets.push(await storeAssetBlobAndBuildRuntime(newAssets[i], i));
    }

    // 2. Prepend to in-memory Zustand state
    set((state) => {
      const existingIds = new Set(storedAssets.map((a) => a.id));
      const deduped = state.generatedAssets.filter((a) => !existingIds.has(a.id));
      return { generatedAssets: [...storedAssets, ...deduped] };
    });

    // 3. Persist only the tiny metadata index (~300 bytes per image)
    await persistMetaIndex(get().generatedAssets);
    return storedAssets;
  },

  removeGeneratedAsset: async (assetId) => {
    const current = get().generatedAssets;
    const toRemove = current.filter((a) => a.id === assetId || a.url === assetId);
    const remaining = current.filter((a) => a.id !== assetId && a.url !== assetId);

    set({ generatedAssets: remaining });

    // Free blob: object URLs and remove individual binary blobs from IndexedDB
    for (const asset of toRemove) {
      if (typeof asset.url === 'string' && asset.url.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(asset.url);
        } catch {}
      }
      if (asset.id) {
        try {
          await idbDel(blobKey(asset.id));
        } catch (err) {
          console.warn(`IndexedDB blob delete warning for ${asset.id}:`, err);
        }
      }
    }

    await persistMetaIndex(remaining);
  },

  hydrateWorkspace: async () => {
    if (get().isHydrated) return;

    try {
      let metaList = await idbGet(META_STORE_KEY);

      // One-time lossless migration from legacy single-blob JSON store (omnigen-workspace-storage)
      if (!Array.isArray(metaList)) {
        const legacyRaw = await idbGet(LEGACY_STORE_KEY);
        let legacyAssets = [];
        if (legacyRaw) {
          try {
            const parsed = typeof legacyRaw === 'string' ? JSON.parse(legacyRaw) : legacyRaw;
            legacyAssets = parsed?.state?.generatedAssets || parsed?.generatedAssets || [];
          } catch (parseErr) {
            console.warn('Could not parse legacy workspace storage:', parseErr);
          }
        }

        if (Array.isArray(legacyAssets) && legacyAssets.length > 0) {
          console.log(`[Workspace] Migrating ${legacyAssets.length} legacy gallery items to per-image IndexedDB Blobs...`);
          const migratedRuntime = [];
          for (let i = 0; i < legacyAssets.length; i++) {
            try {
              const item = await storeAssetBlobAndBuildRuntime(legacyAssets[i], i);
              migratedRuntime.push(item);
            } catch (itemErr) {
              console.warn('Skipped corrupted legacy asset during migration:', itemErr);
            }
          }

          set((state) => {
            const existingIds = new Set(state.generatedAssets.map((a) => a.id));
            const merged = [
              ...state.generatedAssets,
              ...migratedRuntime.filter((a) => !existingIds.has(a.id)),
            ];
            return { generatedAssets: merged, isHydrated: true };
          });

          await persistMetaIndex(get().generatedAssets);
          // Delete bloated legacy single-string key so it never eats RAM again
          try {
            await idbDel(LEGACY_STORE_KEY);
          } catch {}
          return;
        }

        set({ isHydrated: true });
        return;
      }

      // Fast parallel-batched hydration of individual image Blobs into lightweight blob: URLs
      const hydrated = [];
      const BATCH_SIZE = 12;
      for (let i = 0; i < metaList.length; i += BATCH_SIZE) {
        const slice = metaList.slice(i, i + BATCH_SIZE);
        const resolved = await Promise.all(
          slice.map(async (meta, offset) => {
            const id = meta.id || `asset_${meta.timestamp || Date.now()}_${i + offset}`;
            if (meta.hasBlob === false && meta.url) {
              return { ...meta, id };
            }
            try {
              const blob = await idbGet(blobKey(id));
              if (blob instanceof Blob) {
                return { ...meta, id, url: URL.createObjectURL(blob), hasBlob: true };
              }
            } catch (err) {
              console.warn(`Failed to load blob for ${id}:`, err);
            }
            return meta.url ? { ...meta, id } : null;
          })
        );
        for (const item of resolved) {
          if (item) hydrated.push(item);
        }
      }

      set((state) => {
        const existingIds = new Set(state.generatedAssets.map((a) => a.id));
        const merged = [
          ...state.generatedAssets,
          ...hydrated.filter((a) => !existingIds.has(a.id)),
        ];
        return { generatedAssets: merged, isHydrated: true };
      });
    } catch (err) {
      console.warn('Workspace hydration warning:', err);
      set({ isHydrated: true });
    }
  },

  // Cross-Module State (Sending data between tabs)
  canvasTargetImage: null,
  setCanvasTargetImage: (url) => set({ canvasTargetImage: url }),

  videoSourceImage: null,
  setVideoSourceImage: (url) => set({ videoSourceImage: url }),

  inpaintSourceImage: null,
  setInpaintSourceImage: (url) => set({ inpaintSourceImage: url }),

  img2imgSourceImage: null,
  setImg2ImgSourceImage: (url) => set({ img2imgSourceImage: url }),
}));

// Auto-hydrate gallery from per-image IndexedDB Blobs on app startup
if (typeof window !== 'undefined') {
  useWorkspaceStore.getState().hydrateWorkspace();
}

export default useWorkspaceStore;
