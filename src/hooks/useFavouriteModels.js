import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getModelById } from '../services/civitaiService';

function sanitizeVersionForFavourite(v) {
  if (!v) return null;
  return {
    id: v.id || null,
    name: v.name || 'Unknown',
    baseModel: v.baseModel || 'Unknown',
    downloadUrl: v.downloadUrl || null,
    fileName: v.fileName || null,
    fileSize: v.fileSize ?? null,
    trainedWords: Array.isArray(v.trainedWords) ? v.trainedWords.slice(0, 20) : [],
    imageUrl: v.images?.[0]?.url || v.imageUrl || null,
    recommendedSettings: v.recommendedSettings || null,
  };
}

function buildFavouriteRecord(fullModel, existing = {}, folderName = null) {
  const safeVersion = fullModel.version || fullModel.versions?.[0] || existing.version || {};
  const downloads = fullModel.stats?.downloads ?? fullModel.stats?.downloadCount ?? existing.stats?.downloads ?? existing.stats?.downloadCount ?? 0;
  const thumbsUp = fullModel.stats?.thumbsUp ?? fullModel.stats?.thumbsUpCount ?? fullModel.stats?.favoriteCount ?? existing.stats?.thumbsUp ?? existing.stats?.thumbsUpCount ?? 0;
  const rating = fullModel.stats?.rating ?? existing.stats?.rating ?? null;
  const firstVersionImg = fullModel.versions?.[0]?.images?.[0]?.url || fullModel.versions?.[0]?.imageUrl || null;
  const thumbnailUrl = fullModel.thumbnailUrl || fullModel.images?.[0]?.url || firstVersionImg || existing.thumbnailUrl || null;
  const previewUrl = fullModel.previewUrl || firstVersionImg || thumbnailUrl || existing.previewUrl || null;
  const rawDesc = typeof fullModel.description === 'string' ? fullModel.description.trim() : (existing.description || '');

  return {
    ...existing,
    id: fullModel.id ?? existing.id,
    name: fullModel.name || existing.name || 'Unknown',
    type: fullModel.type || existing.type || 'Unknown',
    creator: typeof fullModel.creator === 'string'
      ? fullModel.creator
      : (fullModel.creator?.username || existing.creator || 'Unknown'),
    thumbnailUrl,
    previewUrl,
    description: rawDesc ? rawDesc.slice(0, 600) : '',
    stats: {
      downloads,
      thumbsUp,
      ...(rating !== null ? { rating } : {}),
      downloadCount: downloads,
      thumbsUpCount: thumbsUp,
    },
    tags: Array.isArray(fullModel.tags)
      ? fullModel.tags.filter(t => typeof t === 'string').slice(0, 25)
      : (existing.tags || []),
    version: sanitizeVersionForFavourite(safeVersion),
    recommendedSettings: safeVersion.recommendedSettings || fullModel.recommendedSettings || existing.recommendedSettings || null,
    versions: Array.isArray(fullModel.versions) && fullModel.versions.length > 0
      ? fullModel.versions.map(sanitizeVersionForFavourite).filter(Boolean)
      : (existing.versions || []),
    addedAt: existing.addedAt || Date.now(),
    folder: folderName ?? existing.folder ?? 'Uncategorized',
  };
}

