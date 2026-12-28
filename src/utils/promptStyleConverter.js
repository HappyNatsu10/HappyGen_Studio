/**
 * promptStyleConverter.js
 * Instant offline converter between Anime/Danbooru tag prompts and Photorealistic prompts,
 * keeping both Prompt and Negative Prompt synchronized cleanly with 1-click Undo support.
 */

const TYPO_FIXES = [
  [/\bcruvy\b/gi, 'curvy'],
  [/\bmastepeice\b|\bmasterpeice\b/gi, 'masterpiece'],
  [/\bbeautifull\b/gi, 'beautiful'],
  [/\bdetaild\b|\bdetialed\b/gi, 'detailed'],
  [/\bphotorealisitc\b|\bphotorealsitic\b/gi, 'photorealistic'],
  [/\banime\s+sytle\b/gi, 'anime style'],
];

const ANIME_ONLY_PATTERNS = [
  /^clean\s+line\s*art$/i,
  /^line\s*art$/i,
  /^cel\s*shading$/i,
  /^cell\s*shading$/i,
  /^anime(\s+style|\s+coloring|\s+screencap)?$/i,
  /^2d$/i,
  /^manga(\s+style)?$/i,
  /^(korean\s+)?manhwa(\s+style)?$/i,
  /^webtoon(\s+style)?$/i,
  /^flat\s+colors?$/i,
  /^screentone$/i,
  /^sketch$/i,
  /^(digital\s+)?illustration$/i,
  /^score_\d+(_up)?$/i,
  /^source_(anime|cartoon|pony|furry)$/i,
  /^rating_(safe|questionable|explicit)$/i,
  /^(absurdres|highres|very\s+aesthetic|aesthetic|newest|masterpiece|best\s+quality|highly\s+detailed|intricate\s+details|solo)$/i,
];

const REALISTIC_ONLY_PATTERNS = [
  /^photorealistic(\s+[\w\s-]+)?$/i,
  /^(raw|candid|studio)\s+(portrait\s+)?photo(graph)?$/i,
  /^(hyper|ultra[\s-]?)?realistic(\s+lighting|\s+photo(graph)?)?$/i,
  /^real\s+life$/i,
  /^(natural\s+)?skin\s+(texture|pores)$/i,
  /^(subtle\s+)?film\s+grain$/i,
  /^shot\s+on\s+.+$/i,
  /^\d+mm(\s+f\/[\d.]+)?(\s+lens)?$/i,
  /^f\/[\d.]+(\s+lens)?$/i,
  /^(dslr|canon\s+eos|sony\s+a\d|nikon|leica|kodak\s+portra).*$/i,
  /^8k\s*(uhd|resolution|photo)?$/i,
  /^4k\s*photo$/i,
  /^photograph$/i,
];

const ANIME_TO_REALISTIC_MAP = [
  [/^1\s*girl$/i, 'a woman'],
  [/^2\s*girls$/i, 'two women'],
  [/^3\s*girls$/i, 'three women'],
  [/^1\s*boy$/i, 'a man'],
  [/^2\s*boys$/i, 'two men'],
  [/^3\s*boys$/i, 'three men'],
  [/^office\s+lady$/i, 'woman in office attire'],
  [/^school\s*girl$/i, 'young woman in a school uniform'],
  [/^looking\s+at\s+viewer$/i, 'looking directly at the camera'],
  [/^leaning\s+toward\s+viewer$/i, 'leaning slightly toward the camera'],
  [/^upper\s+body$/i, 'waist-up portrait'],
  [/^full\s+body$/i, 'full-body photograph'],
  [/^curvy\s+body$/i, 'curvy figure'],
  [/^open\s+mouth$/i, 'slightly parted lips'],
  [/^blush$/i, 'subtle natural blush'],
  [/^shirt\s+pull$/i, 'gently tugging shirt'],
  [/^clothes\s+pull$/i, 'gently pulling clothes'],
  [/^bra\s+peek$/i, 'subtle peek of a bra'],
  [/^depth\s+of\s+field$/i, 'shallow depth of field'],
  [/^indoor\s+lighting$/i, 'soft natural indoor lighting'],
  [/^large\s+breast$/i, 'full figure'],
];

