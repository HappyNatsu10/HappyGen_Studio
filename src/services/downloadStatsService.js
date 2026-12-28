/**
 * downloadStatsService.js
 * Owner-only verification (SHA-256 hashed — no plain-text credentials in bundle),
 * GitHub Releases download analytics, automatic Daily Snapshot History,
 * Daily / Monthly / Yearly timeframe aggregation, and customizable CSV/JSON/Markdown exports.
 */

const GITHUB_ALL_RELEASES_API = 'https://api.github.com/repos/HappyNatsu10/HappyGen_Studio/releases?per_page=50';
const CACHE_KEY = 'happygen_owner_download_stats_v1';
const SNAPSHOTS_KEY = 'happygen_owner_dl_snapshots_v1';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OWNER_UNLOCK_SESSION_KEY = 'happygen_owner_analytics_unlocked';
const OWNER_GH_TOKEN_KEY = 'happygen_owner_gh_token';

// Salted SHA-256 hashes (safe for public repositories)
const OWNER_EMAIL_HASH = '801e9e9680b156166b8544dabd49e08c9d65a623f68600cce1c34c526415901e';
const OWNER_PASSCODE_HASH = 'd475a4c5d833f072d4cd80f65596d9203b3c501ecded111f6f4f6b5cedaf0095';

export const PLATFORM_KEYS = ['windows', 'android', 'macos', 'ios', 'other'];

export const EXPORT_ASSET_COLUMNS = [
  { key: 'version', label: 'Version' },
  { key: 'releaseDate', label: 'Release Date' },
  { key: 'assetName', label: 'Asset Name' },
  { key: 'platform', label: 'Platform' },
  { key: 'fileType', label: 'Package Type' },
  { key: 'sizeMB', label: 'Size (MB)' },
  { key: 'downloads', label: 'Downloads' },
  { key: 'pctOfRelease', label: '% of Release' },
  { key: 'pctOfTotal', label: '% of Total' },
];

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

function emptyPlatformMap() {
  return { windows: 0, android: 0, macos: 0, ios: 0, other: 0 };
}

function formatLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function aggregateReleases(rawReleases) {
  const platformTotals = emptyPlatformMap();
  let totalDownloads = 0;

  const releases = (Array.isArray(rawReleases) ? rawReleases : [])
    .filter((r) => r && !r.draft)
    .map((rel) => {
      const byPlatform = emptyPlatformMap();
      let relTotal = 0;

      const assets = (rel.assets || [])
        .filter((a) => !/\.(blockmap|yml|yaml|sha256|sig)$/i.test(a?.name || ''))
        .map((a) => {
          const count = Number(a.download_count || 0);
          const meta = classifyReleaseAsset(a.name || '');
          byPlatform[meta.platform] = (byPlatform[meta.platform] || 0) + count;
          platformTotals[meta.platform] = (platformTotals[meta.platform] || 0) + count;
          relTotal += count;
          totalDownloads += count;
          const sizeBytes = Number(a.size || 0);
          return {
            id: a.id,
            name: a.name,
            platform: meta.platform,
            platformLabel: meta.label,
            fileType: meta.fileType,
            downloads: count,
            sizeBytes,
            sizeMB: sizeBytes ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB` : '',
            sizeMBNum: sizeBytes ? Number((sizeBytes / (1024 * 1024)).toFixed(2)) : 0,
            updatedAt: a.updated_at ? a.updated_at.split('T')[0] : '',
          };
        })
        .sort((a, b) => b.downloads - a.downloads);

      const publishedIso = rel.published_at || rel.created_at || '';
      const publishedDate = publishedIso ? publishedIso.split('T')[0] : '';

      return {
        id: rel.id,
        tag: rel.tag_name || rel.name || 'Unknown',
        name: rel.name || rel.tag_name || 'Release',
        publishedAt: publishedDate,
        publishedIso,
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

// ============================================================================
// Daily Snapshot History (Local Persistence + Backup Import/Export)
// ============================================================================

export function getDailySnapshots() {
  try {
    const raw = localStorage.getItem(SNAPSHOTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveDailySnapshots(map) {
  try {
    // Keep up to 730 days (~2 years) of daily snapshots
    const keys = Object.keys(map).sort();
    const trimmed = {};
    const slice = keys.length > 730 ? keys.slice(keys.length - 730) : keys;
    for (const k of slice) trimmed[k] = map[k];
    localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(trimmed));
    return trimmed;
  } catch {
    return map;
  }
}

export function recordDailySnapshot(stats) {
  if (!stats || typeof stats.totalDownloads !== 'number') return getDailySnapshots();
  const dateKey = formatLocalDateKey(new Date());
  const snapshots = getDailySnapshots();

  const byTag = {};
  const byTagPlatform = {};
  for (const rel of stats.releases || []) {
    byTag[rel.tag] = rel.totalDownloads || 0;
    byTagPlatform[rel.tag] = { ...emptyPlatformMap(), ...(rel.byPlatform || {}) };
  }

  snapshots[dateKey] = {
    date: dateKey,
    total: stats.totalDownloads || 0,
    byPlatform: { ...emptyPlatformMap(), ...(stats.platformTotals || {}) },
    byTag,
    byTagPlatform,
    releaseCount: stats.releaseCount || 0,
    updatedAt: new Date().toISOString(),
  };

  return saveDailySnapshots(snapshots);
}

export function exportSnapshotsJson() {
  return JSON.stringify(
    {
      schema: 'happygen-owner-download-snapshots-v1',
      exportedAt: new Date().toISOString(),
      snapshots: getDailySnapshots(),
    },
    null,
    2
  );
}

export function importSnapshotsJson(rawText) {
  const parsed = JSON.parse(rawText);
  const incoming = parsed?.snapshots && typeof parsed.snapshots === 'object' ? parsed.snapshots : parsed;
  if (!incoming || typeof incoming !== 'object') {
    throw new Error('Invalid snapshot backup file.');
  }
  const existing = getDailySnapshots();
  let importedCount = 0;
  for (const [dateKey, entry] of Object.entries(incoming)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry || typeof entry.total !== 'number') continue;
    existing[dateKey] = {
      date: dateKey,
      total: Number(entry.total || 0),
      byPlatform: { ...emptyPlatformMap(), ...(entry.byPlatform || {}) },
      byTag: entry.byTag || {},
      byTagPlatform: entry.byTagPlatform || {},
      releaseCount: Number(entry.releaseCount || 0),
      updatedAt: entry.updatedAt || new Date().toISOString(),
    };
    importedCount++;
  }
  if (importedCount === 0) {
    throw new Error('No valid daily snapshots found in file.');
  }
  return { snapshots: saveDailySnapshots(existing), importedCount };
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
 * Fetch real download counts across all GitHub Releases (with 5-minute cache,
 * rate-limit resilience, and automatic daily snapshot recording).
 */
export async function fetchOwnerDownloadStats({ forceRefresh = false } = {}) {
  const cached = readCache();
  if (!forceRefresh && cached?.stats && Date.now() - cached.ts < CACHE_TTL_MS) {
    recordDailySnapshot(cached.stats);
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
          recordDailySnapshot(cached.stats);
          return {
            ...cached.stats,
            fromCache: true,
            staleNotice: 'GitHub API hourly rate limit reached — showing your last cached numbers. Add a free read-only GitHub token for 5,000 req/hr.',
          };
        }
        throw new Error('GitHub API rate limit reached for this IP (60 req/hr unauthenticated). Add an optional GitHub token or try again shortly.');
      }

      throw new Error(`GitHub API returned ${res.status}${detail ? `: ${detail}` : ''}`);
    }

    const rawReleases = await res.json();
    const aggregated = aggregateReleases(rawReleases);
    writeCache(aggregated);
    recordDailySnapshot(aggregated);
    return { ...aggregated, fromCache: false };
  } catch (err) {
    if (cached?.stats) {
      recordDailySnapshot(cached.stats);
      return {
        ...cached.stats,
        fromCache: true,
        staleNotice: `Showing cached data (${err.message})`,
      };
    }
    throw err;
  }
}

// ============================================================================
// Timeframe & Multi-Dimensional Analytics Computation
// ============================================================================

function getSnapshotPlatformCounts(snap, versionFilter = 'all') {
  if (!snap) return emptyPlatformMap();
  if (versionFilter && versionFilter !== 'all') {
    const tagMap = snap.byTagPlatform?.[versionFilter];
    if (tagMap) return { ...emptyPlatformMap(), ...tagMap };
    const fallback = emptyPlatformMap();
    if (typeof snap.byTag?.[versionFilter] === 'number') {
      fallback.other = snap.byTag[versionFilter];
    }
    return fallback;
  }
  return { ...emptyPlatformMap(), ...(snap.byPlatform || {}) };
}

function filterPlatformCounts(counts, platformFilter = 'all') {
  const out = emptyPlatformMap();
  if (platformFilter && platformFilter !== 'all') {
    out[platformFilter] = Math.max(0, Number(counts?.[platformFilter] || 0));
  } else {
    for (const k of PLATFORM_KEYS) {
      out[k] = Math.max(0, Number(counts?.[k] || 0));
    }
  }
  const total = PLATFORM_KEYS.reduce((s, k) => s + out[k], 0);
  return { byPlatform: out, total };
}

function subtractPlatformMaps(curr, prev) {
  const delta = emptyPlatformMap();
  for (const k of PLATFORM_KEYS) {
    delta[k] = Math.max(0, Number(curr?.[k] || 0) - Number(prev?.[k] || 0));
  }
  return delta;
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
  return `${names[idx]} ${y}`;
}

function formatShortDayLabel(ymd) {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${names[idx]} ${parseInt(parts[2], 10)}`;
}

function daysBetweenDates(startDateStr, endDate = new Date()) {
  if (!startDateStr) return 1;
  const start = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 1;
  const diff = (endDate.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(1, Math.round(diff));
}

export function computeAnalyticsView(
  stats,
  snapshotsMap,
  {
    timeframe = 'daily', // 'daily' | 'monthly' | 'yearly' | 'all'
    range = '14d', // daily: '7d' | '14d' | '30d' | '90d' | 'all'; monthly: '6m' | '12m' | 'all'
    platformFilter = 'all',
    versionFilter = 'all',
    monthlyBasis = 'auto', // 'auto' | 'release' | 'tracked'
  } = {}
) {
  if (!stats) return null;

  const allReleases = stats.releases || [];
  const filteredReleasesRaw = versionFilter === 'all'
    ? allReleases
    : allReleases.filter((r) => r.tag === versionFilter);

  const now = new Date();
  const platformTotals = emptyPlatformMap();
  const fileTypeTotals = {};
  let filteredTotal = 0;

  const filteredReleases = filteredReleasesRaw.map((rel) => {
    const assets = (rel.assets || []).filter(
      (a) => platformFilter === 'all' || a.platform === platformFilter
    );
    const byPlatform = emptyPlatformMap();
    let relTotal = 0;
    for (const a of assets) {
      byPlatform[a.platform] = (byPlatform[a.platform] || 0) + a.downloads;
      platformTotals[a.platform] = (platformTotals[a.platform] || 0) + a.downloads;
      fileTypeTotals[a.fileType] = (fileTypeTotals[a.fileType] || 0) + a.downloads;
      relTotal += a.downloads;
      filteredTotal += a.downloads;
    }
    const daysLive = daysBetweenDates(rel.publishedAt, now);
    return {
      ...rel,
      filteredDownloads: relTotal,
      filteredByPlatform: byPlatform,
      filteredAssets: assets,
      daysLive,
      downloadsPerDay: Number((relTotal / daysLive).toFixed(2)),
    };
  });

  const filteredAssets = [];
  for (const rel of filteredReleases) {
    for (const a of rel.filteredAssets) {
      filteredAssets.push({
        ...a,
        releaseTag: rel.tag,
        releaseDate: rel.publishedAt || '',
        pctOfRelease: rel.filteredDownloads > 0 ? Number(((a.downloads / rel.filteredDownloads) * 100).toFixed(1)) : 0,
        pctOfTotal: filteredTotal > 0 ? Number(((a.downloads / filteredTotal) * 100).toFixed(1)) : 0,
      });
    }
  }
  filteredAssets.sort((a, b) => b.downloads - a.downloads);

  // Build sorted snapshot history
  const sortedDates = Object.keys(snapshotsMap || {}).sort();
  const trackedDaysCount = sortedDates.length;

  // Compute daily delta rows from snapshots
  const dailyRows = [];
  for (let i = 0; i < sortedDates.length; i++) {
    const dateKey = sortedDates[i];
    const currSnap = snapshotsMap[dateKey];
    const currCounts = getSnapshotPlatformCounts(currSnap, versionFilter);
    const isBaseline = i === 0;
    const rawDelta = isBaseline
      ? currCounts
      : subtractPlatformMaps(currCounts, getSnapshotPlatformCounts(snapshotsMap[sortedDates[i - 1]], versionFilter));
    const filtered = filterPlatformCounts(rawDelta, platformFilter);
    const cumulativeFiltered = filterPlatformCounts(currCounts, platformFilter);
    dailyRows.push({
      key: dateKey,
      label: dateKey,
      shortLabel: formatShortDayLabel(dateKey),
      total: isBaseline && sortedDates.length > 1 ? 0 : filtered.total,
      cumulativeTotal: cumulativeFiltered.total,
      byPlatform: isBaseline && sortedDates.length > 1 ? emptyPlatformMap() : filtered.byPlatform,
      cumulativeByPlatform: cumulativeFiltered.byPlatform,
      isBaseline,
    });
  }

  const todayKey = formatLocalDateKey(now);
  const todayRow = dailyRows.find((r) => r.key === todayKey);
  const todayDelta = todayRow && !todayRow.isBaseline ? todayRow.total : null;

  // Build release-grouped monthly & yearly maps
  const releaseByMonth = {};
  const releaseByYear = {};
  for (const rel of filteredReleases) {
    const ym = rel.publishedAt ? rel.publishedAt.slice(0, 7) : formatLocalDateKey(now).slice(0, 7);
    const yr = ym.slice(0, 4);
    if (!releaseByMonth[ym]) {
      releaseByMonth[ym] = {
        key: ym,
        label: formatMonthLabel(ym),
        shortLabel: formatMonthLabel(ym),
        total: 0,
        byPlatform: emptyPlatformMap(),
        releases: [],
      };
    }
    if (!releaseByYear[yr]) {
      releaseByYear[yr] = {
        key: yr,
        label: yr,
        shortLabel: yr,
        total: 0,
        byPlatform: emptyPlatformMap(),
        releases: [],
      };
    }
    releaseByMonth[ym].total += rel.filteredDownloads;
    releaseByYear[yr].total += rel.filteredDownloads;
    releaseByMonth[ym].releases.push(rel.tag);
    releaseByYear[yr].releases.push(rel.tag);
    for (const k of PLATFORM_KEYS) {
      releaseByMonth[ym].byPlatform[k] += rel.filteredByPlatform[k] || 0;
      releaseByYear[yr].byPlatform[k] += rel.filteredByPlatform[k] || 0;
    }
  }

  // Tracked monthly & yearly sums from snapshot deltas (when multi-month history exists)
  const trackedByMonth = {};
  const trackedByYear = {};
  for (const row of dailyRows) {
    if (row.isBaseline && dailyRows.length > 1) continue;
    const ym = row.key.slice(0, 7);
    const yr = row.key.slice(0, 4);
    if (!trackedByMonth[ym]) {
      trackedByMonth[ym] = {
        key: ym,
        label: formatMonthLabel(ym),
        shortLabel: formatMonthLabel(ym),
        total: 0,
        byPlatform: emptyPlatformMap(),
        daysTracked: 0,
      };
    }
    if (!trackedByYear[yr]) {
      trackedByYear[yr] = {
        key: yr,
        label: yr,
        shortLabel: yr,
        total: 0,
        byPlatform: emptyPlatformMap(),
        daysTracked: 0,
      };
    }
    trackedByMonth[ym].total += row.total;
    trackedByYear[yr].total += row.total;
    trackedByMonth[ym].daysTracked += 1;
    trackedByYear[yr].daysTracked += 1;
    for (const k of PLATFORM_KEYS) {
      trackedByMonth[ym].byPlatform[k] += row.byPlatform[k] || 0;
      trackedByYear[yr].byPlatform[k] += row.byPlatform[k] || 0;
    }
  }

  const trackedMonthsCount = Object.keys(trackedByMonth).length;
  const effectiveMonthlyBasis =
    monthlyBasis === 'auto'
      ? trackedMonthsCount >= 2 ? 'tracked' : 'release'
      : monthlyBasis;

  let buckets = [];
  let seriesModeLabel = '';
  let seriesSubtitle = '';

  if (timeframe === 'daily') {
    const limitMap = { '7d': 7, '14d': 14, '30d': 30, '90d': 90, all: 9999 };
    const maxDays = limitMap[range] || 14;
    if (dailyRows.length >= 2) {
      // Show true tracked daily increments (excluding baseline day 0)
      const incremental = dailyRows.filter((r) => !r.isBaseline);
      buckets = incremental.slice(-maxDays);
      seriesModeLabel = 'Tracked Daily Downloads';
      seriesSubtitle = `Showing daily increments across ${incremental.length} tracked day${incremental.length === 1 ? '' : 's'} (since ${sortedDates[0]})`;
    } else {
      // Day 1 baseline: plot each release's daily velocity & cumulative total alongside today's snapshot
      const sortedRels = [...filteredReleases].reverse();
      buckets = sortedRels.map((rel) => ({
        key: rel.publishedAt || rel.tag,
        label: `${rel.tag} (${rel.publishedAt || 'Release'})`,
        shortLabel: rel.tag,
        total: rel.filteredDownloads,
        byPlatform: rel.filteredByPlatform,
        velocityPerDay: rel.downloadsPerDay,
        daysLive: rel.daysLive,
        isBaseline: true,
      }));
      seriesModeLabel = 'Baseline Snapshot & Release Pace';
      seriesSubtitle = `Daily delta tracking started ${sortedDates[0] || todayKey}. Refresh on future days to build true day-by-day bars.`;
    }
  } else if (timeframe === 'monthly') {
    const srcMap = effectiveMonthlyBasis === 'tracked' ? trackedByMonth : releaseByMonth;
    const sortedMonths = Object.keys(srcMap).sort().map((k) => srcMap[k]);
    const limitMap = { '6m': 6, '12m': 12, all: 9999 };
    const maxMonths = limitMap[range] || 12;
    buckets = sortedMonths.slice(-maxMonths);
    seriesModeLabel =
      effectiveMonthlyBasis === 'tracked'
        ? 'Monthly Downloads (Tracked Growth)'
        : 'Monthly Downloads (By Release Month)';
    seriesSubtitle =
      effectiveMonthlyBasis === 'tracked'
        ? `Aggregated from daily snapshots across ${sortedMonths.length} month(s)`
        : `Downloads grouped by each release's publish month across ${sortedMonths.length} month(s)`;
  } else if (timeframe === 'yearly') {
    const useTrackedYear = effectiveMonthlyBasis === 'tracked' && Object.keys(trackedByYear).length >= 2;
    const srcMap = useTrackedYear ? trackedByYear : releaseByYear;
    buckets = Object.keys(srcMap).sort().map((k) => srcMap[k]);
    seriesModeLabel = useTrackedYear ? 'Yearly Downloads (Tracked)' : 'Yearly Downloads (By Release Year)';
    seriesSubtitle = `Annual rollup across ${buckets.length} year${buckets.length === 1 ? '' : 's'}`;
  } else {
    // All-time: chronological release bars
    buckets = [...filteredReleases].reverse().map((rel) => ({
      key: rel.tag,
      label: `${rel.tag} (${rel.publishedAt || ''})`,
      shortLabel: rel.tag,
      total: rel.filteredDownloads,
      byPlatform: rel.filteredByPlatform,
      velocityPerDay: rel.downloadsPerDay,
      daysLive: rel.daysLive,
    }));
    seriesModeLabel = 'All-Time Downloads by Release';
    seriesSubtitle = `Cumulative downloads across ${filteredReleases.length} release${filteredReleases.length === 1 ? '' : 's'}`;
  }

  // Overall velocity (avg downloads/day since earliest release in filter)
  const oldestPublished = filteredReleases
    .map((r) => r.publishedAt)
    .filter(Boolean)
    .sort()[0];
  const totalDaysSpan = daysBetweenDates(oldestPublished, now);
  const avgPerDay = Number((filteredTotal / totalDaysSpan).toFixed(2));

  // Period sum (useful when viewing tracked daily increments)
  const periodTotal = buckets.reduce((sum, b) => sum + (b.total || 0), 0);
  const peakBucket = buckets.length > 0
    ? [...buckets].sort((a, b) => (b.total || 0) - (a.total || 0))[0]
    : null;

  const topPlatformKey = [...PLATFORM_KEYS]
    .filter((k) => k !== 'other' || platformTotals.other > 0)
    .sort((a, b) => (platformTotals[b] || 0) - (platformTotals[a] || 0))[0] || null;

  const topRelease = filteredReleases.length > 0
    ? [...filteredReleases].sort((a, b) => b.filteredDownloads - a.filteredDownloads)[0]
    : null;

  const topAsset = filteredAssets[0] || null;

  const fileTypes = Object.entries(fileTypeTotals)
    .map(([fileType, downloads]) => ({
      fileType,
      downloads,
      pct: filteredTotal > 0 ? Number(((downloads / filteredTotal) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.downloads - a.downloads);

  return {
    timeframe,
    range,
    platformFilter,
    versionFilter,
    effectiveMonthlyBasis,
    trackedDaysCount,
    trackedMonthsCount,
    firstTrackedDate: sortedDates[0] || todayKey,
    allTimeTotal: stats.totalDownloads || 0,
    filteredTotal,
    periodTotal,
    shareOfAllTime: stats.totalDownloads > 0 ? Number(((filteredTotal / stats.totalDownloads) * 100).toFixed(1)) : 0,
    todayDelta,
    avgPerDay,
    totalDaysSpan,
    peakBucket,
    topPlatformKey,
    topPlatformCount: topPlatformKey ? platformTotals[topPlatformKey] || 0 : 0,
    topPlatformPct:
      topPlatformKey && filteredTotal > 0
        ? Math.round(((platformTotals[topPlatformKey] || 0) / filteredTotal) * 100)
        : 0,
    topRelease,
    topAsset,
    platformTotals,
    fileTypes,
    buckets,
    seriesModeLabel,
    seriesSubtitle,
    filteredReleases,
    filteredAssets,
    allReleases,
    fetchedAt: stats.fetchedAt,
  };
}

// ============================================================================
// Customizable Data Export Engine (CSV / JSON / Markdown)
// ============================================================================

function csvEscape(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getAssetColumnValue(asset, colKey) {
  switch (colKey) {
    case 'version': return asset.releaseTag;
    case 'releaseDate': return asset.releaseDate;
    case 'assetName': return asset.name;
    case 'platform': return asset.platformLabel;
    case 'fileType': return asset.fileType;
    case 'sizeMB': return asset.sizeMBNum || '';
    case 'downloads': return asset.downloads;
    case 'pctOfRelease': return `${asset.pctOfRelease}%`;
    case 'pctOfTotal': return `${asset.pctOfTotal}%`;
    default: return '';
  }
}

export function buildExportContent(analytics, options = {}) {
  const {
    format = 'csv', // 'csv' | 'json' | 'markdown'
    includeSummary = true,
    includeTimeline = true,
    includePlatforms = true,
    includeVersions = true,
    includeAssets = true,
    selectedAssetColumns = EXPORT_ASSET_COLUMNS.map((c) => c.key),
  } = options;

  const cols = EXPORT_ASSET_COLUMNS.filter((c) => selectedAssetColumns.includes(c.key));
  const activeCols = cols.length > 0 ? cols : EXPORT_ASSET_COLUMNS;
  const stamp = formatLocalDateKey(new Date());

  if (format === 'json') {
    const out = {
      exportedAt: new Date().toISOString(),
      filters: {
        timeframe: analytics.timeframe,
        range: analytics.range,
        platform: analytics.platformFilter,
        version: analytics.versionFilter,
      },
    };
    if (includeSummary) {
      out.summary = {
        totalDownloadsInView: analytics.filteredTotal,
        allTimeTotalDownloads: analytics.allTimeTotal,
        averageDownloadsPerDay: analytics.avgPerDay,
        todayDelta: analytics.todayDelta,
        trackedDays: analytics.trackedDaysCount,
        topPlatform: analytics.topPlatformKey,
        topRelease: analytics.topRelease?.tag || null,
        topAsset: analytics.topAsset?.name || null,
      };
    }
    if (includeTimeline) {
      out.timeline = {
        mode: analytics.seriesModeLabel,
        buckets: analytics.buckets.map((b) => ({
          period: b.key,
          label: b.label,
          total: b.total,
          byPlatform: b.byPlatform,
        })),
      };
    }
    if (includePlatforms) {
      out.platforms = PLATFORM_KEYS.map((k) => ({
        platform: k,
        downloads: analytics.platformTotals[k] || 0,
        sharePct: analytics.filteredTotal > 0 ? Number((((analytics.platformTotals[k] || 0) / analytics.filteredTotal) * 100).toFixed(1)) : 0,
      }));
      out.fileTypes = analytics.fileTypes;
    }
    if (includeVersions) {
      out.versions = analytics.filteredReleases.map((r) => ({
        tag: r.tag,
        publishedAt: r.publishedAt,
        daysLive: r.daysLive,
        downloads: r.filteredDownloads,
        downloadsPerDay: r.downloadsPerDay,
        byPlatform: r.filteredByPlatform,
      }));
    }
    if (includeAssets) {
      out.assets = analytics.filteredAssets.map((a) => {
        const row = {};
        for (const c of activeCols) row[c.key] = getAssetColumnValue(a, c.key);
        return row;
      });
    }
    return {
      content: JSON.stringify(out, null, 2),
      filename: `happygen-analytics-${analytics.timeframe}-${stamp}.json`,
      mimeType: 'application/json;charset=utf-8',
    };
  }

  if (format === 'markdown') {
    const lines = [];
    lines.push(`# HappyGen Studio — Download Analytics Report`);
    lines.push(`- **Generated:** ${new Date().toLocaleString()}`);
    lines.push(`- **Timeframe:** ${analytics.timeframe.toUpperCase()} | **Platform:** ${analytics.platformFilter} | **Version:** ${analytics.versionFilter}`);
    lines.push('');

    if (includeSummary) {
      lines.push('## Summary');
      lines.push(`| Metric | Value |`);
      lines.push(`| --- | --- |`);
      lines.push(`| Downloads (Filtered View) | ${analytics.filteredTotal.toLocaleString()} |`);
      lines.push(`| All-Time Downloads | ${analytics.allTimeTotal.toLocaleString()} |`);
      lines.push(`| Average Velocity | ${analytics.avgPerDay} / day |`);
      if (analytics.todayDelta !== null) lines.push(`| Today's Growth | +${analytics.todayDelta} |`);
      lines.push(`| Top Platform | ${analytics.topPlatformKey || '—'} (${analytics.topPlatformCount.toLocaleString()}) |`);
      lines.push(`| Top Release | ${analytics.topRelease?.tag || '—'} (${(analytics.topRelease?.filteredDownloads || 0).toLocaleString()}) |`);
      lines.push('');
    }

    if (includeTimeline && analytics.buckets.length > 0) {
      lines.push(`## Timeline (${analytics.seriesModeLabel})`);
      lines.push('| Period | Total | Windows | Android | macOS | iOS |');
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
      for (const b of analytics.buckets) {
        lines.push(`| ${b.label} | ${b.total} | ${b.byPlatform.windows || 0} | ${b.byPlatform.android || 0} | ${b.byPlatform.macos || 0} | ${b.byPlatform.ios || 0} |`);
      }
      lines.push('');
    }

    if (includePlatforms) {
      lines.push('## Platform Breakdown');
      lines.push('| Platform | Downloads | Share |');
      lines.push('| --- | ---: | ---: |');
      for (const k of PLATFORM_KEYS) {
        const val = analytics.platformTotals[k] || 0;
        if (k === 'other' && val === 0) continue;
        const pct = analytics.filteredTotal > 0 ? ((val / analytics.filteredTotal) * 100).toFixed(1) : '0.0';
        lines.push(`| ${k} | ${val.toLocaleString()} | ${pct}% |`);
      }
      lines.push('');
    }

    if (includeVersions && analytics.filteredReleases.length > 0) {
      lines.push('## Per-Version Breakdown');
      lines.push('| Version | Published | Days Live | Downloads | Avg/Day | Win | Android | macOS | iOS |');
      lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
      for (const r of analytics.filteredReleases) {
        lines.push(`| ${r.tag} | ${r.publishedAt || '—'} | ${r.daysLive} | ${r.filteredDownloads} | ${r.downloadsPerDay} | ${r.filteredByPlatform.windows || 0} | ${r.filteredByPlatform.android || 0} | ${r.filteredByPlatform.macos || 0} | ${r.filteredByPlatform.ios || 0} |`);
      }
      lines.push('');
    }

    if (includeAssets && analytics.filteredAssets.length > 0) {
      lines.push('## Asset Details');
      lines.push(`| ${activeCols.map((c) => c.label).join(' | ')} |`);
      lines.push(`| ${activeCols.map(() => '---').join(' | ')} |`);
      for (const a of analytics.filteredAssets) {
        lines.push(`| ${activeCols.map((c) => getAssetColumnValue(a, c.key)).join(' | ')} |`);
      }
      lines.push('');
    }

    return {
      content: lines.join('\n'),
      filename: `happygen-analytics-${analytics.timeframe}-${stamp}.md`,
      mimeType: 'text/markdown;charset=utf-8',
    };
  }

  // Default: CSV (Excel / Google Sheets compatible with UTF-8 BOM)
  const sections = [];
  const pushRow = (arr) => sections.push(arr.map(csvEscape).join(','));

  if (includeSummary) {
    pushRow(['=== SUMMARY ===']);
    pushRow(['Metric', 'Value']);
    pushRow(['Exported At', new Date().toISOString()]);
    pushRow(['Timeframe', analytics.timeframe]);
    pushRow(['Platform Filter', analytics.platformFilter]);
    pushRow(['Version Filter', analytics.versionFilter]);
    pushRow(['Downloads (Filtered View)', analytics.filteredTotal]);
    pushRow(['All-Time Downloads', analytics.allTimeTotal]);
    pushRow(['Average Downloads / Day', analytics.avgPerDay]);
    if (analytics.todayDelta !== null) pushRow(['Today Delta', analytics.todayDelta]);
    pushRow(['Top Platform', analytics.topPlatformKey || '']);
    pushRow(['Top Release', analytics.topRelease?.tag || '']);
    sections.push('');
  }

  if (includeTimeline && analytics.buckets.length > 0) {
    pushRow([`=== TIMELINE (${analytics.seriesModeLabel}) ===`]);
    pushRow(['Period', 'Label', 'Total', 'Windows', 'Android', 'macOS', 'iOS', 'Other']);
    for (const b of analytics.buckets) {
      pushRow([
        b.key,
        b.label,
        b.total,
        b.byPlatform.windows || 0,
        b.byPlatform.android || 0,
        b.byPlatform.macos || 0,
        b.byPlatform.ios || 0,
        b.byPlatform.other || 0,
      ]);
    }
    sections.push('');
  }

  if (includePlatforms) {
    pushRow(['=== PLATFORMS ===']);
    pushRow(['Platform', 'Downloads', 'Share (%)']);
    for (const k of PLATFORM_KEYS) {
      const val = analytics.platformTotals[k] || 0;
      if (k === 'other' && val === 0) continue;
      const pct = analytics.filteredTotal > 0 ? ((val / analytics.filteredTotal) * 100).toFixed(1) : '0.0';
      pushRow([k, val, pct]);
    }
    sections.push('');
  }

  if (includeVersions && analytics.filteredReleases.length > 0) {
    pushRow(['=== VERSIONS ===']);
    pushRow(['Version', 'Release Date', 'Days Live', 'Downloads', 'Avg/Day', 'Windows', 'Android', 'macOS', 'iOS', 'Other']);
    for (const r of analytics.filteredReleases) {
      pushRow([
        r.tag,
        r.publishedAt || '',
        r.daysLive,
        r.filteredDownloads,
        r.downloadsPerDay,
        r.filteredByPlatform.windows || 0,
        r.filteredByPlatform.android || 0,
        r.filteredByPlatform.macos || 0,
        r.filteredByPlatform.ios || 0,
        r.filteredByPlatform.other || 0,
      ]);
    }
    sections.push('');
  }

  if (includeAssets && analytics.filteredAssets.length > 0) {
    pushRow(['=== ASSETS ===']);
    pushRow(activeCols.map((c) => c.label));
    for (const a of analytics.filteredAssets) {
      pushRow(activeCols.map((c) => getAssetColumnValue(a, c.key)));
    }
    sections.push('');
  }

  return {
    content: '\uFEFF' + sections.join('\r\n'),
    filename: `happygen-analytics-${analytics.timeframe}-${stamp}.csv`,
    mimeType: 'text/csv;charset=utf-8',
  };
}

export function triggerFileDownload(content, filename, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
