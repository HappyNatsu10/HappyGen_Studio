import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en.json';
import { isRtlLanguage, normalizeLanguageCode } from './config/languages';
import {
  getCachedLanguage,
  hasCachedLanguage,
  translateBundleOnDemand,
} from './services/translationService';

// Vite code-splits every Tier-1 bundled JSON into its own lazy chunk (zero startup bloat, 100% offline).
// Using { import: 'default' } directly resolves the plain JSON object.
const bundledLocaleLoaders = import.meta.glob('./locales/*.json', { import: 'default' });

export function applyDocumentDirection(langCode) {
  if (typeof document === 'undefined') return;
  const code = normalizeLanguageCode(langCode);
  document.documentElement.lang = code;
  document.documentElement.dir = isRtlLanguage(code) ? 'rtl' : 'ltr';
}

export function isLanguageBundled(code) {
  const normalized = normalizeLanguageCode(code);
  if (normalized === 'en') return true;
  return Boolean(bundledLocaleLoaders[`./locales/${normalized}.json`]);
}

export function isLanguageAvailableOffline(code) {
  const normalized = normalizeLanguageCode(code);
  return isLanguageBundled(normalized) || hasCachedLanguage(normalized);
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
    },
    lng: 'en',
    fallbackLng: 'en',
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
    },
    interpolation: {
      escapeValue: false, // React already escapes XSS
    },
  });

/**
 * Load a language bundle (from memory -> lazy Tier-1 offline chunk -> localStorage Tier-2 cache
 * -> on-demand translation with progress) and switch the entire Studio UI cleanly.
 */
export async function loadAndSwitchLanguage(rawCode, { onProgress } = {}) {
  const code = normalizeLanguageCode(rawCode);

  if (code === 'en' || i18n.hasResourceBundle(code, 'translation')) {
    await i18n.changeLanguage(code);
    applyDocumentDirection(code);
    return code;
  }

  // Tier 1: Lazy-load pre-bundled offline locale chunk
  const loader = bundledLocaleLoaders[`./locales/${code}.json`];
  if (loader) {
    try {
      const loaded = await loader();
      const bundle = loaded?.default || loaded;
      if (bundle && typeof bundle === 'object' && Object.keys(bundle).length > 0) {
        i18n.addResourceBundle(code, 'translation', bundle, true, true);
        await i18n.changeLanguage(code);
        applyDocumentDirection(code);
        return code;
      }
    } catch (chunkErr) {
      console.warn(`[i18n] Bundled chunk load failed for "${code}", trying fallback:`, chunkErr);
    }
  }

  // Tier 2 (Already Cached): Instant & offline from localStorage
  const cached = getCachedLanguage(code);
  if (cached) {
    i18n.addResourceBundle(code, 'translation', cached, true, true);
    await i18n.changeLanguage(code);
    applyDocumentDirection(code);
    return code;
  }

  // Tier 2 (First Selection) or chunk-error recovery: Translate once on-demand & cache permanently
  const translatedBundle = await translateBundleOnDemand(code, en, onProgress);
  i18n.addResourceBundle(code, 'translation', translatedBundle, true, true);
  await i18n.changeLanguage(code);
  applyDocumentDirection(code);
  return code;
}

// Restore saved or OS-detected language cleanly on startup
if (typeof window !== 'undefined') {
  const savedOrBrowser = localStorage.getItem('i18nextLng') || navigator.language || 'en';
  const initialCode = normalizeLanguageCode(savedOrBrowser);
  if (initialCode !== 'en' && isLanguageAvailableOffline(initialCode)) {
    loadAndSwitchLanguage(initialCode).catch((err) => {
      console.warn('[i18n] Failed to restore initial language:', err);
    });
  } else {
    applyDocumentDirection('en');
  }
}

export default i18n;
