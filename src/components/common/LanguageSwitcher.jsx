import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Globe, Search, Check, ChevronDown, X, CloudDownload, Loader2, WifiOff
} from 'lucide-react';
import {
  ALL_LANGUAGES,
  POPULAR_LANGUAGE_CODES,
  getLanguageMeta,
  normalizeLanguageCode,
} from '../../config/languages';
import {
  isLanguageBundled,
  loadAndSwitchLanguage,
} from '../../i18n';
import { hasCachedLanguage } from '../../services/translationService';

export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [downloadingLang, setDownloadingLang] = useState(null); // { code, nativeName, progress }
  const [errorMsg, setErrorMsg] = useState('');
  const searchInputRef = useRef(null);

  const activeCode = normalizeLanguageCode(i18n.resolvedLanguage || i18n.language || 'en');
  const activeMeta = getLanguageMeta(activeCode);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setErrorMsg('');
      const timer = setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !downloadingLang) setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, downloadingLang]);

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_LANGUAGES;
    return ALL_LANGUAGES.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q)
    );
  }, [query]);

  const popularLanguages = useMemo(
    () =>
      POPULAR_LANGUAGE_CODES.map((code) => ALL_LANGUAGES.find((l) => l.code === code)).filter(Boolean),
    []
  );

  const handleSelect = async (lang) => {
    if (downloadingLang) return;
    setErrorMsg('');

    const bundled = isLanguageBundled(lang.code);
    const cached = hasCachedLanguage(lang.code);

    if (!bundled && !cached) {
      setDownloadingLang({ code: lang.code, nativeName: lang.nativeName, progress: 5 });
    }

    try {
      await loadAndSwitchLanguage(lang.code, {
        onProgress: (pct) => {
          setDownloadingLang({ code: lang.code, nativeName: lang.nativeName, progress: pct });
        },
      });
      setDownloadingLang(null);
      setIsOpen(false);
    } catch (err) {
      console.error('[LanguageSwitcher] Failed to switch language:', lang.code, err);
      setDownloadingLang(null);
      if (err?.message === 'OFFLINE') {
        setErrorMsg(
          t('languagePicker.offlineError', 'Connect to the internet once to download this language.')
        );
      } else {
        const detail = err?.message ? ` (${err.message.replace(/^TRANSLATION_FAILED:\s*/i, '')})` : '';
        setErrorMsg(`Could not load ${lang.name}${detail}. Please refresh or try again.`);
      }
    }
  };

  const renderLanguageRow = (lang) => {
    const isActive = lang.code === activeCode;
    const bundled = isLanguageBundled(lang.code);
    const cached = !bundled && hasCachedLanguage(lang.code);
    const isBusy = downloadingLang?.code === lang.code;

    return (
      <button
        key={lang.code}
        type="button"
        disabled={Boolean(downloadingLang)}
        onClick={() => handleSelect(lang)}
        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer disabled:opacity-60 ${
          isActive
            ? 'bg-[var(--accent)]/15 border border-[var(--accent)]/40'
            : 'hover:bg-[var(--surface-2)] border border-transparent'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {lang.nativeName}
            </span>
            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[var(--surface-2)]" style={{ color: 'var(--text-tertiary)' }}>
              {lang.code}
            </span>
          </div>
          {lang.name !== lang.nativeName && (
            <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
              {lang.name}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isBusy ? (
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
          ) : isActive ? (
            <Check className="w-4 h-4 text-[var(--accent)]" />
          ) : bundled ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-medium">
              {t('languagePicker.offlineReady', 'Offline')}
            </span>
          ) : cached ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 font-medium">
              {t('languagePicker.cached', 'Cached')}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--surface-2)]"
              style={{ color: 'var(--text-tertiary)' }}
              title="Translates once and caches locally for offline use"
            >
              <CloudDownload className="w-3 h-3" />
              {t('languagePicker.download', 'Download')}
            </span>
          )}
        </div>
      </button>
    );
  };

  const modal =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
              onClick={() => !downloadingLang && setIsOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            />

            {/* Dialog */}
            <div
              className="relative w-full max-w-md max-h-[82vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
              style={{
                background: 'var(--surface-1)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {/* Header */}
              <div
                className="px-4 py-3.5 border-b flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[var(--accent)]" />
                  <div>
                    <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {t('languagePicker.title', 'Select Language')}
                    </h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                      {t('languagePicker.subtitle', 'Search from 100+ world languages')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(downloadingLang)}
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-2)] transition-colors cursor-pointer disabled:opacity-40"
                  style={{ color: 'var(--text-tertiary)' }}
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search Input */}
              <div className="p-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="relative">
                  <Search
                    className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-tertiary)' }}
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    disabled={Boolean(downloadingLang)}
                    placeholder={t(
                      'languagePicker.searchPlaceholder',
                      'Search any language (e.g. Deutsch, العربية, Yoruba)...'
                    )}
                    className="w-full pl-9 pr-8 py-2 rounded-xl text-[13px] border focus:outline-none focus:border-[var(--accent)] transition-colors"
                    style={{
                      background: 'var(--surface-0)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-[var(--surface-2)] cursor-pointer"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Live On-Demand Download Progress Bar */}
                {downloadingLang && (
                  <div className="mt-2.5 p-2.5 rounded-xl bg-[var(--accent)]/10 border border-[var(--accent)]/30 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span className="flex items-center gap-1.5 text-[var(--accent)]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {t('languagePicker.downloading', 'Downloading language...')} ({downloadingLang.nativeName})
                      </span>
                      <span className="font-mono text-[var(--accent)]">{downloadingLang.progress}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-black/25 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                        style={{ width: `${downloadingLang.progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Offline / Network Error */}
                {errorMsg && (
                  <div className="mt-2.5 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] flex items-center gap-2">
                    <WifiOff className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}
              </div>

              {/* Scrollable Language List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-1 custom-scrollbar">
                {!query.trim() && (
                  <div className="mb-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div
                      className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--text-tertiary)' }}
                    >
                      {t('languagePicker.popular', 'Popular')}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 px-1 mt-1">
                      {popularLanguages.map((lang) => {
                        const isActive = lang.code === activeCode;
                        return (
                          <button
                            key={lang.code}
                            type="button"
                            disabled={Boolean(downloadingLang)}
                            onClick={() => handleSelect(lang)}
                            className={`px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-left truncate transition-colors cursor-pointer flex items-center justify-between gap-1 ${
                              isActive
                                ? 'bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/40'
                                : 'bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border border-transparent'
                            }`}
                            style={{ color: isActive ? undefined : 'var(--text-primary)' }}
                          >
                            <span className="truncate">{lang.nativeName}</span>
                            {isActive && <Check className="w-3 h-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!query.trim() && (
                  <div
                    className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    {t('languagePicker.allLanguages', 'All Languages')} ({ALL_LANGUAGES.length})
                  </div>
                )}

                {filteredLanguages.length > 0 ? (
                  filteredLanguages.map(renderLanguageRow)
                ) : (
                  <div className="py-10 text-center text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
                    {t('languagePicker.noResults', 'No matching languages found')}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer hover:border-[var(--accent)]/50"
        style={{
          background: 'var(--surface-2)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <Globe className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        <span className="max-w-[130px] truncate">{activeMeta.nativeName}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
      </button>
      {modal}
    </>
  );
}