export function useFavouriteModels() {
  const { currentUser, updateProfile, openAuth } = useAuth();

  const favourites = currentUser?.favouriteModels || [];
  const folders = currentUser?.favouriteFolders || ['Uncategorized'];

  const isFavourited = useCallback((modelId) => {
    return favourites.some(m => m.id === modelId);
  }, [favourites]);

  const removeFavourite = useCallback((modelId) => {
    if (!currentUser) return;
    const newFavourites = favourites.filter(m => m.id !== modelId);
    updateProfile({ favouriteModels: newFavourites });
  }, [currentUser, favourites, updateProfile]);

  const addFavourite = useCallback(async (model, folderName = 'Uncategorized') => {
    if (!currentUser) {
      openAuth('login');
      return;
    }
    if (isFavourited(model.id)) return;

    let fullModel = model;
    try {
      const fetched = await getModelById(model.id);
      if (fetched) fullModel = fetched;
    } catch (err) {
      console.error("Failed to fetch full model for favorite:", err);
    }

    const modelDataToSave = buildFavouriteRecord(fullModel, {}, folderName);
    updateProfile({ favouriteModels: [...favourites, modelDataToSave] });
  }, [currentUser, favourites, isFavourited, updateProfile, openAuth]);

  const updateFavouriteMetadata = useCallback((fullModel) => {
    if (!currentUser || !fullModel?.id) return;
    const idx = favourites.findIndex(m => m.id === fullModel.id);
    if (idx === -1) return;

    const existing = favourites[idx];
    const upgraded = buildFavouriteRecord(fullModel, existing);
    const newFavourites = [...favourites];
    newFavourites[idx] = upgraded;
    updateProfile({ favouriteModels: newFavourites });
  }, [currentUser, favourites, updateProfile]);

  const toggleFavourite = useCallback((model) => {
    if (!currentUser) {
      openAuth('login');
      return;
    }

    if (isFavourited(model.id)) {
      removeFavourite(model.id);
    } else {
      addFavourite(model, 'Uncategorized');
    }
  }, [currentUser, isFavourited, removeFavourite, addFavourite, openAuth]);


  const createFolder = useCallback((folderName) => {
    if (!currentUser) return;
    const name = folderName.trim();
    if (!name || folders.includes(name)) return;
    updateProfile({ favouriteFolders: [...folders, name] });
  }, [currentUser, folders, updateProfile]);

  const moveModelToFolder = useCallback((modelId, folderName) => {
    if (!currentUser) return;
    const newFavourites = favourites.map(m => 
      m.id === modelId ? { ...m, folder: folderName } : m
    );
    updateProfile({ favouriteModels: newFavourites });
  }, [currentUser, favourites, updateProfile]);

  const renameFolder = useCallback((oldName, newName) => {
    if (!currentUser) return;
    const trimmedNewName = newName.trim();
    if (!trimmedNewName || folders.includes(trimmedNewName)) return;

    const newFolders = folders.map(f => f === oldName ? trimmedNewName : f);
    const newFavourites = favourites.map(m => 
      m.folder === oldName ? { ...m, folder: trimmedNewName } : m
    );

    updateProfile({ 
      favouriteFolders: newFolders,
      favouriteModels: newFavourites
    });
  }, [currentUser, folders, favourites, updateProfile]);

  const deleteFolder = useCallback((folderName) => {
    if (!currentUser) return;
    
    const newFolders = folders.filter(f => f !== folderName);
    const newFavourites = favourites.map(m => 
      m.folder === folderName ? { ...m, folder: 'Uncategorized' } : m
    );

    updateProfile({ 
      favouriteFolders: newFolders,
      favouriteModels: newFavourites
    });
  }, [currentUser, folders, favourites, updateProfile]);

  const refreshAllFavourites = useCallback(async () => {
    if (!currentUser) return 0;
    
    let updatedCount = 0;
    const newFavourites = [...favourites];
    
    for (let i = 0; i < newFavourites.length; i++) {
      const model = newFavourites[i];
      try {
        const fullModel = await getModelById(model.id);
        if (fullModel) {
          newFavourites[i] = buildFavouriteRecord(fullModel, model);
          updatedCount++;
        }
      } catch (err) {
        console.error("Failed to refresh model:", model.id, err);
      }
    }
    
    if (updatedCount > 0) {
      updateProfile({ favouriteModels: newFavourites });
    }
    return updatedCount;
  }, [currentUser, favourites, updateProfile]);

  return {
    favourites,
    folders,
    isFavourited,
    toggleFavourite,
    addFavourite,
    removeFavourite,
    updateFavouriteMetadata,
    refreshAllFavourites,
    createFolder,
    moveModelToFolder,
    renameFolder,
    deleteFolder,
    favouriteCount: favourites.length
  };
}
