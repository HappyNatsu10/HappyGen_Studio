import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Globe, Search, Check, CloudDownload, Loader2, WifiOff, X } from 'lucide-react';
import useAppStore from '../../store/useAppStore';
import {
  ALL_LANGUAGES,
  POPULAR_LANGUAGE_CODES,
} from '../../config/languages';
import {
  isLanguageBundled,
  loadAndSwitchLanguage,
} from '../../i18n';
import { hasCachedLanguage } from '../../services/translationService';

export default function LanguageSelectorModal() {
  const { setHasSelectedLanguage } = useAppStore();
  const [query, setQuery] = useState('');
  const [downloadingLang, setDownloadingLang] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, []);

  const visibleLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show popular languages first, followed by the rest alphabetically
      const popularSet = new Set(POPULAR_LANGUAGE_CODES);
      const popular = POPULAR_LANGUAGE_CODES.map((c) => ALL_LANGUAGES.find((l) => l.code === c)).filter(Boolean);
      const rest = ALL_LANGUAGES.filter((l) => !popularSet.has(l.code));
      return [...popular, ...rest];
    }
    return ALL_LANGUAGES.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q)
    );
  }, [query]);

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
      setHasSelectedLanguage(true);
    } catch (err) {
      console.error('[LanguageSelectorModal] Failed to switch language:', lang.code, err);
      setDownloadingLang(null);
      if (err?.message === 'OFFLINE') {
        setErrorMsg('Connect to the internet once to download this language, or choose an offline-ready language.');
      } else {
        const detail = err?.message ? ` (${err.message.replace(/^TRANSLATION_FAILED:\s*/i, '')})` : '';
        setErrorMsg(`Could not load ${lang.name}${detail}. Please try again or pick another language.`);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="card w-full max-w-lg max-h-[88vh] flex flex-col bg-[var(--surface-1)] border border-[var(--border-subtle)] shadow-2xl rounded-2xl overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="px-6 py-6 text-center border-b border-[var(--border-subtle)] bg-gradient-to-br from-[var(--surface-2)] to-transparent relative overflow-hidden shrink-0">
          <div className="absolute inset-0 pointer-events-none opacity-20 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-purple-500 via-transparent to-transparent blur-2xl" />

          <div className="w-14 h-14 bg-purple-500/20 text-purple-400 rounded-full flex items-center justify-center mx-auto mb-3 border border-purple-500/30 shadow-[0_0_15px_rgba(168,85,247,0.4)]">
            <Globe className="w-7 h-7" />
          </div>

          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-1 tracking-wide">
            Welcome to HappyGen
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)]">
            Search &amp; select your language ({ALL_LANGUAGES.length}+ supported)
          </p>

          {/* Search Bar */}
          <div className="relative mt-4 text-left">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={Boolean(downloadingLang)}
              placeholder="Search language (English, Español, العربية, Yoruba...)"
              className="w-full pl-9 pr-8 py-2.5 rounded-xl text-[13px] bg-[var(--surface-0)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-[var(--surface-2)] text-[var(--text-tertiary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {downloadingLang && (
            <div className="mt-3 p-2.5 rounded-xl bg-purple-500/15 border border-purple-500/30 text-left space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-purple-300">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Downloading {downloadingLang.nativeName}...
                </span>
                <span className="font-mono">{downloadingLang.progress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-black/30 overflow-hidden">
                <div
                  className="h-full rounded-full bg-purple-500 transition-all duration-200"
                  style={{ width: `${downloadingLang.progress}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mt-3 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] text-left flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Scrollable Language Grid */}
        <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
          {visibleLanguages.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {visibleLanguages.map((lang) => {
                const bundled = isLanguageBundled(lang.code);
                const cached = !bundled && hasCachedLanguage(lang.code);
                const isBusy = downloadingLang?.code === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    disabled={Boolean(downloadingLang)}
                    onClick={() => handleSelect(lang)}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] hover:border-purple-500/50 transition-all text-left group cursor-pointer disabled:opacity-60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[13px] text-[var(--text-primary)] group-hover:text-purple-300 transition-colors truncate">
                        {lang.nativeName}
                      </div>
                      <div className="text-[11px] text-[var(--text-tertiary)] truncate">
                        {lang.name}
                      </div>
                    </div>
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-400 shrink-0" />
                    ) : bundled || cached ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400/70 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    ) : (
                      <CloudDownload className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" title="Downloads once for offline use" />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-[13px] text-[var(--text-tertiary)]">
              No matching languages found
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