const REALISTIC_TO_ANIME_MAP = [
  [/^(a\s+)?mature\s+woman(\s+in\s+her\s+\d+s)?$/i, '1girl, mature female'],
  [/^a\s+woman$/i, '1girl'],
  [/^two\s+women$/i, '2girls'],
  [/^three\s+women$/i, '3girls'],
  [/^a\s+man$/i, '1boy'],
  [/^two\s+men$/i, '2boys'],
  [/^three\s+men$/i, '3boys'],
  [/^woman\s+in\s+office\s+attire$/i, 'office lady'],
  [/^looking\s+(directly\s+)?at\s+(the\s+)?camera$/i, 'looking at viewer'],
  [/^leaning\s+(slightly\s+)?toward\s+(the\s+)?camera$/i, 'leaning toward viewer'],
  [/^waist-up\s+portrait$/i, 'upper body'],
  [/^full-body\s+photograph$/i, 'full body'],
  [/^shallow\s+depth\s+of\s+field$/i, 'depth of field'],
  [/^subtle\s+natural\s+blush$/i, 'blush'],
  [/^slightly\s+parted\s+lips$/i, 'parted lips'],
  [/^gently\s+tugging\s+shirt$/i, 'shirt pull'],
  [/^gently\s+pulling\s+clothes$/i, 'clothes pull'],
  [/^subtle\s+peek\s+of\s+a\s+bra$/i, 'bra peek'],
  [/^soft\s+natural\s+indoor\s+lighting$/i, 'indoor lighting'],
];

const NEG_REMOVE_FOR_REALISTIC = [
  /^photorealistic$/i,
  /^realistic$/i,
  /^photo$/i,
  /^photograph$/i,
  /^real\s+life$/i,
  /^live\s+action$/i,
];

const NEG_REMOVE_FOR_ANIME = [
  /^anime$/i,
  /^anime\s+style$/i,
  /^illustration$/i,
  /^cartoon$/i,
  /^line\s*art$/i,
  /^cel\s*shading$/i,
  /^2d$/i,
  /^manga$/i,
  /^drawn$/i,
  /^flat\s+color$/i,
  /^plastic\s+skin$/i,
  /^airbrushed$/i,
];

const NEG_ADD_FOR_REALISTIC = [
  'anime',
  'illustration',
  'cartoon',
  '3d render',
  'cgi',
  'line art',
  'cel shading',
  'plastic skin',
  'airbrushed',
];

const NEG_ADD_FOR_ANIME = [
  'photorealistic',
  'realistic',
  'photo',
  '3d render',
  'cgi',
];

function fixTypos(text) {
  let out = String(text || '');
  for (const [re, rep] of TYPO_FIXES) {
    out = out.replace(re, rep);
  }
  return out;
}

/**
 * Split prompt by commas outside parentheses so weighted groups stay intact.
 */
