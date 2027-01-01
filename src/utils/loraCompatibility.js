/**
 * loraCompatibility.js
 * Smart architecture compatibility matching between Checkpoints and LoRAs.
 *
 * Tiers:
 * - 'exact': Native same-family match (including Illustrious <-> NoobAI and SDXL/SD1.5 speed variants)
 * - 'cross-sdxl': Cross-compatible SDXL-architecture family (SDXL 1.0 <-> Pony <-> Illustrious/NoobAI)
 *                 Works great for utility/speed/detailer LoRAs (DMD2, LCM, Detail Tweaker XL),
 *                 hit-or-miss for character/outfit LoRAs.
 * - 'incompatible': Different underlying UNet/DiT architecture (SD 1.5 <-> SDXL, Flux <-> SDXL,
 *                   Pony V7 <-> Pony, SD 3.5 <-> SDXL, etc.) — hard-blocked.
 */

const SDXL_FAMILY_GROUPS = new Set(['SDXL', 'Pony', 'Illustrious']);

const UTILITY_LORA_RE = /\b(dmd2|lcm|tcd|hyper|lightning|turbo|detail(?:er|s)?|tweaker|slider|lighting|contrast|add[\s_-]?detail|more[\s_-]?details|sharp|upscal|color[\s_-]?fix|speed[\s_-]?lora|hands?\s*fix)\b/i;

/**
 * Normalize a CivitAI baseModel string into its primary model family.
 */
export function normalizeArchitectureFamily(raw) {
  if (!raw) return '';
  const a = String(raw).trim();
  const lower = a.toLowerCase();

  if (lower.includes('pony v7') || lower.includes('ponyv7')) return 'Pony V7';
  if (lower.includes('pony')) return 'Pony';
  if (lower.includes('illustrious') || lower.includes('noobai')) return 'Illustrious';
  if (lower.includes('sdxl') || lower.includes('animagine')) return 'SDXL';
  if (lower.includes('sd 1.5') || lower.includes('sd 1.4') || lower.includes('sd15')) return 'SD 1.5';
  if (lower.includes('sd 3.5') || lower.includes('sd 3')) return 'SD 3.5';
  if (lower.includes('sd 2.')) return 'SD 2.x';
  if (lower.includes('flux.2') || lower.includes('flux 2')) return 'Flux.2';
  if (lower.includes('flux')) return 'Flux.1';
  if (lower.includes('anima')) return 'Anima';
  if (lower.includes('krea 2')) return 'Krea 2';
  if (lower.includes('moss')) return 'MOSS Image';
  if (lower.includes('zimage')) return 'ZImage';
  return a;
}

/**
 * Primary CivitAI Base Model filter string matching the selected checkpoint.
 */
export function getPrimaryLoraFilterForBase(baseArch) {
  if (!baseArch) return 'All';
  const a = String(baseArch).trim();
  if (a.includes('SDXL') || a === 'Animagine') return 'SDXL 1.0';
  if (a.includes('SD 1.5') || a.includes('SD 1.4')) return 'SD 1.5';
  if (a.includes('Pony V7')) return 'Pony V7';
  if (a.includes('Pony')) return 'Pony';
  if (a.includes('Illustrious')) return 'Illustrious';
  if (a.includes('NoobAI')) return 'NoobAI';
  if (a.includes('Anima') && !a.includes('Animagine')) return 'Anima';
  if (a.includes('Krea 2 Turbo')) return 'Krea 2 Turbo';
  if (a.includes('Krea 2')) return 'Krea 2';
  if (a.includes('MOSS')) return 'MOSS Image';
  if (a.includes('Flux.2')) return a;
  if (a.includes('Flux')) return 'Flux.1 D';
  return a;
}

/**
 * Return the ordered list of compatible CivitAI baseModel filter options for the LoRA modal dropdown.
 * Each item: { value: string, label: string, tier: 'exact' | 'cross-sdxl' }
 */
export function getCompatibleLoraFiltersForBase(baseArch) {
  if (!baseArch) return null;
  const primary = getPrimaryLoraFilterForBase(baseArch);
  const family = normalizeArchitectureFamily(baseArch);

  if (family === 'Illustrious') {
    const isNoob = String(baseArch).toLowerCase().includes('noobai');
    return isNoob
      ? [
          { value: 'NoobAI', label: 'NoobAI (Best Match)', tier: 'exact' },
          { value: 'Illustrious', label: 'Illustrious (Native Match)', tier: 'exact' },
          { value: 'SDXL 1.0', label: 'SDXL 1.0 (Speed / Utility)', tier: 'cross-sdxl' },
          { value: 'Pony', label: 'Pony (Cross-SDXL)', tier: 'cross-sdxl' },
        ]
      : [
          { value: 'Illustrious', label: 'Illustrious (Best Match)', tier: 'exact' },
          { value: 'NoobAI', label: 'NoobAI (Native Match)', tier: 'exact' },
          { value: 'SDXL 1.0', label: 'SDXL 1.0 (Speed / Utility)', tier: 'cross-sdxl' },
          { value: 'Pony', label: 'Pony (Cross-SDXL)', tier: 'cross-sdxl' },
        ];
  }

  if (family === 'Pony') {
    return [
      { value: 'Pony', label: 'Pony (Best Match)', tier: 'exact' },
      { value: 'SDXL 1.0', label: 'SDXL 1.0 (Speed / Utility)', tier: 'cross-sdxl' },
      { value: 'Illustrious', label: 'Illustrious (Cross-SDXL)', tier: 'cross-sdxl' },
      { value: 'NoobAI', label: 'NoobAI (Cross-SDXL)', tier: 'cross-sdxl' },
    ];
  }

  if (family === 'SDXL') {
    return [
      { value: 'SDXL 1.0', label: 'SDXL 1.0 (Best Match)', tier: 'exact' },
      { value: 'Illustrious', label: 'Illustrious (Cross-SDXL)', tier: 'cross-sdxl' },
      { value: 'Pony', label: 'Pony (Cross-SDXL)', tier: 'cross-sdxl' },
    ];
  }

  if (family === 'Flux.1') {
    return [
      { value: 'Flux.1 D', label: 'Flux.1 D (Best Match)', tier: 'exact' },
      { value: 'Flux.1 S', label: 'Flux.1 S (Compatible)', tier: 'exact' },
    ];
  }

  return [{ value: primary, label: `${primary} (Best Match)`, tier: 'exact' }];
}

/**
 * Evaluate compatibility between a Base Model architecture and a LoRA architecture.
 * Returns: 'exact' | 'cross-sdxl' | 'incompatible'
 */
export function getLoraCompatibilityTier(baseArch, loraArch) {
  const baseFam = normalizeArchitectureFamily(baseArch);
  const loraFam = normalizeArchitectureFamily(loraArch);
  if (!baseFam || !loraFam) return 'exact';
  if (baseFam === loraFam) return 'exact';
  if (SDXL_FAMILY_GROUPS.has(baseFam) && SDXL_FAMILY_GROUPS.has(loraFam)) {
    return 'cross-sdxl';
  }
  return 'incompatible';
}

/**
 * Detect utility / speed / detailer LoRAs that transfer cleanly across SDXL / Pony / Illustrious
 * without needing a warning dialog.
 */
export function isCrossSdxlUtilityLora(lora) {
  if (!lora) return false;
  const text = [
    lora.name || '',
    lora.version?.name || '',
    lora.version?.fileName || lora.fileName || '',
    ...(Array.isArray(lora.tags) ? lora.tags : []),
  ].join(' ');
  return UTILITY_LORA_RE.test(text);
}
