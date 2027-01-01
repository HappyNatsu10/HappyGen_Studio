/**
 * HappyGen Studio — Model Preset & Creator Recommendation Parser
 * Extracts recommended Sampler, Schedule, Steps, and CFG from CivitAI model/version
 * descriptions and provides clean per-architecture fallback defaults.
 */

export const VALID_SAMPLERS = new Set([
  'Euler a',
  'Euler',
  'Euler (trailing)',
  'Heun',
  'DPM2',
  'DPM2 a',
  'DPM++ 2S a',
  'DPM++ 2M',
  'DPM++ 2M SDE',
  'DPM++ 3M SDE',
  'DPM++ SDE',
  'LCM',
  'TCD',
  'UniPC',
  'LMS',
  'DDIM',
]);

export const VALID_SCHEDULES = new Set([
  'Automatic',
  'Karras',
  'SGM Uniform',
  'Exponential',
  'Beta',
]);

export function isSD15Model(baseModel) {
  if (!baseModel) return false;
  const arch = (typeof baseModel === 'object' ? (baseModel.version?.baseModel || baseModel.baseModel || '') : '').toLowerCase();
  const fileName = (typeof baseModel === 'object' ? (baseModel.version?.fileName || baseModel.fileName || '') : '').toLowerCase();
  return arch.includes('sd 1.5') || arch.includes('sd 1.4') || fileName.includes('sd15') || fileName.includes('sd1.5');
}

const REALISTIC_CHECKPOINT_RE = /\b(real(?:istic|ism|vis|ity)?|photo(?:realistic|graphy|gasm)?|juggernaut|cyberrealistic|epicrealism|absolutereality|chilloutmix|majicmix\s*realistic|bigasp|lustify|analog|film|portrait)\b/i;

export function isRealisticModel(baseModel) {
  if (!baseModel) return false;
  const name = typeof baseModel === 'string' ? baseModel : (baseModel.name || '');
  const fileName = typeof baseModel === 'object' ? (baseModel.version?.fileName || baseModel.fileName || '') : '';
  const tags = typeof baseModel === 'object' && Array.isArray(baseModel.tags) ? baseModel.tags.map((t) => String(t).toLowerCase()) : [];
  if (REALISTIC_CHECKPOINT_RE.test(name) || REALISTIC_CHECKPOINT_RE.test(fileName)) return true;
  const hasPhotoTag = tags.includes('photorealistic') || tags.includes('realistic');
  const hasAnimeTag = tags.includes('anime');
  return hasPhotoTag && !hasAnimeTag;
}

export function getRecommendedUpscalerForModel(baseModel) {
  return isRealisticModel(baseModel) ? '4x-UltraSharp' : 'R-ESRGAN 4x+ Anime6B';
}

export function isFlowMatchingModel(baseModel) {
  if (!baseModel) return false;
  const name = (typeof baseModel === 'string' ? baseModel : (baseModel.name || '')).toLowerCase();
  const arch = (typeof baseModel === 'object' ? (baseModel.version?.baseModel || baseModel.baseModel || '') : '').toLowerCase();
  const fileName = (typeof baseModel === 'object' ? (baseModel.version?.fileName || baseModel.fileName || '') : '').toLowerCase();

  return (
    arch.includes('flux') ||
    name.includes('flux') ||
    arch.includes('krea') ||
    name.includes('krea') ||
    arch.includes('moss') ||
    name.includes('moss') ||
    (arch.includes('anima') && !arch.includes('animagine')) ||
    (name.includes('anima') && !name.includes('animagine')) ||
    (fileName.includes('anima') && !fileName.includes('animagine'))
  );
}

/**
 * Normalize legacy combined sampler names (e.g. "DPM++ 2M Karras") into
 * separate { sampler, schedule } values matching GenerationSettings dropdowns.
 */