function splitClauses(text) {
  const result = [];
  let buf = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    if (ch === ',' && depth === 0) {
      const t = buf.trim();
      if (t) result.push(t);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const last = buf.trim();
  if (last) result.push(last);
  return result;
}

/**
 * Strip Compel / A1111 weight wrappers to get the clean inner phrase.
 */
function stripWeights(raw) {
  let text = String(raw || '').trim();
  let prev;
  do {
    prev = text;
    if (text.startsWith('(')) {
      let depth = 0;
      let closeIdx = -1;
      for (let i = 0; i < text.length; i++) {
        if (text[i] === '(') depth++;
        else if (text[i] === ')') {
          depth--;
          if (depth === 0) {
            closeIdx = i;
            break;
          }
        }
      }
      if (closeIdx !== -1) {
        const inner = text.slice(1, closeIdx);
        const suffix = text.slice(closeIdx + 1).trim();
        if (/^(?:[+-]+|\d+(?:\.\d+)?)$/.test(suffix)) {
          text = inner.trim();
          continue;
        }
        if (suffix === '' && /:\s*\d+(?:\.\d+)?$/.test(inner)) {
          text = inner.replace(/:\s*\d+(?:\.\d+)?$/, '').trim();
          continue;
        }
      }
    }
    if (/^[^\s(),]+[+-]+$/.test(text)) {
      text = text.replace(/[+-]+$/, '');
    }
  } while (text !== prev);
  return text.replace(/\s+/g, ' ').trim();
}

function dedupeClauses(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = item.trim();
    if (!clean) continue;
    const key = stripWeights(clean).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function matchesAny(text, patterns) {
  return patterns.some((re) => re.test(text));
}

function isPonyModel(baseModel) {
  const s = `${baseModel?.name || ''} ${baseModel?.version?.baseModel || ''} ${baseModel?.baseModel || ''}`.toLowerCase();
  return s.includes('pony');
}

/**
 * Convert an anime/tag prompt into a clean photorealistic prompt + matching negative prompt.
 */
export function convertPromptToRealistic(prompt, negativePrompt = '') {
  const rawClauses = splitClauses(fixTypos(prompt));
  const converted = [];

  for (const clause of rawClauses) {
    const core = stripWeights(clause);
    if (!core || matchesAny(core, ANIME_ONLY_PATTERNS)) continue;

    // Map Danbooru phrases to natural photorealistic equivalents
    let mapped = core;
    for (const [re, rep] of ANIME_TO_REALISTIC_MAP) {
      if (re.test(mapped)) {
        mapped = rep;
        break;
      }
    }
    converted.push(mapped);
  }

  // Merge conflicting "low ponytail" + "side ponytail" into "low side ponytail"
  const lowerSet = new Set(converted.map((c) => c.toLowerCase()));
  let merged = converted;
  if (lowerSet.has('low ponytail') && lowerSet.has('side ponytail')) {
    let inserted = false;
    merged = converted
      .map((c) => {
        const l = c.toLowerCase();
        if (l === 'low ponytail' || l === 'side ponytail') {
          if (!inserted) {
            inserted = true;
            return 'low side ponytail';
          }
          return null;
        }
        return c;
      })
      .filter(Boolean);
  }

  const finalList = dedupeClauses([
    'photorealistic candid photograph',
    ...merged,
    'natural skin texture',
    'shot on 85mm f/1.8 lens',
    'realistic lighting',
    'subtle film grain',
    'raw photo',
    'sharp focus',
  ]);

  // Update Negative Prompt cleanly
  const negClauses = splitClauses(negativePrompt || '').filter(
    (c) => !matchesAny(stripWeights(c), NEG_REMOVE_FOR_REALISTIC)
  );
  const finalNegative = dedupeClauses([...NEG_ADD_FOR_REALISTIC, ...negClauses]).join(', ');

  return {
    prompt: finalList.join(', '),
    negativePrompt: finalNegative,
  };
}

/**
 * Convert a realistic/photo prompt into a crisp anime/Danbooru prompt + matching negative prompt.
 */
export function convertPromptToAnime(prompt, negativePrompt = '', { baseModel = null } = {}) {
  const rawClauses = splitClauses(fixTypos(prompt));
  const converted = [];

  for (const clause of rawClauses) {
    const core = stripWeights(clause);
    if (!core || matchesAny(core, REALISTIC_ONLY_PATTERNS)) continue;

    let mapped = core;
    for (const [re, rep] of REALISTIC_TO_ANIME_MAP) {
      if (re.test(mapped)) {
        mapped = rep;
        break;
      }
    }
    // Preserve original user weights on non-photo clauses when unchanged
    if (mapped === core) {
      converted.push(clause);
    } else {
      for (const part of splitClauses(mapped)) converted.push(part);
    }
  }

  const pony = isPonyModel(baseModel);
  const prefix = pony ? ['score_9', 'score_8_up', 'score_7_up', 'source_anime'] : [];

  // Add solo right after 1girl/1boy when no group tag exists
  const singleIdx = converted.findIndex((c) => /^(1girl|1boy)$/i.test(stripWeights(c)));
  const joinedLower = converted.join(' ').toLowerCase();
  const hasGroup = /\b(2girls|3girls|2boys|3boys|multiple|group|crowd|couple)\b/.test(joinedLower);
  if (singleIdx !== -1 && !hasGroup && !/\bsolo\b/.test(joinedLower)) {
    converted.splice(singleIdx + 1, 0, 'solo');
  }

  const finalList = dedupeClauses([
    ...prefix,
    ...converted,
    'anime style',
    'clean lineart',
    'cel shading',
    'vibrant colors',
    'masterpiece',
    'best quality',
    'highly detailed',
    'sharp focus',
  ]);

  const negClauses = splitClauses(negativePrompt || '').filter(
    (c) => !matchesAny(stripWeights(c), NEG_REMOVE_FOR_ANIME)
  );
  const finalNegative = dedupeClauses([...NEG_ADD_FOR_ANIME, ...negClauses]).join(', ');

  return {
    prompt: finalList.join(', '),
    negativePrompt: finalNegative,
  };
}
