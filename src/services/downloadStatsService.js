/**
 * downloadStatsService.js
 * Owner-only verification (SHA-256 hashed — no plain-text credentials in bundle)
 * and GitHub Releases download analytics across versions and platforms.
 */

const GITHUB_ALL_RELEASES_API = 'https://api.github.com/repos/HappyNatsu10/HappyGen_Studio/releases?per_page=50';
const CACHE_KEY = 'happygen_owner_download_stats_v1';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OWNER_UNLOCK_SESSION_KEY = 'happygen_owner_analytics_unlocked';
const OWNER_GH_TOKEN_KEY = 'happygen_owner_gh_token';

// Salted SHA-256 hashes (safe for public repositories)
const OWNER_EMAIL_HASH = '801e9e9680b156166b8544dabd49e08c9d65a623f68600cce1c34c526415901e';
const OWNER_PASSCODE_HASH = 'd475a4c5d833f072d4cd80f65596d9203b3c501ecded111f6f4f6b5cedaf0095';

/**
 * Pure-JS SHA-256 fallback for insecure HTTP LAN contexts where crypto.subtle is unavailable.
 */
function sha256Fallback(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words = [];
  const asciiBitLength = ascii.length * 8;

  const hash = [];
  const k = [];
  let primeCounter = 0;

  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    try {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {}
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return sha256Fallback(binary);
}

export async function isOwnerEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const h = await sha256Hex(`happygen-owner-v1:${email.trim().toLowerCase()}`);
  return h === OWNER_EMAIL_HASH;
}

export async function verifyOwnerPasscode(passcode) {
  if (!passcode || typeof passcode !== 'string') return false;
  const h = await sha256Hex(`happygen-pass-v1:${passcode.trim()}`);
  return h === OWNER_PASSCODE_HASH;
}

export function isOwnerSessionUnlocked() {
  try {
    return sessionStorage.getItem(OWNER_UNLOCK_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOwnerSessionUnlocked(unlocked) {
  try {
    if (unlocked) sessionStorage.setItem(OWNER_UNLOCK_SESSION_KEY, '1');
    else sessionStorage.removeItem(OWNER_UNLOCK_SESSION_KEY);
  } catch {}
}

export function getSavedGitHubToken() {
  try {
    return localStorage.getItem(OWNER_GH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedGitHubToken(token) {
  try {
    const clean = (token || '').trim();
    if (clean) localStorage.setItem(OWNER_GH_TOKEN_KEY, clean);
    else localStorage.removeItem(OWNER_GH_TOKEN_KEY);
  } catch {}
}

export function classifyReleaseAsset(assetName = '') {
  const n = assetName.toLowerCase();
  if (n.endsWith('.exe') || n.includes('setup') || n.includes('-win')) {
    return { platform: 'windows', label: 'Windows', fileType: n.endsWith('.exe') ? 'Installer (.exe)' : 'Archive (.zip)' };
  }
  if (n.endsWith('.apk') || n.includes('android')) {
    return { platform: 'android', label: 'Android', fileType: 'APK (.apk)' };
  }
  if (n.endsWith('.ipa') || n.includes('ios') || n.endsWith('app.zip')) {
    return { platform: 'ios', label: 'iOS', fileType: n.endsWith('.ipa') ? 'IPA (.ipa)' : 'App Bundle (.zip)' };
  }
  if (n.endsWith('.dmg') || n.includes('mac') || n.includes('arm64') || n.includes('darwin')) {
    return { platform: 'macos', label: 'macOS', fileType: n.endsWith('.dmg') ? 'Disk Image (.dmg)' : 'Archive (.zip)' };
  }
  if (n.endsWith('.appimage') || n.endsWith('.deb') || n.includes('linux')) {
    return { platform: 'other', label: 'Linux', fileType: 'Linux Package' };
  }
  return { platform: 'other', label: 'Other', fileType: assetName.split('.').pop()?.toUpperCase() || 'File' };
}

function aggregateReleases(rawReleases) {
  const platformTotals = { windows: 0, android: 0, macos: 0, ios: 0, other: 0 };
  let totalDownloads = 0;

  const releases = (Array.isArray(rawReleases) ? rawReleases : [])
    .filter((r) => r && !r.draft)
    .map((rel) => {
      const byPlatform = { windows: 0, android: 0, macos: 0, ios: 0, other: 0 };
      let relTotal = 0;

      const assets = (rel.assets || [])
        // Skip blockmap/yaml metadata files from installer counts
        .filter((a) => !/\.(blockmap|yml|yaml|sha256|sig)$/i.test(a?.name || ''))
        .map((a) => {
          const count = Number(a.download_count || 0);
          const meta = classifyReleaseAsset(a.name || '');
          byPlatform[meta.platform] = (byPlatform[meta.platform] || 0) + count;
          platformTotals[meta.platform] = (platformTotals[meta.platform] || 0) + count;
          relTotal += count;
          totalDownloads += count;
          return {
            id: a.id,
            name: a.name,
            platform: meta.platform,
            platformLabel: meta.label,
            fileType: meta.fileType,
            downloads: count,
            sizeMB: a.size ? `${(a.size / (1024 * 1024)).toFixed(1)} MB` : '',
          };
        })
        .sort((a, b) => b.downloads - a.downloads);

      return {
        id: rel.id,
        tag: rel.tag_name || rel.name || 'Unknown',
        name: rel.name || rel.tag_name || 'Release',
        publishedAt: rel.published_at ? rel.published_at.split('T')[0] : '',
        prerelease: Boolean(rel.prerelease),
        htmlUrl: rel.html_url || '',
        totalDownloads: relTotal,
        byPlatform,
        assets,
      };
    });

  return {
    totalDownloads,
    platformTotals,
    releaseCount: releases.length,
    releases,
    fetchedAt: new Date().toISOString(),
  };
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeCache(stats) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), stats }));
  } catch {}
}

/**
 * Fetch real download counts across all GitHub Releases (with 5-minute cache & rate-limit resilience).
 */
export async function fetchOwnerDownloadStats({ forceRefresh = false } = {}) {
  const cached = readCache();
  if (!forceRefresh && cached?.stats && Date.now() - cached.ts < CACHE_TTL_MS) {
    return { ...cached.stats, fromCache: true };
  }

  const headers = { Accept: 'application/vnd.github.v3+json' };
  const ghToken = getSavedGitHubToken();
  if (ghToken) {
    headers.Authorization = `Bearer ${ghToken}`;
  }

  try {
    const res = await fetch(GITHUB_ALL_RELEASES_API, {
      headers,
      cache: 'no-cache',
    });

    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.message || '';
      } catch {}

      if (res.status === 403 && detail.toLowerCase().includes('rate limit')) {
        if (cached?.stats) {
          return {
            ...cached.stats,
            fromCache: true,
            staleNotice: 'GitHub API hourly rate limit reached — showing your last cached numbers. Add a free read-only GitHub token below for 5,000 req/hr.',
          };
        }
        throw new Error('GitHub API rate limit reached for this IP (60 req/hr unauthenticated). Add an optional GitHub token below or try again shortly.');
      }

      throw new Error(`GitHub API returned ${res.status}${detail ? `: ${detail}` : ''}`);
    }

    const rawReleases = await res.json();
    const aggregated = aggregateReleases(rawReleases);
    writeCache(aggregated);
    return { ...aggregated, fromCache: false };
  } catch (err) {
    if (cached?.stats) {
      return {
        ...cached.stats,
        fromCache: true,
        staleNotice: `Showing cached data (${err.message})`,
      };
    }
    throw err;
  }
}
