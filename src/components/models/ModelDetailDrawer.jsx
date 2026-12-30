import React, { useState, useEffect, useRef } from 'react';
import { X, Download, ThumbsUp, Copy, Check, ExternalLink, Heart, FolderPlus, Loader2, RefreshCw, AlertTriangle, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatCount, getModelById } from '../../services/civitaiService';
import { useFavouriteModels } from '../../hooks/useFavouriteModels';
import CustomSelect from '../common/CustomSelect';

function needsFullModelFetch(m) {
  if (!m?.id) return false;
  const v = m.version || m.versions?.[0];
  const hasGalleryImages = Array.isArray(v?.images) && v.images.length > 0;
  return !m.description || !v?.fileName || !hasGalleryImages || v?.isPaid === undefined;
}

export default function ModelDetailDrawer({ model: initialModel, onClose, onSelectAsBase, onAddLora, onAddEmbedding, isFav, onToggleFav }) {
  const { t } = useTranslation();
  const [model, setModel] = useState(initialModel);
  const [loading, setLoading] = useState(() => needsFullModelFetch(initialModel));
  const [fetchError, setFetchError] = useState(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const { folders, moveModelToFolder, favourites, updateFavouriteMetadata } = useFavouriteModels();
  const currentFav = favourites.find(m => m.id === model?.id);
  const updateFavRef = useRef(updateFavouriteMetadata);
  updateFavRef.current = updateFavouriteMetadata;

  useEffect(() => {
    setModel(initialModel);
    setFetchError(null);
    setSelectedImageIdx(0);

    if (!initialModel?.id || !needsFullModelFetch(initialModel)) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    getModelById(initialModel.id)
      .then(fullModel => {
        if (cancelled || !fullModel) return;
        const merged = {
          ...initialModel,
          ...fullModel,
          folder: initialModel.folder,
          addedAt: initialModel.addedAt,
        };
        setModel(merged);

        // Auto-heal older stripped favourite entries in Firestore/profile so they have fileName, previewUrl, stats, etc.
        if (
          isFav &&
          (!initialModel.version?.fileName ||
            !initialModel.previewUrl ||
            initialModel.stats?.downloads === undefined)
        ) {
          updateFavRef.current?.(fullModel);
        }
      })
      .catch(err => {
        if (cancelled) return;
        console.error("Failed to fetch full model details:", err);
        setFetchError(err?.message || 'Could not load full model details from CivitAI.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [initialModel?.id, retryNonce]);

  const [selectedVersionIdx, setSelectedVersionIdx] = useState(0);

  useEffect(() => {
    if (model?.versions && initialModel?.version) {
      const idx = model.versions.findIndex(v => v.id === initialModel.version.id);
      if (idx !== -1) {
        setSelectedVersionIdx(idx);
      } else {
        setSelectedVersionIdx(0);
      }
    } else {
      setSelectedVersionIdx(0);
    }
  }, [model?.versions, initialModel?.version?.id]);

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [copiedWord, setCopiedWord] = useState(null);

  if (!model) return null;

  const version = model.versions?.[selectedVersionIdx] || model.version;
  const triggerWords = version?.trainedWords || [];
  const heroImageUrl = version?.images?.[selectedImageIdx]?.url || version?.imageUrl || model.previewUrl || model.thumbnailUrl || null;
  const downloadCount = model.stats?.downloads ?? model.stats?.downloadCount ?? 0;
  const isSelectedPaid = Boolean(version?.isPaid);
  const isSelectedEarlyAccess = Boolean(version?.isEarlyAccess);
  const hasAnyPaidVersion = Boolean(model.hasPaidVersions || model.versions?.some(v => v.isPaid));
  const bestFreeVersionIdx = (() => {
    if (!Array.isArray(model.versions) || model.versions.length === 0) return -1;
    // Prefer a free version matching the currently viewed baseModel first, then any free version
    const sameBaseIdx = model.versions.findIndex(v => !v.isPaid && v.baseModel && v.baseModel === version?.baseModel);
    if (sameBaseIdx !== -1) return sameBaseIdx;
    return model.versions.findIndex(v => !v.isPaid);
  })();
  const formattedPaidEndDate = version?.paidEndsAt
    ? (() => {
        const d = new Date(version.paidEndsAt);
        return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      })()
    : null;

  const handleCopyWord = (word) => {
    navigator.clipboard.writeText(word);
    setCopiedWord(word);
    setTimeout(() => setCopiedWord(null), 1500);
  };

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-40 overlay-enter"
        style={{ background: 'rgba(0,0,0,0.5)' }}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className="fixed right-0 top-0 bottom-0 z-50 flex flex-col drawer-enter overflow-hidden"
        style={{
          width: 'min(440px, 90vw)',
          backgroundColor: 'var(--surface-1)',
          borderLeft: '1px solid var(--border-subtle)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 h-14 border-b flex-shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}>
          <h2 className="text-[14px] font-semibold truncate pr-4 flex-1" style={{ color: 'var(--text-primary)' }}>
            {model.name}
          </h2>
          <div className="flex items-center gap-1">
            {isFav && (
              <CustomSelect
                value={currentFav?.folder || 'Uncategorized'}
                onChange={val => moveModelToFolder(model.id, val)}
                size="sm"
                className="max-w-[120px]"
                options={folders.map(f => ({ label: f, value: f }))}
              />
            )}

            <button onClick={onToggleFav} className="btn-ghost p-1.5 rounded-md cursor-pointer" title={isFav ? "Remove from Favourites" : "Save to Favourites"}>
              <Heart className={`w-4 h-4 ${isFav ? 'fill-pink-500 text-pink-500' : 'text-slate-400'}`} />
            </button>
            <button onClick={onClose} className="btn-ghost p-1.5 rounded-md cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin mb-4" />
              <p className="text-sm font-medium">Loading model details...</p>
            </div>
          ) : (
            <>
              {/* Fetch error notice (with Retry) */}
              {fetchError && (
                <div className="mx-5 mt-4 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      Could not refresh full details from CivitAI
                    </p>
                    <p className="text-[10px] mt-0.5 break-words" style={{ color: 'var(--text-tertiary)' }}>
                      {fetchError}
                    </p>
                  </div>
                  <button
                    onClick={() => setRetryNonce(n => n + 1)}
                    className="btn-ghost px-2 py-1 rounded text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                    style={{ color: 'var(--text-accent)' }}
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              )}

              {/* Preview Image */}
              {heroImageUrl && (
                <div className="px-5 pt-4">
              <div className="rounded-lg overflow-hidden flex items-center justify-center bg-black" style={{ minHeight: '300px' }}>
                <img
                  src={heroImageUrl}
                  alt={model.name}
                  className="w-full max-h-[400px] object-contain"
                />
              </div>
              {/* Image thumbnails */}
              {version?.images?.length > 1 && (
                <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1 custom-scrollbar">
                  {version.images.map((img, i) => (
                    <img
                      key={i}
                      src={img.url}
                      alt=""
                      onClick={() => setSelectedImageIdx(i)}
                      className={`w-14 h-14 rounded object-cover flex-shrink-0 cursor-pointer transition-opacity ${selectedImageIdx === i ? 'border-2 border-[var(--primary)] opacity-100' : 'opacity-50 hover:opacity-100'}`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="px-5 py-4 space-y-4">
            {/* Meta */}
            <div className="flex items-center gap-4 flex-wrap">
              <span className={`badge ${model.type === 'Checkpoint' ? 'badge-warning' : ''}`}>
                {model.type === 'LORA' ? 'LoRA' : (model.type === 'TextualInversion' ? t('explorer.embedding', 'Embedding') : (model.type === 'Checkpoint' ? t('explorer.checkpointBadge', 'Checkpoint') : model.type))}
              </span>
              {version?.baseModel && (
                <span className="badge badge-neutral">{version.baseModel}</span>
              )}
              {isSelectedPaid && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                  style={{
                    background: 'color-mix(in srgb, var(--warning) 16%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--warning) 45%, transparent)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Lock className="w-3 h-3" style={{ color: 'var(--warning)' }} />
                  {isSelectedEarlyAccess
                    ? t('explorer.earlyAccessPaid', 'Early Access (Paid)')
                    : t('explorer.paidModel', 'Paid Model')}
                </span>
              )}
              <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                <Download className="w-3 h-3" />
                {formatCount(downloadCount)}
              </span>
              {model.stats?.rating !== undefined && (
                <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  <ThumbsUp className="w-3 h-3" />
                  {model.stats.rating}% positive
                </span>
              )}
            </div>

            {/* Creator */}
            <div className="flex items-center gap-2">
              <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>by</span>
              <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                {model.creator}
              </span>
              <a
                href={`https://civitai.com/models/${model.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto flex items-center gap-1 text-[11px] font-medium"
                style={{ color: 'var(--text-accent)' }}
              >
                View on CivitAI <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Version Selector */}
            {model.versions?.length > 1 && (
              <div>
                <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  Version
                </label>
                <CustomSelect
                  value={selectedVersionIdx}
                  onChange={val => {
                    setSelectedVersionIdx(Number(val));
                    setSelectedImageIdx(0);
                  }}
                  size="sm"
                  className="w-full"
                  options={model.versions.map((v, i) => {
                    const accessPrefix = v.isPaid
                      ? (v.isEarlyAccess ? '🔒 [Early Access] ' : '🔒 [Paid] ')
                      : (hasAnyPaidVersion ? '✓ [Free] ' : '');
                    return {
                      label: `${accessPrefix}${v.name} — ${v.baseModel} ${v.fileSize ? `(${v.fileSize} MB)` : ''}`,
                      value: i
                    };
                  })}
                />
              </div>
            )}

            {/* Paid / Early Access Warning */}
            {isSelectedPaid && (
              <div
                className="p-3 rounded-xl border space-y-2"
                style={{
                  background: 'color-mix(in srgb, var(--warning) 12%, var(--surface-0))',
                  borderColor: 'color-mix(in srgb, var(--warning) 45%, transparent)',
                }}
              >
                <div className="flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--warning)' }} />
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {isSelectedEarlyAccess
                        ? `${t('explorer.earlyAccessVersion', 'Early Access Version')}${formattedPaidEndDate ? ` (${formattedPaidEndDate})` : ''}`
                        : t('explorer.paidVersionTitle', 'Paid / Buzz-Gated Version on CivitAI')}
                    </p>
                    <p className="text-[11px] leading-relaxed mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {t('explorer.paidVersionDesc', 'This version requires unlocking on CivitAI and adding your CivitAI API key in Settings. Without paid access, Colab/Kaggle cannot download it.')}
                    </p>
                  </div>
                </div>
                {bestFreeVersionIdx !== -1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVersionIdx(bestFreeVersionIdx);
                      setSelectedImageIdx(0);
                    }}
                    className="btn btn-primary w-full py-1.5 px-3 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    {t('explorer.switchToFreeVersion', 'Switch to Free Version')} ({model.versions[bestFreeVersionIdx].name} — {model.versions[bestFreeVersionIdx].baseModel})
                  </button>
                )}
              </div>
            )}

            {/* Trigger Words */}
            {triggerWords.length > 0 && (
              <div>
                <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  Trigger Words
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {triggerWords.map((word, i) => (
                    <button
                      key={i}
                      onClick={() => handleCopyWord(word)}
                      className="chip text-[11px] gap-1"
                    >
                      {word.length > 40 ? word.slice(0, 40) + '…' : word}
                      {copiedWord === word ? <Check className="w-3 h-3" style={{ color: 'var(--success)' }} /> : <Copy className="w-3 h-3 opacity-40" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* File Info */}
            {version?.fileSize && (
              <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                File: {version.fileName || 'model.safetensors'} • {version.fileSize} MB
              </div>
            )}

            {/* Description */}
            {model.description && (
              <div>
                <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  Description
                </label>
                <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {model.description.length > 500 ? model.description.slice(0, 500) + '…' : model.description}
                </p>
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {/* Action Footer */}
        <div className="px-5 py-3 border-t flex gap-2 flex-shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
          {model.type === 'Checkpoint' ? (
            <button
              disabled={loading}
              onClick={() => onSelectAsBase({
                ...model,
                thumbnailUrl: version?.images?.[0]?.url || version?.imageUrl || model.thumbnailUrl || model.previewUrl || null,
                selectedVersion: version,
              })}
              className={`btn flex-1 disabled:opacity-60 disabled:cursor-wait ${isSelectedPaid ? 'bg-amber-600 hover:bg-amber-500 text-white border-none' : 'btn-primary'}`}
            >
              {loading ? 'Loading details…' : (isSelectedPaid ? 'Use Paid Version (API Key Req.)' : 'Use as Base Model')}
            </button>
          ) : model.type === 'TextualInversion' ? (
            <button
              disabled={loading}
              onClick={() => onAddEmbedding({
                id: model.id,
                versionId: version?.id,
                name: model.name,
                triggerWords: version?.trainedWords || [],
                thumbnailUrl: version?.images?.[0]?.url || version?.imageUrl || model.thumbnailUrl || null,
                baseModel: version?.baseModel,
                downloadUrl: version?.downloadUrl,
                fileName: version?.fileName,
              })}
              className={`btn btn-primary flex-1 ${isSelectedPaid ? 'bg-amber-600 hover:bg-amber-500' : 'bg-blue-500 hover:bg-blue-600'} border-none disabled:opacity-60 disabled:cursor-wait`}
            >
              {loading ? 'Loading details…' : (isSelectedPaid ? 'Add Paid Embedding (API Key Req.)' : 'Add Embedding')}
            </button>
          ) : (
            <button
              disabled={loading}
              onClick={() => onAddLora({
                id: model.id,
                versionId: version?.id,
                name: model.name,
                weight: 0.8,
                triggerWords: version?.trainedWords || [],
                thumbnailUrl: version?.images?.[0]?.url || version?.imageUrl || model.thumbnailUrl || null,
                baseModel: version?.baseModel,
                downloadUrl: version?.downloadUrl,
                fileName: version?.fileName,
              })}
              className={`btn flex-1 disabled:opacity-60 disabled:cursor-wait ${isSelectedPaid ? 'bg-amber-600 hover:bg-amber-500 text-white border-none' : 'btn-primary'}`}
            >
              {loading ? 'Loading details…' : (isSelectedPaid ? 'Add Paid LoRA (API Key Req.)' : 'Add to LoRA Stack')}
            </button>
          )}
          <button onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}
