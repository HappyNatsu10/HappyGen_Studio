import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Download, ThumbsUp, Filter, X, Loader2, Heart, Clock, Folder, RefreshCw, Lock } from 'lucide-react';
import { searchModels, formatCount } from '../../services/civitaiService';
import ModelDetailDrawer from './ModelDetailDrawer';
import FolderSelectModal from './FolderSelectModal';
import { useFavouriteModels } from '../../hooks/useFavouriteModels';
import { useAuth } from '../../context/AuthContext';
import useAppStore from '../../store/useAppStore';
import useModelStore from '../../store/useModelStore';
import CustomSelect from '../common/CustomSelect';
import ErrorCard from '../common/ErrorCard';

const BASE_MODEL_FILTERS = [
  'All',
  // Popular & Supported in HappyGen Studio
  'Illustrious', 'NoobAI', 'Pony', 'Pony V7',
  'SDXL 1.0', 'SDXL 1.0 LCM', 'SDXL Turbo', 'SDXL Lightning', 'SDXL Hyper', 'Animagine',
  'Anima', 'Krea 2', 'Krea 2 Turbo', 'MOSS Image',
  'Flux.1 D', 'Flux.1 S', 'Flux.1 Kontext', 'Flux.1 Krea',
  'Flux.2 D', 'Flux.2 Klein 4B', 'Flux.2 Klein 9B',
  'SD 1.5', 'SD 1.5 LCM', 'SD 1.5 Hyper', 'SD 1.4',
  // Other CivitAI Architectures
  'ZImageBase', 'ZImageTurbo', 'HiDream', 'Qwen', 'Qwen 2', 'Chroma',
  'SD 3', 'SD 3.5', 'SD 3.5 Large', 'SD 3.5 Large Turbo', 'SD 3.5 Medium',
  'SD 2.0', 'SD 2.1', 'SD 2.1 768', 'SD 2.1 Unclip', 'SDXL 0.9',
  'Wan Video', 'LTXV', 'SVD', 'SVD XT',
  'Playground v2', 'PixArt a', 'PixArt E', 'Cascade', 'CosXL',
  'AuraFlow', 'Hunyuan 1', 'Lumina', 'Kolors', 'Other'
];
const TYPE_FILTERS = ['All', 'Checkpoint', 'LORA', 'LoCon', 'DoRA', 'TextualInversion'];
const SORT_OPTIONS = ['Relevance', 'Most Downloaded', 'Highest Rated', 'Newest'];
const CATEGORY_TAGS = ['anime', 'character', 'style', 'concept', 'clothing', 'background', 'poses', 'buildings', 'vehicle', 'action', 'exclusive', 'negative', 'other'];
const CATEGORY_FILTERS = ['All', 'Anime', 'Character', 'Style', 'Concept', 'Clothing', 'Background', 'Poses', 'Buildings', 'Vehicle', 'Action', 'Exclusive', 'Negative', 'Other'];
const STYLE_TAGS = ['anime', 'realistic', 'photorealistic', '3d', 'cartoon', 'illustration', 'painting', 'sketch', 'vintage'];
const STYLE_FILTERS = ['All', 'Anime', 'Realistic', 'Photorealistic', '3D', 'Cartoon', 'Illustration'];

const REALISTIC_NAME_RE = /\b(real(?:istic|ism|vis|ity)?|photo(?:realistic|graphy|gasm)?|juggernaut|cyberrealistic|epicrealism|absolutereality|chilloutmix|analog|film|dslr|majicmix\s*realistic|epiCRealism|dreamshaper\s*xl)\b/i;
const ANIME_NAME_RE = /\b(anime|animagine|waifu|manga|manhwa|counterfeit|meinamix|cetus|anything\s*v|abyssorange|pastelmix|flat2d|cel\s*shad|2d)\b/i;

function resolveStyleBadge(model) {
  const tagsLower = (model?.tags || []).map((t) => String(t || '').toLowerCase());
  const name = String(model?.name || '');
  const base = String(model?.version?.baseModel || '').toLowerCase();

  const hasPhoto = tagsLower.includes('photorealistic');
  const hasReal = hasPhoto || tagsLower.includes('realistic');
  const hasAnime = tagsLower.includes('anime');
  const nameLooksReal = REALISTIC_NAME_RE.test(name);
  const nameLooksAnime = ANIME_NAME_RE.test(name) && !nameLooksReal;

  // Name explicitly indicates realism -> never stamp misleading "Anime"
  if (nameLooksReal) {
    return hasPhoto || /photo/i.test(name) ? 'Photorealistic' : 'Realistic';
  }
  // Both anime & realistic tags present (e.g. Detail Tweaker LoRA / universal utility models)
  if (hasAnime && hasReal) {
    if (nameLooksAnime) return 'Anime';
    return 'Multi-Style';
  }
  if (hasPhoto) return 'Photorealistic';
  if (hasReal) return 'Realistic';
  if (hasAnime) return 'Anime';

  const fallback = tagsLower.find((t) => STYLE_TAGS.includes(t));
  if (fallback) return fallback;
  if (base.includes('illustrious') || base.includes('noobai') || base.includes('animagine')) return 'Anime';
  return null;
}
const SIZE_FILTERS = [
  { label: 'All Sizes', value: 'All' },
  { label: '< 3 GB (SD 1.5 / Light)', value: 'under-3' },
  { label: '3 – 7 GB (SDXL / Pony)', value: '3-7' },
  { label: '≤ 7 GB (T4 Friendly)', value: 'under-7' },
  { label: '7 – 12 GB (Large)', value: '7-12' },
  { label: '12+ GB (Full Flux / Heavy)', value: 'over-12' },
];

