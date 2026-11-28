/**
 * HappyGen Studio — Global Language Registry (36 Bundled Offline + 77 On-Demand Cached)
 *
 * Tier 1 (`bundled: true`): 36 pre-translated, Vite lazy-loaded offline packs (~95%+ global coverage).
 * Tier 2: 77 additional world languages translated on first pick (Google + Batched MyMemory fallback)
 *         and permanently cached locally for instant offline use.
 */

export const RTL_LANGUAGE_CODES = new Set([
  'ar', 'fa', 'he', 'ur', 'ps', 'sd', 'yi', 'ug', 'dv', 'ckb',
]);

export const isRtlLanguage = (code = 'en') => {
  const base = String(code).toLowerCase().split('-')[0];
  return RTL_LANGUAGE_CODES.has(base);
};

export const BUNDLED_LANGUAGE_CODES = new Set([
  'en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'ru', 'uk',
  'tr', 'ar', 'fa', 'he', 'hi', 'bn', 'ur', 'id', 'ms', 'vi',
  'th', 'tl', 'ja', 'ko', 'zh', 'zh-TW', 'sv', 'no', 'da', 'fi',
  'cs', 'ro', 'el', 'hu', 'sw', 'bg',
]);

export const ALL_LANGUAGES = [
  // ── Tier 1: Bundled & Offline-Ready (36 languages) ───────────────────
  { code: 'en', name: 'English', nativeName: 'English', bundled: true },
  { code: 'es', name: 'Spanish', nativeName: 'Español', bundled: true },
  { code: 'fr', name: 'French', nativeName: 'Français', bundled: true },
  { code: 'de', name: 'German', nativeName: 'Deutsch', bundled: true },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', bundled: true },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', bundled: true },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', bundled: true },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', bundled: true },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', bundled: true },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', bundled: true },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', bundled: true },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, bundled: true },
  { code: 'fa', name: 'Persian (Farsi)', nativeName: 'فارسی', rtl: true, bundled: true },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', rtl: true, bundled: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', bundled: true },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', bundled: true },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true, bundled: true },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', bundled: true },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', bundled: true },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', bundled: true },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', bundled: true },
  { code: 'tl', name: 'Filipino (Tagalog)', nativeName: 'Filipino', bundled: true },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', bundled: true },
  { code: 'ko', name: 'Korean', nativeName: '한국어', bundled: true },
  { code: 'zh', name: 'Chinese (Simplified)', nativeName: '简体中文', bundled: true },
  { code: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '繁體中文', bundled: true },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', bundled: true },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk', bundled: true },
  { code: 'da', name: 'Danish', nativeName: 'Dansk', bundled: true },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi', bundled: true },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština', bundled: true },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', bundled: true },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', bundled: true },
  { code: 'hu', name: 'Hungarian', nativeName: 'Magyar', bundled: true },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', bundled: true },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български', bundled: true },

  // ── Tier 2: On-Demand Translated & Permanently Cached Locally (70+) ──
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans' },
  { code: 'sq', name: 'Albanian', nativeName: 'Shqip' },
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ' },
  { code: 'hy', name: 'Armenian', nativeName: 'Հայերեն' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া' },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan' },
  { code: 'eu', name: 'Basque', nativeName: 'Euskara' },
  { code: 'be', name: 'Belarusian', nativeName: 'Беларуская' },
  { code: 'bs', name: 'Bosnian', nativeName: 'Bosanski' },
  { code: 'my', name: 'Burmese', nativeName: 'မြန်မာဘာသာ' },
  { code: 'ca', name: 'Catalan', nativeName: 'Català' },
  { code: 'ceb', name: 'Cebuano', nativeName: 'Cebuano' },
  { code: 'ny', name: 'Chichewa', nativeName: 'Chichewa' },
  { code: 'co', name: 'Corsican', nativeName: 'Corsu' },
  { code: 'hr', name: 'Croatian', nativeName: 'Hrvatski' },
  { code: 'eo', name: 'Esperanto', nativeName: 'Esperanto' },
  { code: 'et', name: 'Estonian', nativeName: 'Eesti' },
  { code: 'fy', name: 'Frisian', nativeName: 'Frysk' },
  { code: 'gl', name: 'Galician', nativeName: 'Galego' },
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'ht', name: 'Haitian Creole', nativeName: 'Kreyòl Ayisyen' },
  { code: 'ha', name: 'Hausa', nativeName: 'Hausa' },
  { code: 'haw', name: 'Hawaiian', nativeName: 'ʻŌlelo Hawaiʻi' },
  { code: 'is', name: 'Icelandic', nativeName: 'Íslenska' },
  { code: 'ig', name: 'Igbo', nativeName: 'Asụsụ Igbo' },
  { code: 'ga', name: 'Irish', nativeName: 'Gaeilge' },
  { code: 'jv', name: 'Javanese', nativeName: 'Basa Jawa' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақ тілі' },
  { code: 'km', name: 'Khmer', nativeName: 'ភាសាខ្មែរ' },
  { code: 'rw', name: 'Kinyarwanda', nativeName: 'Ikinyarwanda' },
  { code: 'ku', name: 'Kurdish', nativeName: 'Kurdî' },
  { code: 'ky', name: 'Kyrgyz', nativeName: 'Кыргызча' },
  { code: 'lo', name: 'Lao', nativeName: 'ລາວ' },
  { code: 'la', name: 'Latin', nativeName: 'Latina' },
  { code: 'lv', name: 'Latvian', nativeName: 'Latviešu' },
  { code: 'ln', name: 'Lingala', nativeName: 'Lingála' },
  { code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių' },
  { code: 'lb', name: 'Luxembourgish', nativeName: 'Lëtzebuergesch' },
  { code: 'mk', name: 'Macedonian', nativeName: 'Македонски' },
  { code: 'mg', name: 'Malagasy', nativeName: 'Malagasy' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'mt', name: 'Maltese', nativeName: 'Malti' },
  { code: 'mi', name: 'Maori', nativeName: 'Te Reo Māori' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'mn', name: 'Mongolian', nativeName: 'Монгол' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली' },
  { code: 'or', name: 'Odia (Oriya)', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'om', name: 'Oromo', nativeName: 'Afaan Oromoo' },
  { code: 'ps', name: 'Pashto', nativeName: 'پښتو', rtl: true },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'qu', name: 'Quechua', nativeName: 'Runasimi' },
  { code: 'sm', name: 'Samoan', nativeName: 'Gagana Samoa' },
  { code: 'gd', name: 'Scottish Gaelic', nativeName: 'Gàidhlig' },
  { code: 'sr', name: 'Serbian', nativeName: 'Српски' },
  { code: 'st', name: 'Sesotho', nativeName: 'Sesotho' },
  { code: 'sn', name: 'Shona', nativeName: 'ChiShona' },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', rtl: true },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල' },
  { code: 'sk', name: 'Slovak', nativeName: 'Slovenčina' },
  { code: 'sl', name: 'Slovenian', nativeName: 'Slovenščina' },
  { code: 'so', name: 'Somali', nativeName: 'Soomaali' },
  { code: 'su', name: 'Sundanese', nativeName: 'Basa Sunda' },
  { code: 'tg', name: 'Tajik', nativeName: 'Тоҷикӣ' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'tt', name: 'Tatar', nativeName: 'Татарча' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'ti', name: 'Tigrinya', nativeName: 'ትግርኛ' },
  { code: 'tk', name: 'Turkmen', nativeName: 'Türkmençe' },
  { code: 'tw', name: 'Twi (Akan)', nativeName: 'Twi' },
  { code: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha' },
  { code: 'cy', name: 'Welsh', nativeName: 'Cymraeg' },
  { code: 'xh', name: 'Xhosa', nativeName: 'isiXhosa' },
  { code: 'yi', name: 'Yiddish', nativeName: 'ייִדיש', rtl: true },
  { code: 'yo', name: 'Yoruba', nativeName: 'Yorùbá' },
  { code: 'zu', name: 'Zulu', nativeName: 'isiZulu' },
];

export const POPULAR_LANGUAGE_CODES = ['en', 'es', 'fr', 'de', 'pt', 'ja', 'ko', 'zh', 'ar', 'hi', 'ru', 'id'];

export function normalizeLanguageCode(raw) {
  if (!raw) return 'en';
  const cleaned = String(raw).trim().replace('_', '-');
  // Preserve Traditional Chinese variants
  if (/^zh-(tw|hk|mo|hant)/i.test(cleaned)) return 'zh-TW';
  if (/^zh/i.test(cleaned)) return 'zh';
  const exact = ALL_LANGUAGES.find((l) => l.code.toLowerCase() === cleaned.toLowerCase());
  if (exact) return exact.code;
  const base = cleaned.split('-')[0].toLowerCase();
  const byBase = ALL_LANGUAGES.find((l) => l.code.toLowerCase() === base);
  return byBase ? byBase.code : 'en';
}

export function getLanguageMeta(code) {
  const normalized = normalizeLanguageCode(code);
  return ALL_LANGUAGES.find((l) => l.code === normalized) || ALL_LANGUAGES[0];
}
