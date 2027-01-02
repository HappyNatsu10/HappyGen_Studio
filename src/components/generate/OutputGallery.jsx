import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Copy, Check, Send, Sparkles, ImagePlus, Maximize2, Brush, Trash2, AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import ImageViewerModal from '../common/ImageViewerModal';
import { saveImageToGallery } from '../../utils/mediaUtils';
import { embedGenerationMetadataInBlob } from '../../utils/pngMetadata';
import useAppStore from '../../store/useAppStore';
import useWorkspaceStore from '../../store/useWorkspaceStore';

export default function OutputGallery({ results, isGenerating, onSendToCanvas, onCreateVariant, onUpscale, onDelete }) {
  const { t } = useTranslation();
  const [activeIdx, setActiveIdx] = useState(0);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [imageToDelete, setImageToDelete] = useState(null);

  const touchStartRef = useRef(null);
  const isSwipingRef = useRef(false);

  const handleTouchStart = (e) => {
    if (results.length <= 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now()
    };
    isSwipingRef.current = false;
  };

  const handleTouchMove = (e) => {
    if (!touchStartRef.current) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      isSwipingRef.current = true;
    }
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    const threshold = 40;

    if (Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(dy)) {
      isSwipingRef.current = true;
      if (dx < 0) {
        // Swiped left -> next
        setActiveIdx((prev) => (prev < results.length - 1 ? prev + 1 : 0));
      } else {
        // Swiped right -> prev
        setActiveIdx((prev) => (prev > 0 ? prev - 1 : results.length - 1));
      }
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 250);
    } else {
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 50);
    }
    touchStartRef.current = null;
  };

  useEffect(() => {
    if (results.length > 0 && activeIdx >= results.length) {
      setActiveIdx(results.length - 1);
    }
  }, [results.length, activeIdx]);

  useEffect(() => {
    if (!isGenerating && results.length > 0) {
      setShowSuccess(true);
      const t = setTimeout(() => setShowSuccess(false), 2000);
      return () => clearTimeout(t);
    }
  }, [isGenerating, results]);

  const activeImage = results[activeIdx] || null;

  const handleDownload = async (image) => {
    try {
      const isNativeApp = Capacitor.isNativePlatform();
      const fileName = `happygen-${image.seed || Date.now()}.png`;
      const blob = await embedGenerationMetadataInBlob(image.url, image);

      if (isNativeApp) {
        await saveImageToGallery(blob, fileName);
        alert('Image saved to your Pictures/Gallery with generation metadata!');
      } else {
        if (navigator.share && /mobile/i.test(navigator.userAgent)) {
          const file = new File([blob], fileName, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: 'Generated Image'
            });
            return;
          }
        }
        
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      }
    } catch (e) {
      console.error('Download failed', e);
      alert('Failed to save image: ' + (e.message || 'Error'));
    }
  };

  const handleCopySeed = (seed) => {
    navigator.clipboard.writeText(seed.toString());
    setCopiedSeed(true);
    setTimeout(() => setCopiedSeed(false), 1500);
  };

  if (isGenerating) {
    return (
      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton rounded-lg overflow-hidden relative" style={{ minHeight: 250 }}>
            <div className="absolute inset-0 flex flex-col items-center justify-center opacity-30">
              <Sparkles className="w-8 h-8 mb-2 text-[var(--text-primary)] animate-pulse" />
              <div className="h-2 w-1/3 bg-[var(--text-primary)] rounded-full"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className="card flex-1 flex flex-col items-center justify-center py-12 px-5 animate-fade-in-up h-full min-h-[320px] border border-[var(--border-subtle)] overflow-hidden relative rounded-[22px] shadow-xl" style={{ background: 'var(--surface-1)' }}>
        <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-indigo-500/5 z-0" />

        <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-6 relative z-10 bg-[var(--surface-2)] shadow-[0_0_40px_rgba(168,85,247,0.15)] border border-[var(--border-subtle)]">
          <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-purple-500/20 to-indigo-500/20 animate-pulse" />
          <Sparkles className="w-8 h-8 text-purple-400 relative z-10" />
        </div>
        
        <h3 className="text-xl font-bold text-[var(--text-primary)] relative z-10 mb-2 drop-shadow-md">
          {t('gallery.canvasAwaits', 'Your Canvas Awaits')}
        </h3>
        <p className="text-[14px] text-[var(--text-secondary)] relative z-10 max-w-sm text-center leading-relaxed">
          {t('gallery.canvasDesc', 'Describe your vision, tweak your settings, and let HappyGen Studio bring it to life.')}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 animate-fade-in-up">
      {/* Main Preview */}
      {activeImage && (
        <div className={`card overflow-hidden transition-all duration-500 ${showSuccess ? 'shadow-[0_0_20px_rgba(52,211,153,0.3)] border-[var(--success)]' : ''}`}>
          <div 
            className="relative img-overlay group cursor-pointer select-none" 
            style={{ background: 'var(--surface-2)', touchAction: results.length > 1 ? 'pan-y' : 'auto' }} 
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onClick={() => {
              if (isSwipingRef.current) return;
              setViewerOpen(true);
            }}
          >
            <img
              src={activeImage.url}
              alt={activeImage.prompt || ''}
              draggable={false}
              className="w-full max-h-[500px] object-contain pointer-events-none select-none"
            />

            {/* Inline Navigation Buttons for Batch Results */}
            {results.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIdx((prev) => (prev > 0 ? prev - 1 : results.length - 1));
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/60 text-white hover:bg-black/85 transition-all shadow-lg opacity-0 group-hover:opacity-100 cursor-pointer backdrop-blur-xs"
                  title="Previous image (Swipe right)"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIdx((prev) => (prev < results.length - 1 ? prev + 1 : 0));
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/60 text-white hover:bg-black/85 transition-all shadow-lg opacity-0 group-hover:opacity-100 cursor-pointer backdrop-blur-xs"
                  title="Next image (Swipe left)"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                {/* Batch counter badge */}
                <div className="absolute top-3 left-3 z-10 bg-black/60 backdrop-blur-md text-white text-xs px-2.5 py-1 rounded-full border border-white/15 font-mono shadow-sm">
                  {activeIdx + 1} / {results.length}
                </div>
              </>
            )}
            {/* Action overlay - Floating Pill */}
            <div 
              className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 z-10 bg-[var(--surface-1)]/80 backdrop-blur-md px-4 py-2 rounded-full border border-[var(--border-subtle)] shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity duration-300"
              onClick={(e) => e.stopPropagation()} // Prevent opening modal when clicking buttons
            >
              <button
                onClick={() => setViewerOpen(true)}
                className="p-2 rounded-full cursor-pointer transition-all hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] text-[var(--text-secondary)]"
                title="Full Screen View"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <div className="w-px h-4 mx-1" style={{ backgroundColor: 'var(--border-subtle)' }}></div>
              <button
                onClick={() => handleDownload(activeImage)}
                className="p-2 rounded-full cursor-pointer transition-all hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] text-[var(--text-secondary)]"
                title="Download"
              >
                <Download className="w-4 h-4" />
              </button>
              {onUpscale && (
                <button
                  onClick={() => onUpscale(activeImage.url)}
                  className="p-2 rounded-full cursor-pointer transition-all hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] text-[var(--text-secondary)]"
                  title="Upscale Image (2x)"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              )}
              {onCreateVariant && (
                <button
                  onClick={() => onCreateVariant(activeImage)}
                  className="p-2 rounded-full cursor-pointer transition-all hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] text-[var(--text-secondary)]"
                  title="Create Variant"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => {
                  useWorkspaceStore.getState().setInpaintSourceImage(activeImage.url);
                  useAppStore.getState().setActiveTab('inpaint');
                }}
                className="p-2 rounded-full cursor-pointer transition-all hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] text-[var(--text-secondary)]"
                title="Send to Inpaint Studio"
              >
                <Brush className="w-4 h-4" />
              </button>
              {onSendToCanvas && (
                <button
                  onClick={() => onSendToCanvas(activeImage.url)}
                  className="p-2 rounded-full cursor-pointer transition-all hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] text-[var(--text-secondary)]"
                  title="Send to Canvas"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={() => setImageToDelete(activeImage)}
                  className="p-2 rounded-full cursor-pointer transition-all hover:bg-red-500/20 hover:text-red-500 text-[var(--text-secondary)]"
                  title={t('gallery.deleteImage', 'Delete Image')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Meta */}
          <div className="px-3 py-2 flex items-center gap-3 flex-wrap border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              {activeImage.width && (
                <span className="text-[10px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                  {activeImage.width}×{activeImage.height}
                </span>
              )}
              {activeImage.seed && (
                <button
                  onClick={() => handleCopySeed(activeImage.seed)}
                  className="flex items-center gap-1 text-[10px] font-mono cursor-pointer hover:text-[var(--text-primary)] transition-colors"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  Seed: {activeImage.seed}
                  {copiedSeed ? <Check className="w-3 h-3" style={{ color: 'var(--success)' }} /> : <Copy className="w-3 h-3 opacity-40" />}
                </button>
              )}
              {activeImage.modelUsed && (
                <span className="text-[10px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                  {activeImage.modelUsed}
                </span>
              )}
            </div>
        </div>
      )}

      {/* Thumbnail strip (if multiple) */}
      {results.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {results.map((img, i) => (
            <button
              key={img.id || i}
              onClick={() => setActiveIdx(i)}
              className="flex-shrink-0 rounded-lg overflow-hidden cursor-pointer transition-all hover:opacity-100"
              style={{
                width: 64,
                height: 64,
                border: i === activeIdx ? '2px solid var(--accent)' : '1px solid var(--border-subtle)',
                opacity: i === activeIdx ? 1 : 0.5,
              }}
            >
              <img src={img.url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {/* ImageViewerModal */}
      <ImageViewerModal
        image={activeImage}
        images={results}
        currentIndex={activeIdx}
        onIndexChange={setActiveIdx}
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        onDelete={onDelete ? (img) => setImageToDelete(img) : undefined}
      />

      {/* Delete Confirmation Modal */}
      {imageToDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setImageToDelete(null)}>
          <div className="bg-[var(--surface-1)] border border-[var(--border-subtle)] rounded-xl shadow-2xl p-6 max-w-sm w-full animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-red-500/10 text-red-500 rounded-full">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-[var(--text-primary)]">{t('gallery.deleteImageTitle', 'Delete Image')}</h3>
            </div>
            <p className="text-[var(--text-secondary)] mb-6 text-sm">
              {t('gallery.deleteImageDesc', 'Are you sure you want to delete this generated image? This action cannot be undone.')}
            </p>
            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setImageToDelete(null)}
                className="px-4 py-2 rounded-lg font-medium bg-[var(--surface-2)] text-[var(--text-primary)] hover:bg-[var(--surface-3)] transition-colors"
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button 
                onClick={() => {
                  if (onDelete) onDelete(imageToDelete);
                  setImageToDelete(null);
                }}
                className="px-4 py-2 rounded-lg font-medium bg-red-500 text-white hover:bg-red-600 transition-colors"
              >
                {t('common.delete', 'Delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