function getModelSizeGB(model) {
  const sizeMB = model?.version?.fileSize ?? model?.versions?.[0]?.fileSize ?? null;
  if (!sizeMB || typeof sizeMB !== 'number' || sizeMB <= 0) return null;
  return sizeMB / 1024;
}

function matchesSizeFilter(model, sizeFilter) {
  if (!sizeFilter || sizeFilter === 'All') return true;
  const gb = getModelSizeGB(model);
  if (gb === null) return false;
  switch (sizeFilter) {
    case 'under-3': return gb < 3;
    case '3-7': return gb >= 3 && gb <= 7.2;
    case 'under-7': return gb <= 7.2;
    case '7-12': return gb > 7.2 && gb <= 12.2;
    case 'over-12': return gb > 12.2;
    default: return true;
  }
}

export default function ModelExplorer(props) {
  const { t } = useTranslation();
  const storeIsAdultMode = useAppStore(state => state.isAdultMode);
  const { setBaseModel: storeSetBaseModel, addLora: storeAddLora } = useModelStore();

  const {
    onSelectBaseModel = (model) => {
      const chosenVer = model.selectedVersion || model.version;
      storeSetBaseModel({
        id: model.id,
        name: model.name,
        thumbnailUrl: model.thumbnailUrl,
        version: chosenVer,
        recommendedSettings: chosenVer?.recommendedSettings || model.recommendedSettings || null,
        recommendedSettingsChecked: true,
      });
    },
    onAddLora = storeAddLora,
    isAdultMode = storeIsAdultMode,
    isModal = false,
    forcedBaseModel = null,
    compatibleBaseModels = null,
    forcedType = null,
    allowedTypes = null,
    enableSizeFilter = false,
  } = props;
  const [activeTab, setActiveTab] = useState('Search'); // 'Search' | 'Favourites' | 'Recent'
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState(forcedType || 'All');
  const [baseModelFilter, setBaseModelFilter] = useState(forcedBaseModel && forcedBaseModel !== 'All' ? forcedBaseModel : 'All');
  const [sizeFilter, setSizeFilter] = useState('All');
  const [styleFilter, setStyleFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [activeTagFilter, setActiveTagFilter] = useState('none'); // 'style' or 'category'
  const [sortBy, setSortBy] = useState('Most Downloaded');
  const prevQueryHadTextRef = useRef(false);
  const searchRequestIdRef = useRef(0);
  const searchAbortRef = useRef(null);
  const searchDebounceRef = useRef(null);
  
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [selectedModel, setSelectedModel] = useState(null);

  const [favSortBy, setFavSortBy] = useState('Date Added');
  const [activeFolder, setActiveFolder] = useState('All');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolder, setEditingFolder] = useState(null);
  const [editFolderName, setEditFolderName] = useState('');

  // Scroll visibility
  const [showFilters, setShowFilters] = useState(true);
  const lastScrollY = useRef(0);
  const handleScroll = useCallback((e) => {
    const currentScrollY = e.target.scrollTop;
    const maxScroll = e.target.scrollHeight - e.target.clientHeight;
    
    // Only auto-hide if there's plenty of scroll room (avoids layout shift loop)
    if (currentScrollY > lastScrollY.current + 15 && currentScrollY > 100 && maxScroll > 400) {
      setShowFilters(false);
    } else if (currentScrollY < lastScrollY.current - 15 || currentScrollY <= 10) {
      setShowFilters(true);
    }
    lastScrollY.current = currentScrollY;
  }, []);
  const [favModalModel, setFavModalModel] = useState(null);
  const [isSyncingFavs, setIsSyncingFavs] = useState(false);

  const { favourites, folders, toggleFavourite, isFavourited, createFolder, renameFolder, deleteFolder, addFavourite, removeFavourite, refreshAllFavourites } = useFavouriteModels();

  const handleSyncFavs = useCallback(async () => {
    setIsSyncingFavs(true);
    try {
      await refreshAllFavourites();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSyncingFavs(false);
    }
  }, [refreshAllFavourites]);

  const { currentUser, openAuth } = useAuth();

  const handleFavouriteClick = useCallback((model, e) => {
    if (e) e.stopPropagation();
    if (!currentUser) {
      openAuth('login');
      return;
    }
    if (isFavourited(model.id)) {
      removeFavourite(model.id);
    } else {
      setFavModalModel(model);
    }
  }, [currentUser, openAuth, isFavourited, removeFavourite]);

  // Automatically switch to Relevance sort when user starts typing a search query,
  // and back to Most Downloaded when the search box is cleared.
  const handleQueryChange = useCallback((nextVal) => {
    setQuery(nextVal);
    const hasText = Boolean(nextVal.trim());
    if (hasText && !prevQueryHadTextRef.current) {
      setSortBy('Relevance');
    } else if (!hasText && prevQueryHadTextRef.current && sortBy === 'Relevance') {
      setSortBy('Most Downloaded');
    }
    prevQueryHadTextRef.current = hasText;
  }, [sortBy]);

  const doSearch = useCallback(async (append = false) => {
    if (activeTab !== 'Search') return;

    if (!append) {
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      setCursor(null);
      setHasMore(false);
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    const reqId = ++searchRequestIdRef.current;

    setLoading(true);
    setError(null);
    try {
      const trimmedQuery = query.trim();
      const effectiveSort = trimmedQuery ? sortBy : (sortBy === 'Relevance' ? 'Most Downloaded' : sortBy);
      const data = await searchModels({
        query: trimmedQuery || undefined,
        type: typeFilter !== 'All' ? typeFilter : undefined,
        baseModel: baseModelFilter !== 'All' ? baseModelFilter : undefined,
        tag: activeTagFilter === 'category' && categoryFilter !== 'All' ? categoryFilter.toLowerCase() : (styleFilter !== 'All' ? styleFilter.toLowerCase() : undefined),
        sort: effectiveSort,
        nsfw: isAdultMode || false,
        limit: enableSizeFilter && sizeFilter !== 'All' ? 50 : 20,
        cursor: append ? cursor : undefined,
        signal: controller.signal,
      });

      // Ignore stale responses from earlier keystrokes
      if (reqId !== searchRequestIdRef.current) return;

      if (append) {
        setResults(prev => [...prev, ...data.items]);
      } else {
        setResults(data.items);
      }
      setCursor(data.metadata?.nextCursor || null);
      setHasMore(!!data.metadata?.nextCursor);
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || reqId !== searchRequestIdRef.current) {
        return;
      }
      setError(err);
    } finally {
      if (reqId === searchRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [query, typeFilter, baseModelFilter, categoryFilter, styleFilter, sortBy, isAdultMode, cursor, activeTab, activeTagFilter, enableSizeFilter, sizeFilter]);

  // Initial load + filter changes
  useEffect(() => {
    if (activeTab === 'Search') {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = setTimeout(() => doSearch(false), query.trim() ? 450 : 0);
      return () => {
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      };
    }
  }, [query, typeFilter, baseModelFilter, categoryFilter, styleFilter, sortBy, isAdultMode, activeTab, activeTagFilter, enableSizeFilter, sizeFilter]);

  useEffect(() => {
    return () => {
      if (searchAbortRef.current) searchAbortRef.current.abort();
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    if (forcedBaseModel && forcedBaseModel !== 'All') {
      setBaseModelFilter(forcedBaseModel);
    }
  }, [forcedBaseModel]);

  useEffect(() => {
    if (forcedType) {
      setTypeFilter(forcedType);
    }
  }, [forcedType]);

  const loadMoreRef = useRef(null);

  useEffect(() => {
    if (!loadMoreRef.current || !hasMore || loading || activeTab !== 'Search') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          doSearch(true);
        }
      },
      { rootMargin: '100px' }
    );
    
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [hasMore, loading, activeTab, doSearch]);

  // Handle Tab changes
  let displayResults = activeTab === 'Search' ? results : favourites;

  if (activeTab === 'Search' && enableSizeFilter && sizeFilter !== 'All') {
    displayResults = displayResults.filter(m => matchesSizeFilter(m, sizeFilter));
  }

  if (activeTab === 'Favourites') {
    // Filter by folder
    if (activeFolder !== 'All') {
      displayResults = displayResults.filter(m => m.folder === activeFolder);
    }
    // Filter by query (local search)
    if (query.trim()) {
      const q = query.toLowerCase();
      displayResults = displayResults.filter(m => m.name.toLowerCase().includes(q) || m.creator.toLowerCase().includes(q));
    }
    // Filter by type
    if (typeFilter !== 'All') {
      displayResults = displayResults.filter(m => m.type === typeFilter);
    }
    // Filter by base model (use active baseModelFilter when compatibleBaseModels lets user switch compatible families)
    const actualBase = (compatibleBaseModels && compatibleBaseModels.length > 0)
      ? baseModelFilter
      : ((forcedBaseModel && forcedBaseModel !== 'All') ? forcedBaseModel : baseModelFilter);
    if (actualBase !== 'All') {
      displayResults = displayResults.filter(m => {
        const supported = m.versions ? m.versions.map(v => v.baseModel) : (m.version?.baseModel ? [m.version.baseModel] : []);
        return supported.includes(actualBase);
      });
    }
    // Filter by tags
    if (activeTagFilter === 'style' && styleFilter !== 'All') {
      const target = styleFilter.toLowerCase();
      displayResults = displayResults.filter(m => m.tags?.some(t => t.toLowerCase() === target));
    }
    if (activeTagFilter === 'category' && categoryFilter !== 'All') {
      const target = categoryFilter.toLowerCase();
      displayResults = displayResults.filter(m => m.tags?.some(t => t.toLowerCase() === target));
    }
    // Filter by checkpoint size (Checkpoint selection modal only)
    if (enableSizeFilter && sizeFilter !== 'All') {
      displayResults = displayResults.filter(m => matchesSizeFilter(m, sizeFilter));
    }

    // Sort
    displayResults = [...displayResults].sort((a, b) => {
      if (favSortBy === 'Name (A-Z)') return a.name.localeCompare(b.name);
      if (favSortBy === 'Most Downloaded') return (b.stats?.downloads ?? b.stats?.downloadCount ?? 0) - (a.stats?.downloads ?? a.stats?.downloadCount ?? 0);
      return (b.addedAt || 0) - (a.addedAt || 0); // Date Added (default)
    });
  }

  return (
    <div className="flex-1 min-w-0 w-full flex flex-col overflow-hidden relative">
      {/* Search & Tabs */}
      <div 
        className={`px-3 sm:px-5 pt-3 sm:pt-4 pb-2.5 sm:pb-3 space-y-2.5 sm:space-y-3 transition-all duration-300 ease-in-out shrink-0 overflow-hidden min-w-0 ${
          showFilters ? 'max-h-[500px] opacity-100' : 'max-h-0 py-0 pb-0 opacity-0'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              value={query}
              onChange={e => handleQueryChange(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && activeTab === 'Search') {
                  if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
                  doSearch(false);
                }
              }}
              placeholder={t('explorer.searchPlaceholder', 'Search models & LoRAs on CivitAI...')}
              className="input w-full pl-10 pr-10"
            />
            {query && (
              <button
                onClick={() => handleQueryChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                style={{ color: 'var(--text-tertiary)' }}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          
          <div className="mode-toggle flex items-center shrink-0">
            <button
              onClick={() => setActiveTab('Search')}
              className={`mode-toggle-option ${activeTab === 'Search' ? 'active' : ''}`}
            >
              {t('explorer.search', 'Search')}
            </button>
            <button
              onClick={() => setActiveTab('Favourites')}
              className={`mode-toggle-option flex items-center justify-center ${activeTab === 'Favourites' ? 'active' : ''}`}
            >
              <Heart className="inline w-3 h-3 mr-1" /> {t('explorer.favourites', 'Favourites')}
            </button>
            {activeTab === 'Favourites' && (
              <button 
                onClick={(e) => { e.stopPropagation(); handleSyncFavs(); }} 
                className={`ml-2 p-1.5 rounded hover:bg-white/10 ${isSyncingFavs ? 'opacity-50' : ''}`}
                title="Sync Favourites Metadata"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingFavs ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Filters (Shared) */}
        <div className="flex flex-col gap-2.5 pb-2 border-b border-white/5 overflow-x-auto hide-scrollbar min-w-0 w-full">
          <div className="flex gap-2 items-center min-w-max">
              <span className="text-[11px] font-medium mr-1" style={{ color: 'var(--text-tertiary)' }}>
                <Filter className="inline w-3 h-3 mr-1" />{t('explorer.type', 'Type:')}
              </span>
              {TYPE_FILTERS.map(t_val => {
                const isTypeDisabled = allowedTypes
                  ? !allowedTypes.includes(t_val)
                  : !!forcedType;
                return (
                <button
                  key={t_val}
                  onClick={() => !isTypeDisabled && setTypeFilter(t_val)}
                  className={`chip ${typeFilter === t_val ? 'active' : ''}`}
                  disabled={isTypeDisabled}
                  style={{ opacity: isTypeDisabled && typeFilter !== t_val ? 0.5 : 1, cursor: isTypeDisabled ? 'not-allowed' : 'pointer' }}
                >
                  {t_val === 'All'
                    ? t('explorer.all', 'All')
                    : t_val === 'LORA'
                      ? t('explorer.lora', 'LoRA')
                      : t_val === 'TextualInversion'
                        ? t('explorer.embedding', 'Embedding')
                        : t_val === 'Checkpoint'
                          ? t('explorer.checkpoint', 'Checkpoint')
                          : t_val}
                </button>
                );
              })}

              {compatibleBaseModels && compatibleBaseModels.length > 0 ? (
                <div className="flex items-center gap-2 ml-3">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>{t('explorer.base', 'Base:')}</span>
                  <CustomSelect
                    value={baseModelFilter}
                    onChange={val => setBaseModelFilter(val)}
                    size="sm"
                    className={`min-w-[165px] ${compatibleBaseModels.length === 1 ? 'opacity-80 pointer-events-none' : ''}`}
                    options={compatibleBaseModels.map(opt => ({ label: opt.label, value: opt.value }))}
                  />
                </div>
              ) : (!forcedBaseModel || forcedBaseModel === 'All') ? (
                <div className="flex items-center gap-2 ml-3">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>{t('explorer.base', 'Base:')}</span>
                  <CustomSelect
                    value={baseModelFilter}
                    onChange={val => setBaseModelFilter(val)}
                    size="sm"
                    className="min-w-[120px]"
                    options={BASE_MODEL_FILTERS.map(b => ({ label: b, value: b }))}
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2 ml-3">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>{t('explorer.base', 'Base:')}</span>
                  <CustomSelect
                    value={forcedBaseModel}
                    onChange={() => {}}
                    size="sm"
                    className="min-w-[120px] opacity-80 pointer-events-none"
                    options={[{ label: forcedBaseModel, value: forcedBaseModel }]}
                  />
                </div>
              )}

              {enableSizeFilter && (
                <div className="flex items-center gap-2 ml-3">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                    {t('explorer.size', 'Size:')}
                  </span>
                  <CustomSelect
                    value={sizeFilter}
                    onChange={val => setSizeFilter(val)}
                    size="sm"
                    className="min-w-[145px]"
                    options={SIZE_FILTERS}
                  />
                </div>
              )}

              <div className="ml-auto flex items-center gap-2">
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>{t('explorer.sort', 'Sort:')}</span>
                <CustomSelect
                  value={sortBy}
                  onChange={val => setSortBy(val)}
                  size="sm"
                  className="min-w-[140px]"
                  options={(query.trim() ? SORT_OPTIONS : SORT_OPTIONS.filter(s => s !== 'Relevance')).map(s => ({
                    label: s === 'Relevance'
                      ? t('explorer.sortRelevance', 'Relevance')
                      : s === 'Most Downloaded'
                        ? t('explorer.sortMostDownloaded', 'Most Downloaded')
                        : s === 'Highest Rated'
                          ? t('explorer.sortHighestRated', 'Highest Rated')
                          : t('explorer.sortNewest', 'Newest'),
                    value: s
                  }))}
                />
              </div>
            </div>

            <div className="flex gap-2 items-center min-w-max">
              <span className="text-[11px] font-medium mr-1" style={{ color: 'var(--text-tertiary)' }}>
                {t('explorer.category', 'Category:')}
              </span>
              <CustomSelect
                value={categoryFilter}
                onChange={val => {
                  setCategoryFilter(val);
                  if (val !== 'All') {
                    setActiveTagFilter('category');
                    setStyleFilter('All');
                  } else {
                    setActiveTagFilter('none');
                  }
                }}
                size="sm"
                className="min-w-[140px]"
                options={CATEGORY_FILTERS.map(c => ({
                  label: c === 'All' ? t('explorer.all', 'All') : c,
                  value: c
                }))}
              />

              <span className="text-[11px] font-medium ml-4 mr-1" style={{ color: 'var(--text-tertiary)' }}>
                {t('explorer.style', 'Style:')}
              </span>
              {STYLE_FILTERS.map(s => (
                <button
                  key={s}
                  onClick={() => {
                    setStyleFilter(s);
                    if (s !== 'All') {
                      setActiveTagFilter('style');
                      setCategoryFilter('All');
                    } else {
                      setActiveTagFilter('none');
                    }
                  }}
                  className={`chip ${styleFilter === s && activeTagFilter !== 'category' ? 'active' : ''}`}
                >
                  {s === 'All' ? t('explorer.all', 'All') : s}
                </button>
              ))}
            </div>
          </div>


        {/* Favourites Controls */}
        {activeTab === 'Favourites' && (
          <div className="flex flex-col gap-3 pb-2 border-b border-white/5 overflow-x-auto hide-scrollbar">
            <div className="flex items-center gap-3 min-w-max">
              {/* Folders */}
              <div className="flex gap-2 items-center min-w-max">
                <span className="text-[11px] font-medium mr-1" style={{ color: 'var(--text-tertiary)' }}>
                  {t('explorer.folder', 'Folder:')}
                </span>
                {['All', ...folders].map(f => {
                  const isCustom = f !== 'All' && f !== 'Uncategorized';
                  const isActive = activeFolder === f;
                  const folderCount = f === 'All' 
                    ? favourites.length 
                    : f === 'Uncategorized'
                      ? favourites.filter(m => !m.folder || m.folder === 'Uncategorized').length
                      : favourites.filter(m => m.folder === f).length;
                  
                  if (editingFolder === f) {
                    return (
                      <form
                        key={f}
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (editFolderName.trim() && editFolderName.trim() !== f) {
                            renameFolder(f, editFolderName.trim());
                            setActiveFolder(editFolderName.trim());
                          }
                          setEditingFolder(null);
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={editFolderName}
                          onChange={e => setEditFolderName(e.target.value)}
                          className="input text-[11px] py-1 px-2 h-7 w-28"
                          onBlur={() => setEditingFolder(null)}
                        />
                      </form>
                    );
                  }

                  return (
                    <div key={f} className="flex items-center">
                      <button
                        onClick={() => setActiveFolder(f)}
                        className={`chip ${isActive ? 'active' : ''} ${isCustom && isActive ? 'rounded-r-none pr-1.5' : ''}`}
                      >
                        {f === 'All' ? t('explorer.all', 'All') : f === 'Uncategorized' ? t('explorer.uncategorized', 'Uncategorized') : f} <span className="opacity-60 ml-1">({folderCount})</span>
                      </button>
                      {isCustom && isActive && (
                        <div className="flex items-center h-7 bg-[var(--surface-2)] rounded-r-full border border-l-0 border-white/10 pr-1.5">
                          <button
                            onClick={() => {
                              setEditFolderName(f);
                              setEditingFolder(f);
                            }}
                            className="p-1 hover:text-white text-white/50 cursor-pointer"
                            title={t('explorer.renameFolder', 'Rename Folder')}
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm(`Delete folder "${f}"? Models inside will be moved to Uncategorized.`)) {
                                deleteFolder(f);
                                setActiveFolder('All');
                              }
                            }}
                            className="p-1 hover:text-red-400 text-white/50 cursor-pointer"
                            title={t('explorer.deleteFolder', 'Delete Folder')}
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {isCreatingFolder ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newFolderName.trim()) {
                        createFolder(newFolderName);
                        setActiveFolder(newFolderName.trim());
                      }
                      setIsCreatingFolder(false);
                      setNewFolderName('');
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={newFolderName}
                      onChange={e => setNewFolderName(e.target.value)}
                      placeholder={t('explorer.folderNamePlaceholder', 'Folder name...')}
                      className="input text-[11px] py-1 px-2 h-7 w-28"
                      onBlur={() => setIsCreatingFolder(false)}
                    />
                  </form>
                ) : (
                  <button
                    onClick={() => setIsCreatingFolder(true)}
                    className="chip opacity-60 hover:opacity-100"
                  >
                    + {t('explorer.new', 'New')}
                  </button>
                )}
              </div>

              {/* Sort */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>{t('explorer.sort', 'Sort:')}</span>
                <CustomSelect
                  value={favSortBy}
                  onChange={val => setFavSortBy(val)}
                  size="sm"
                  className="min-w-[140px]"
                  options={[
                    { label: t('explorer.dateAdded', 'Date Added'), value: 'Date Added' },
                    { label: t('explorer.nameAZ', 'Name (A-Z)'), value: 'Name (A-Z)' },
                    { label: t('explorer.mostDownloaded', 'Most Downloaded'), value: 'Most Downloaded' }
                  ]}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Results Grid */}
      <div 
        className="flex-1 overflow-y-auto px-2.5 sm:px-5 pb-5 pt-2"
        onScroll={handleScroll}
      >
        {error && (
          <div className="mb-4">
            <ErrorCard 
              error={error} 
              onDismiss={() => setError(null)} 
              onRetry={() => doSearch(false)} 
            />
          </div>
        )}

        {/* The Grid — fluid auto-fill prevents horizontal clipping on iPad, Split View, Stage Manager & Android windows */}
        <div className="grid gap-2.5 sm:gap-4 grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(178px,1fr))]">
          {displayResults.map(model => {
            let displayModel = model;
            // Dynamically select the version that matches the active compatible/forced base model for Favorites
            const favTargetBase = (compatibleBaseModels && compatibleBaseModels.length > 0) ? baseModelFilter : forcedBaseModel;
            if (activeTab === 'Favourites' && favTargetBase && favTargetBase !== 'All' && model.versions) {
              const matchingVersion = model.versions.find(v => v.baseModel === favTargetBase);
                                   
              if (matchingVersion) {
                displayModel = {
                  ...model,
                  thumbnailUrl: matchingVersion.imageUrl || model.thumbnailUrl,
                  version: matchingVersion,
                };
              }
            }
            return (
            <ModelCard
              key={displayModel.id}
              model={displayModel}
              onClick={() => setSelectedModel(displayModel)}
              isFav={isFavourited(displayModel.id)}
              onToggleFav={(e) => handleFavouriteClick(displayModel, e)}
              showFileSize={enableSizeFilter}
            />
            );
          })}

          {loading && activeTab === 'Search' && Array.from({ length: 8 }).map((_, i) => (
            <div key={`skel-${i}`} className="skeleton aspect-[4/5] sm:aspect-[3/4]" />
          ))}
        </div>

        {/* Infinite Scroll Trigger */}
        {hasMore && activeTab === 'Search' && (
          <div ref={loadMoreRef} className="flex justify-center pt-6 pb-4">
            {loading && <Loader2 className="w-6 h-6 animate-spin text-purple-500" />}
          </div>
        )}

        {/* Empty States */}
        {!loading && activeTab === 'Search' && displayResults.length === 0 && results.length > 0 && enableSizeFilter && sizeFilter !== 'All' && !error && (
          <div className="text-center py-14 space-y-3" style={{ color: 'var(--text-tertiary)' }}>
            <p className="text-[14px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              No checkpoints in this batch match the selected size filter.
            </p>
            <div className="flex items-center justify-center gap-2">
              {hasMore && (
                <button onClick={() => doSearch(true)} className="btn btn-primary text-xs px-4 py-2 cursor-pointer">
                  Load More Results
                </button>
              )}
              <button onClick={() => setSizeFilter('All')} className="btn btn-secondary text-xs px-4 py-2 cursor-pointer">
                Reset Size Filter
              </button>
            </div>
          </div>
        )}

        {!loading && activeTab === 'Search' && results.length === 0 && !error && (
          <div className="text-center py-16" style={{ color: 'var(--text-tertiary)' }}>
            <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: 'var(--surface-2)' }}>
              <Search className="w-6 h-6 opacity-50" />
            </div>
            <p className="text-[14px] font-medium" style={{ color: 'var(--text-secondary)' }}>{t('explorer.searchCivitai', 'Search for models on CivitAI')}</p>
            <p className="text-[12px] mt-1">{t('explorer.searchHint', 'Try "anime", "realistic", or a character name')}</p>
          </div>
        )}

        {activeTab === 'Favourites' && displayResults.length === 0 && (
          <div className="text-center py-16" style={{ color: 'var(--text-tertiary)' }}>
            <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: 'var(--surface-2)' }}>
              <Heart className="w-6 h-6 opacity-50 text-pink-500" />
            </div>
            <p className="text-[14px] font-medium" style={{ color: 'var(--text-secondary)' }}>{t('explorer.noFavourites', 'No favourite models yet')}</p>
            <p className="text-[12px] mt-1">{t('explorer.noFavouritesHint', 'Click the heart icon on any model to save it here')}</p>
          </div>
        )}
      </div>

      {/* Detail Drawer */}
      {selectedModel && (
        <ModelDetailDrawer
          model={selectedModel}
          onClose={() => setSelectedModel(null)}
          onSelectAsBase={(model) => {
            onSelectBaseModel(model);
            setSelectedModel(null);
          }}
          onAddLora={(model) => {
            onAddLora(model);
            setSelectedModel(null);
          }}
          onAddEmbedding={(model) => {
            if (props.onAddEmbedding) props.onAddEmbedding(model);
            setSelectedModel(null);
          }}
          isFav={isFavourited(selectedModel.id)}
          onToggleFav={() => handleFavouriteClick(selectedModel)}
        />
      )}

      {favModalModel && (
        <FolderSelectModal
          model={favModalModel}
          folders={folders}
          onClose={() => setFavModalModel(null)}
          onConfirm={(folderName) => {
            addFavourite(favModalModel, folderName);
            setFavModalModel(null);
          }}
          onCreateFolder={createFolder}
        />
      )}
    </div>
  );
}

function ModelCard({ model, onClick, isFav, onToggleFav, showFileSize = false }) {
  const { t } = useTranslation();
  const [imgError, setImgError] = useState(false);
  const categoryTag = model.tags?.find(tag => CATEGORY_TAGS.includes(tag.toLowerCase()) && !STYLE_TAGS.includes(tag.toLowerCase()));
  const styleTag = resolveStyleBadge(model);
  const sizeGB = showFileSize ? getModelSizeGB(model) : null;
  const activeVersionIsPaid = Boolean(model.version?.isPaid);
  const activeVersionIsEarlyAccess = Boolean(model.version?.isEarlyAccess);
  const hasFreeAlt = Boolean(model.hasFreeVersions ?? model.versions?.some(v => !v.isPaid));
  const showPaidBadge = activeVersionIsPaid || Boolean(model.isAllPaid);

  return (
    <div
      onClick={onClick}
      className="card card-rich text-left overflow-hidden cursor-pointer group flex flex-col h-full relative"
    >
      {/* Thumbnail */}
      <div className="relative overflow-hidden aspect-[4/5] sm:aspect-[3/4]" style={{ background: 'var(--surface-2)' }}>
        {model.thumbnailUrl && !imgError ? (
          <img
            src={model.thumbnailUrl}
            alt={model.name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
            loading="lazy"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-2xl sm:text-3xl" style={{ color: 'var(--text-tertiary)' }}>
            {model.type === 'Checkpoint' ? '🧠' : '🎨'}
          </div>
        )}
        
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity" />

        {/* Badges */}
        <div className="absolute top-1.5 sm:top-2 left-1.5 sm:left-2 flex flex-col gap-0.5 sm:gap-1 items-start pointer-events-none">
          <span className={`badge shadow-sm text-[8px] sm:text-[10px] px-1 sm:px-2 py-0.2 sm:py-0.5 leading-none ${model.type === 'Checkpoint' ? 'badge-warning' : ''}`} style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', border: 'none', color: 'white' }}>
            {model.type === 'LORA' ? 'LoRA' : (model.type === 'TextualInversion' ? t('explorer.embedding', 'Embedding') : (model.type === 'Checkpoint' ? t('explorer.checkpointBadge', 'Checkpoint') : model.type))}
          </span>
          {categoryTag && (
            <span className="badge shadow-sm capitalize text-[7.5px] sm:text-[9px] px-1 sm:px-1.5 py-0.2 sm:py-0.5 leading-none" style={{ background: 'rgba(168,85,247,0.8)', backdropFilter: 'blur(4px)', border: 'none', color: 'white' }}>
              {categoryTag}
            </span>
          )}
          {styleTag && (
            <span className="badge shadow-sm capitalize text-[7.5px] sm:text-[9px] px-1 sm:px-1.5 py-0.2 sm:py-0.5 leading-none" style={{ background: 'rgba(59,130,246,0.8)', backdropFilter: 'blur(4px)', border: 'none', color: 'white' }}>
              {styleTag}
            </span>
          )}
        </div>

        {/* Heart Icon Overlay */}
        <button
          onClick={onToggleFav}
          className={`absolute top-1.5 sm:top-2 right-1.5 sm:right-2 p-1 sm:p-1.5 rounded-full shadow-sm transition-all transform hover:scale-110 ${isFav ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
          style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
        >
          <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isFav ? 'fill-pink-500 text-pink-500' : 'text-white'}`} />
        </button>

        {/* Paid / Early Access Badge */}
        {showPaidBadge && (
          <span
            className="absolute bottom-1.5 sm:bottom-2 left-1.5 sm:left-2 inline-flex items-center gap-0.5 sm:gap-1 px-1.5 py-0.5 rounded-md text-[8px] sm:text-[10px] font-semibold pointer-events-none shadow-sm"
            style={{
              background: 'rgba(217, 119, 6, 0.92)',
              backdropFilter: 'blur(4px)',
              color: '#fffbeb',
            }}
            title={
              hasFreeAlt && !model.isAllPaid
                ? 'Latest version is Paid on CivitAI — open details to pick a Free version'
                : 'Paid / Early Access model on CivitAI (requires unlocking + CivitAI API key)'
            }
          >
            <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
            {activeVersionIsEarlyAccess
              ? (hasFreeAlt && !model.isAllPaid ? 'Early Access · Free ver.' : 'Early Access')
              : (hasFreeAlt && !model.isAllPaid ? 'Paid · Free ver.' : 'Paid')}
          </span>
        )}

        {/* Checkpoint File Size Badge (Checkpoint selector only) */}
        {sizeGB !== null && (
          <span
            className="absolute bottom-1.5 sm:bottom-2 right-1.5 sm:right-2 px-1.5 py-0.5 rounded-md text-[8px] sm:text-[10px] font-mono font-semibold pointer-events-none shadow-sm"
            style={{ background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(4px)', color: '#e2e8f0' }}
          >
            {sizeGB >= 1 ? `${sizeGB.toFixed(1)} GB` : `${Math.round(sizeGB * 1024)} MB`}
          </span>
        )}
      </div>

      {/* Info */}
      <div className="p-1.5 sm:p-3 flex flex-col flex-1">
        <h3 className="text-[11px] sm:text-[13px] font-semibold leading-tight line-clamp-1 sm:line-clamp-2 mb-0.5 sm:mb-1" style={{ color: 'var(--text-primary)' }}>
          {model.name}
        </h3>
        <p className="text-[9px] sm:text-[11px] mt-auto truncate" style={{ color: 'var(--text-tertiary)' }}>
          by {model.creator}
        </p>
      </div>

      {/* Stats strip */}
      <div className="px-2 sm:px-2.5 py-1.5 flex items-center justify-between gap-1.5 min-w-0 border-t" style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-2)' }}>
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <span className="flex items-center gap-0.5 sm:gap-1 text-[9px] sm:text-[10px] font-medium whitespace-nowrap" style={{ color: 'var(--text-tertiary)' }}>
            <Download className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
            {formatCount(model.stats?.downloads ?? model.stats?.downloadCount ?? 0)}
          </span>
          <span className="flex items-center gap-0.5 sm:gap-1 text-[9px] sm:text-[10px] font-medium whitespace-nowrap" style={{ color: 'var(--text-tertiary)' }}>
            <ThumbsUp className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
            {formatCount(model.stats?.thumbsUp ?? model.stats?.thumbsUpCount ?? 0)}
          </span>
        </div>
        {model.version?.baseModel && (
          <span
            className="text-[8.5px] sm:text-[9.5px] font-mono truncate max-w-[74px] text-right"
            style={{ color: 'var(--text-secondary)' }}
            title={model.version.baseModel}
          >
            {model.version.baseModel.replace('SDXL 1.0', 'SDXL').replace('SD 1.5', 'SD1.5')}
          </span>
        )}
      </div>
    </div>
  );
}