export function normalizeSamplerAndSchedule(rawSampler, rawSchedule = 'Automatic') {
  let sampler = (rawSampler || '').trim();
  let schedule = (rawSchedule || '').trim() || 'Automatic';

  if (sampler) {
    if (/\bkarras\b/i.test(sampler)) {
      if (!rawSchedule || schedule === 'Automatic') schedule = 'Karras';
      sampler = sampler.replace(/\s*karras\b/ig, '').trim();
    } else if (/\bexponential\b/i.test(sampler)) {
      if (!rawSchedule || schedule === 'Automatic') schedule = 'Exponential';
      sampler = sampler.replace(/\s*exponential\b/ig, '').trim();
    } else if (/\bbeta\b/i.test(sampler)) {
      if (!rawSchedule || schedule === 'Automatic') schedule = 'Beta';
      sampler = sampler.replace(/\s*beta\b/ig, '').trim();
    } else if (/\bsgm[\s_-]*uniform\b/i.test(sampler)) {
      if (!rawSchedule || schedule === 'Automatic') schedule = 'SGM Uniform';
      sampler = sampler.replace(/\s*sgm[\s_-]*uniform\b/ig, '').trim();
    }

    // Match canonical casing
    for (const valid of VALID_SAMPLERS) {
      if (valid.toLowerCase() === sampler.toLowerCase()) {
        sampler = valid;
        break;
      }
    }
    if (!VALID_SAMPLERS.has(sampler)) {
      sampler = 'Euler a';
    }
  } else {
    sampler = 'Euler a';
  }

  for (const valid of VALID_SCHEDULES) {
    if (valid.toLowerCase() === schedule.toLowerCase()) {
      schedule = valid;
      break;
    }
  }
  if (!VALID_SCHEDULES.has(schedule)) {
    schedule = 'Automatic';
  }

  return { sampler, schedule };
}

/**
 * Smart per-architecture default settings.
 */
export function getArchitectureDefaultPreset(baseModel) {
  const archRaw = typeof baseModel === 'object' && baseModel
    ? (baseModel.version?.baseModel || baseModel.baseModel || '')
    : '';
  const arch = archRaw.toLowerCase();
  const name = (typeof baseModel === 'object' && baseModel ? (baseModel.name || '') : String(baseModel || '')).toLowerCase();
  const fileName = (typeof baseModel === 'object' && baseModel ? (baseModel.version?.fileName || baseModel.fileName || '') : '').toLowerCase();
  const combined = `${name} ${fileName} ${arch}`;

  if (arch.includes('krea 2 turbo') || (combined.includes('krea') && combined.includes('turbo'))) {
    return { id: 'standard', label: 'Standard (Krea 2 Turbo)', sampler: 'Euler', schedule: 'Automatic', steps: 8, cfg: 1.0 };
  }
  if (arch.includes('krea') || name.includes('krea')) {
    return { id: 'standard', label: 'Standard (Krea 2)', sampler: 'Euler', schedule: 'Automatic', steps: 28, cfg: 4.0 };
  }
  if (arch.includes('moss') || name.includes('moss')) {
    return { id: 'standard', label: 'Standard (MOSS Image)', sampler: 'Euler', schedule: 'Automatic', steps: 28, cfg: 4.0 };
  }
  if (arch.includes('flux') || name.includes('flux')) {
    return { id: 'standard', label: 'Standard (Flux)', sampler: 'Euler', schedule: 'Automatic', steps: 25, cfg: 3.5 };
  }
  if ((arch.includes('anima') && !arch.includes('animagine')) || (name.includes('anima') && !name.includes('animagine'))) {
    return { id: 'standard', label: 'Standard (Anima)', sampler: 'Euler', schedule: 'Automatic', steps: 20, cfg: 4.5 };
  }
  if (combined.includes('lightning')) {
    return { id: 'standard', label: 'Standard (Lightning)', sampler: 'DPM++ SDE', schedule: 'SGM Uniform', steps: 6, cfg: 1.8 };
  }
  if (combined.includes('lcm')) {
    return { id: 'standard', label: 'Standard (LCM)', sampler: 'LCM', schedule: 'Automatic', steps: 6, cfg: 1.5 };
  }
  if (combined.includes('tcd')) {
    return { id: 'standard', label: 'Standard (TCD)', sampler: 'TCD', schedule: 'Automatic', steps: 6, cfg: 1.5 };
  }
  if (combined.includes('turbo') || combined.includes('hyper')) {
    return { id: 'standard', label: 'Standard (Turbo)', sampler: 'DPM++ SDE', schedule: 'SGM Uniform', steps: 6, cfg: 2.0 };
  }
  const realistic = isRealisticModel(baseModel);

  if (arch.includes('noobai') || name.includes('noobai')) {
    const isVpred = combined.includes('vpred') || combined.includes('v-pred') || combined.includes('v_pred');
    return {
      id: 'standard',
      label: isVpred ? 'Standard (NoobAI v-pred)' : 'Standard (NoobAI)',
      sampler: isVpred ? 'Euler' : 'Euler a',
      schedule: 'Automatic',
      steps: 28,
      cfg: 5.5,
    };
  }
  if (arch.includes('illustrious') || name.includes('illustrious')) {
    if (realistic) {
      return { id: 'standard', label: 'Standard (Realistic Illustrious)', sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.0 };
    }
    return { id: 'standard', label: 'Standard (Illustrious)', sampler: 'Euler a', schedule: 'Automatic', steps: 28, cfg: 6.5 };
  }
  if (arch.includes('pony') || name.includes('pony')) {
    if (realistic) {
      return { id: 'standard', label: 'Standard (Realistic Pony)', sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.5 };
    }
    return { id: 'standard', label: 'Standard (Pony)', sampler: 'Euler a', schedule: 'Automatic', steps: 28, cfg: 6.5 };
  }
  if (arch.includes('sdxl') || arch.includes('animagine')) {
    if (realistic) {
      return { id: 'standard', label: 'Standard (Realistic SDXL)', sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.0 };
    }
    return { id: 'standard', label: 'Standard (SDXL)', sampler: 'DPM++ 2M', schedule: 'Karras', steps: 30, cfg: 6.5 };
  }
  if (arch.includes('sd 1.5') || arch.includes('sd 1.4')) {
    if (realistic) {
      return { id: 'standard', label: 'Standard (Realistic SD 1.5)', sampler: 'DPM++ 2M', schedule: 'Karras', steps: 28, cfg: 5.5 };
    }
    return { id: 'standard', label: 'Standard (SD 1.5)', sampler: 'DPM++ 2M', schedule: 'Karras', steps: 25, cfg: 7.0 };
  }
  if (realistic) {
    return { id: 'standard', label: 'Standard (Realistic)', sampler: 'DPM++ 2M SDE', schedule: 'Karras', steps: 28, cfg: 5.0 };
  }

  return { id: 'standard', label: 'Standard', sampler: 'Euler a', schedule: 'Automatic', steps: 25, cfg: 6.5 };
}

function cleanTextForParsing(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

const SAMPLER_PATTERNS = [
  { re: /dpm\+\+\s*3m\s*sde/i, sampler: 'DPM++ 3M SDE' },
  { re: /dpm\+\+\s*2m\s*sde/i, sampler: 'DPM++ 2M SDE' },
  { re: /dpm\+\+\s*2s\s*a\b|dpmpp_2s_ancestral/i, sampler: 'DPM++ 2S a' },
  { re: /dpm\+\+\s*2m/i, sampler: 'DPM++ 2M' },
  { re: /dpm\+\+\s*sde/i, sampler: 'DPM++ SDE' },
  { re: /dpm2\s*a\b|dpm\s*2\s*a\b|dpm2\s*ancestral/i, sampler: 'DPM2 a' },
  { re: /\bdpm2\b/i, sampler: 'DPM2' },
  { re: /\blcm\b|lcmscheduler/i, sampler: 'LCM' },
  { re: /\btcd\b|tcdscheduler/i, sampler: 'TCD' },
  { re: /euler\s*(?:a\b|ancestral)|eulerancestraldiscretescheduler|euler_ancestral/i, sampler: 'Euler a' },
  { re: /euler\s*\(?\s*trailing\s*\)?/i, sampler: 'Euler (trailing)' },
  { re: /\beuler\b|eulerdiscretescheduler/i, sampler: 'Euler' },
  { re: /\bheun\b/i, sampler: 'Heun' },
  { re: /\bunipc\b/i, sampler: 'UniPC' },
  { re: /\blms\b/i, sampler: 'LMS' },
  { re: /\bddim\b/i, sampler: 'DDIM' },
  { re: /dpmsolvermultistepscheduler/i, sampler: 'DPM++ 2M' },
];

function extractSamplerAndScheduleFromText(text) {
  let sampler = null;
  let schedule = null;

  // 1. Prefer explicit labeled sampler lines (e.g., "Sampler: Euler a", "Sampling method: DPM++ SDE Karras / ...")
  const labeledMatches = text.matchAll(/(?:sampling\s*method|sampler|scheduler)\s*[:=]\s*([^\n.;|]{2,90})/gi);
  for (const m of labeledMatches) {
    const seg = m[1];
    // Pick the first mentioned valid sampler (creators list their top recommendation first)
    let bestIdx = Infinity;
    let bestSampler = null;
    for (const p of SAMPLER_PATTERNS) {
      const hit = p.re.exec(seg);
      if (hit && hit.index < bestIdx) {
        bestIdx = hit.index;
        bestSampler = p.sampler;
      }
    }
    if (bestSampler) {
      sampler = bestSampler;
      // Check the chunk right after the first sampler (up to first `/` or `,`) for Karras/Exponential/Beta
      const primaryOption = seg.slice(bestIdx).split(/[\/,]/)[0];
      if (/\bkarras\b/i.test(primaryOption)) schedule = 'Karras';
      else if (/\bsgm[\s_-]*uniform\b/i.test(primaryOption)) schedule = 'SGM Uniform';
      else if (/\bexponential\b/i.test(primaryOption)) schedule = 'Exponential';
      else if (/\bbeta\b/i.test(primaryOption)) schedule = 'Beta';
      else if (/\b(?:automatic|normal|simple|uniform)\b/i.test(primaryOption)) schedule = 'Automatic';
      break;
    }
  }

  // 2. Check explicit schedule label (e.g. "Schedule type: Karras", "Scheduler: SGM Uniform")
  if (!schedule) {
    const schedMatch = text.match(/(?:schedule\s*type|schedule|scheduler)\s*[:=]\s*([^\n.;|]{2,40})/i);
    if (schedMatch) {
      const seg = schedMatch[1];
      if (/\bkarras\b/i.test(seg)) schedule = 'Karras';
      else if (/\bsgm[\s_-]*uniform\b/i.test(seg)) schedule = 'SGM Uniform';
      else if (/\bexponential\b/i.test(seg)) schedule = 'Exponential';
      else if (/\bbeta\b/i.test(seg)) schedule = 'Beta';
      else if (/\b(?:automatic|normal|simple|uniform)\b/i.test(seg)) schedule = 'Automatic';
    }
  }

  // 3. Fallback: scan the text for an unambiguous standalone sampler token (e.g., "EulerDiscreteScheduler" or "DPM++ 2M Karras")
  if (!sampler) {
    const unambiguous = [
      { re: /dpm\+\+\s*3m\s*sde(?:\s+(karras|sgm[\s_-]*uniform|exponential|beta))?/i, sampler: 'DPM++ 3M SDE' },
      { re: /dpm\+\+\s*2m\s*sde(?:\s+(karras|sgm[\s_-]*uniform|exponential|beta))?/i, sampler: 'DPM++ 2M SDE' },
      { re: /dpm\+\+\s*2s\s*a(?:\s+(karras|sgm[\s_-]*uniform|exponential|beta))?/i, sampler: 'DPM++ 2S a' },
      { re: /dpm\+\+\s*2m(?:\s+(karras|sgm[\s_-]*uniform|exponential|beta))?/i, sampler: 'DPM++ 2M' },
      { re: /dpm\+\+\s*sde(?:\s+(karras|sgm[\s_-]*uniform|exponential|beta))?/i, sampler: 'DPM++ SDE' },
      { re: /eulerancestraldiscretescheduler|\beuler\s+a\b(?:\s+(karras|sgm[\s_-]*uniform|exponential|beta))?/i, sampler: 'Euler a' },
      { re: /eulerdiscretescheduler/i, sampler: 'Euler' },
      { re: /lcmscheduler/i, sampler: 'LCM' },
      { re: /tcdscheduler/i, sampler: 'TCD' },
    ];
    for (const p of unambiguous) {
      const hit = p.re.exec(text);
      if (hit) {
        sampler = p.sampler;
        if (!schedule && hit[1]) {
          const s = hit[1].toLowerCase();
          schedule = s === 'karras' ? 'Karras' : s.startsWith('sgm') ? 'SGM Uniform' : s === 'exponential' ? 'Exponential' : 'Beta';
        }
        break;
      }
    }
  }

  return { sampler, schedule };
}

function extractStepsFromText(text) {
  // Ignore "hires steps" / "highres steps" so we get base sampling steps
  const cleaned = text.replace(/(?:hires|highres|hi-res|second\s*pass)[^\n]{0,20}steps\s*[:=]\s*[\d\s\-~+]+/gi, '');
  const re = /(?:sampling\s*steps|steps|step)\s*[:=]\s*(\d{1,2})(?:\s*(?:-|–|~|to)\s*(\d{1,2}))?/i;
  const m = cleaned.match(re);
  if (!m) return null;
  const a = parseInt(m[1], 10);
  const b = m[2] ? parseInt(m[2], 10) : a;
  if (Number.isNaN(a)) return null;
  const val = b !== a ? Math.round((a + b) / 2) : a;
  return Math.max(4, Math.min(50, val));
}

function extractCfgFromText(text) {
  const cleaned = text.replace(/(?:hires|highres|hi-res)[^\n]{0,20}cfg[^\n]{0,15}/gi, '');
  const re = /(?:cfg\s*scale|cfg|guidance\s*scale)\s*[:=]\s*(\d{1,2}(?:\.\d+)?)(?:\s*(?:-|–|~|to)\s*(\d{1,2}(?:\.\d+)?))?/i;
  const m = cleaned.match(re);
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = m[2] ? parseFloat(m[2]) : a;
  if (Number.isNaN(a)) return null;
  const raw = b !== a ? (a + b) / 2 : a;
  const rounded = Math.round(raw * 2) / 2; // snap to 0.5 increments
  return Math.max(1.0, Math.min(15.0, rounded));
}

/**
 * Parse creator recommended settings from version description + model description.
 * Returns null if no creator recommendation was found.
 */
export function extractCreatorRecommendedPreset(modelDescription, versionDescription = '', baseModel = null) {
  const verText = cleanTextForParsing(versionDescription);
  const modText = cleanTextForParsing(modelDescription);
  if (!verText && !modText) return null;

  const fromVer = verText ? extractSamplerAndScheduleFromText(verText) : { sampler: null, schedule: null };
  const fromMod = modText ? extractSamplerAndScheduleFromText(modText) : { sampler: null, schedule: null };

  const sampler = fromVer.sampler || fromMod.sampler || null;
  const schedule = fromVer.schedule || fromMod.schedule || null;
  const steps = (verText ? extractStepsFromText(verText) : null) ?? (modText ? extractStepsFromText(modText) : null);
  const cfg = (verText ? extractCfgFromText(verText) : null) ?? (modText ? extractCfgFromText(modText) : null);

  if (!sampler && !schedule && steps === null && cfg === null) {
    return null;
  }

  const detectedFields = [];
  if (sampler) detectedFields.push('sampler');
  if (schedule) detectedFields.push('schedule');
  if (steps !== null) detectedFields.push('steps');
  if (cfg !== null) detectedFields.push('cfg');

  const fallback = baseModel ? getArchitectureDefaultPreset(baseModel) : null;
  const norm = normalizeSamplerAndSchedule(
    sampler || fallback?.sampler || 'Euler a',
    schedule || fallback?.schedule || 'Automatic'
  );

  return {
    sampler: sampler ? norm.sampler : (fallback?.sampler || null),
    schedule: schedule ? norm.schedule : (sampler ? norm.schedule : (fallback?.schedule || null)),
    steps: steps !== null ? steps : (fallback?.steps ?? null),
    cfg: cfg !== null ? cfg : (fallback?.cfg ?? null),
    detectedFields,
  };
}

/**
 * Resolve a complete Creator Recommended preset merged with architecture fallback
 * for any field the creator omitted.
 */
export function resolveCreatorPresetForModel(baseModel) {
  if (!baseModel || typeof baseModel !== 'object') return null;
  const rec = baseModel.version?.recommendedSettings || baseModel.recommendedSettings || null;
  if (!rec) return null;
  const std = getArchitectureDefaultPreset(baseModel);
  const norm = normalizeSamplerAndSchedule(
    rec.sampler || std.sampler,
    rec.schedule || std.schedule
  );
  return {
    id: 'creator',
    label: 'Creator Recommended',
    sampler: norm.sampler,
    schedule: norm.schedule,
    steps: rec.steps ?? std.steps,
    cfg: rec.cfg ?? std.cfg,
    detectedFields: rec.detectedFields || [],
  };
}

/**
 * Format a compact summary string for a preset pill.
 */
export function formatPresetSummary(preset, isFlowMatching = false) {
  if (!preset) return '';
  if (isFlowMatching) {
    return `${preset.steps} steps · CFG ${preset.cfg}`;
  }
  return `${preset.sampler} · ${preset.schedule} · ${preset.steps} steps · CFG ${preset.cfg}`;
}

export function presetsMatch(current, candidate, isFlowMatching = false) {
  if (!current || !candidate) return false;
  const sameSteps = Number(current.steps) === Number(candidate.steps);
  const sameCfg = Math.abs(Number(current.cfg) - Number(candidate.cfg)) < 0.05;
  if (isFlowMatching) return sameSteps && sameCfg;
  const normA = normalizeSamplerAndSchedule(current.sampler, current.schedule);
  const normB = normalizeSamplerAndSchedule(candidate.sampler, candidate.schedule);
  return sameSteps && sameCfg && normA.sampler === normB.sampler && normA.schedule === normB.schedule;
}
