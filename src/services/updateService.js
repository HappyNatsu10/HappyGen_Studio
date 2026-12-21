/**
 * updateService.js
 * Real in-app update checker, package downloader, and installer for HappyGen Studio
 */

import { App as CapacitorApp } from '@capacitor/app';
import { Filesystem, Directory } from '@capacitor/filesystem';

export const DEFAULT_APP_VERSION = "2.1.1";
const INSTALLED_VERSION_KEY = "happygen_installed_version";
const RECENT_UPDATE_KEY = "happygen_recent_update";
const LAST_CHECK_KEY = "happygen_last_update_check";
const GITHUB_RELEASES_API = "https://api.github.com/repos/HappyNatsu10/HappyGen_Studio/releases/latest";
const PUBLIC_MANIFEST_URL = "https://happygenstudio.online/version.json";
const RAW_MANIFEST_URL = "https://raw.githubusercontent.com/HappyNatsu10/HappyGen_Studio/main/version.json";

/**
 * Compare two semver strings (e.g. "2.1.0" vs "2.0.0")
 * Returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
 */
export function compareVersions(v1, v2) {
  const p1 = (v1 || "").replace(/^v/, "").split(".").map(n => parseInt(n, 10) || 0);
  const p2 = (v2 || "").replace(/^v/, "").split(".").map(n => parseInt(n, 10) || 0);
  const maxLen = Math.max(p1.length, p2.length);

  for (let i = 0; i < maxLen; i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

/**
 * Detect current runtime platform so update checks choose the right installer
 */
export function detectUpdatePlatform() {
  if (typeof window === 'undefined') return 'web';

  try {
    if (window.Capacitor && typeof window.Capacitor.getPlatform === 'function') {
      const capPlatform = window.Capacitor.getPlatform();
      if (capPlatform === 'android' || capPlatform === 'ios') {
        return capPlatform;
      }
    }
  } catch {}

  const ua = (window.navigator?.userAgent || '').toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'ios';
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('win')) return 'windows';
  return 'web';
}

/**
 * Pick the best GitHub Release asset for the user's current platform
 */
function selectAssetForPlatform(assets = [], platform = detectUpdatePlatform()) {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  const findExt = (ext) => assets.find(a => (a?.name || '').toLowerCase().endsWith(ext));

  if (platform === 'windows') {
    return findExt('.exe') || findExt('-win.zip') || assets[0];
  }
  if (platform === 'macos') {
    return findExt('.dmg') || findExt('-mac.zip') || assets[0];
  }
  if (platform === 'ios') {
    return findExt('.ipa') || findExt('-app.zip') || assets[0];
  }
  if (platform === 'android') {
    return findExt('.apk') || assets[0];
  }
  return findExt('.exe') || findExt('.dmg') || findExt('.apk') || assets[0];
}

/**
 * Enrich a version.json manifest with platform-specific download URL, size, and filename
 */
function resolvePlatformManifest(manifest, platform = detectUpdatePlatform()) {
  if (!manifest) return null;
  const downloads = manifest.downloads || {};
  const platformEntry = downloads[platform] || downloads.windows || downloads.android || null;

  const downloadUrl = platformEntry?.url || manifest.downloadUrl || "https://github.com/HappyNatsu10/HappyGen_Studio/releases/latest";
  const downloadSize = platformEntry?.size || manifest.downloadSize || "Latest";
  const fileName = platformEntry?.filename || extractFileNameFromUrl(downloadUrl, manifest.version, platform);

  return {
    ...manifest,
    platform,
    downloadUrl,
    downloadSize,
    fileName
  };
}

function extractFileNameFromUrl(url, version = "update", platform = detectUpdatePlatform()) {
  try {
    const cleanPath = (url || "").split("?")[0];
    const lastSegment = cleanPath.split("/").filter(Boolean).pop();
    if (lastSegment && lastSegment.includes(".")) {
      return decodeURIComponent(lastSegment);
    }
  } catch {}

  const ver = (version || "update").replace(/^v/, "");
  if (platform === 'windows') return `HappyGen-Studio-Setup-v${ver}.exe`;
  if (platform === 'macos') return `HappyGen.Studio-${ver}-arm64.dmg`;
  if (platform === 'ios') return `HappyGen-Studio-iOS-v${ver}.ipa`;
  return `HappyGen-Studio-v${ver}.apk`;
}

/**
 * Strip lightweight markdown syntax for clean in-app changelog cards
 */
function cleanMarkdownLine(text) {
  return (text || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Get current installed app version dynamically from native app info or local storage
 */
export async function getCurrentVersion() {
  try {
    if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform()) {
      const info = await CapacitorApp.getInfo();
      if (info && info.version) {
        return compareVersions(info.version, DEFAULT_APP_VERSION) >= 0
          ? info.version
          : DEFAULT_APP_VERSION;
      }
    }
  } catch (err) {
    console.warn("Could not query native CapacitorApp version:", err);
  }

  // Always trust the actual running binary version (DEFAULT_APP_VERSION) on Desktop/Web
  // so downloading an installer without running it never falsely inflates the installed version.
  try {
    localStorage.setItem(INSTALLED_VERSION_KEY, DEFAULT_APP_VERSION);
  } catch {}
  return DEFAULT_APP_VERSION;
}

/**
 * Persist current installed app version
 */
export function setCurrentVersion(version) {
  try {
    localStorage.setItem(INSTALLED_VERSION_KEY, version);
  } catch (err) {
    console.error("Failed to persist version:", err);
  }
}

/**
 * Get last checked timestamp
 */
export function getLastCheckedTime() {
  try {
    return localStorage.getItem(LAST_CHECK_KEY) || null;
  } catch {
    return null;
  }
}

/**
 * Parse markdown release body into structured What's New tabs (summary, highlights, features, fixes)
 */
function parseReleaseNotes(body) {
  if (!body || typeof body !== 'string') {
    return {
      summary: "Explore the newest features, performance improvements, and bug fixes in this release.",
      highlights: ["New features, performance upgrades, and stability improvements."],
      features: ["Performance improvements and workflow refinements."],
      fixes: ["General bug fixes and stability improvements."],
      sections: []
    };
  }

  const lines = body.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const sections = [];
  let currentSection = null;
  let summaryLine = "";

  for (const line of lines) {
    // Match markdown headings (## / ###) OR bold standalone headings (**✨ Highlights:**)
    const isHashHeading = /^#{1,4}\s+/.test(line);
    const isBoldHeading = /^\*\*[^*]+:?\*\*:?$/.test(line);

    if (isHashHeading || isBoldHeading) {
      const title = cleanMarkdownLine(line.replace(/^#{1,4}\s+/, '').replace(/:$/, ''));
      if (currentSection && currentSection.items.length > 0) {
        sections.push(currentSection);
      }
      currentSection = { title, items: [] };
      continue;
    }

    if (line.startsWith('-') || line.startsWith('*')) {
      const cleanItem = cleanMarkdownLine(line.replace(/^[-*]\s+/, ''));
      if (cleanItem.length > 3) {
        if (!currentSection) {
          currentSection = { title: "Highlights", items: [] };
        }
        currentSection.items.push(cleanItem);
      }
      continue;
    }

    // Capture first descriptive paragraph line as summary
    if (!summaryLine && !line.startsWith('>') && !line.startsWith('![')) {
      const cleaned = cleanMarkdownLine(line);
      if (cleaned.length > 15 && !/^welcome to /i.test(cleaned)) {
        summaryLine = cleaned;
      } else if (!summaryLine && cleaned.length > 15) {
        summaryLine = cleaned;
      }
    }
  }

  if (currentSection && currentSection.items.length > 0) {
    sections.push(currentSection);
  }

  // Exclude download package lists from the changelog cards
  const changelogSections = sections.filter(
    s => !/download|package|installer|asset|full changelog/i.test(s.title)
  );

  const highlightSections = changelogSections.filter(s => /highlight/i.test(s.title));
  const fixSections = changelogSections.filter(s => /fix|bug|resolved|stability/i.test(s.title));
  const featureSections = changelogSections.filter(
    s => !/highlight/i.test(s.title) && !/fix|bug|resolved|stability/i.test(s.title)
  );

  const highlights = highlightSections.flatMap(s => s.items);
  const features = featureSections.flatMap(s => s.items);
  const fixes = fixSections.flatMap(s => s.items);

  const allItems = changelogSections.flatMap(s => s.items);
  const finalHighlights = highlights.length > 0 ? highlights : allItems.slice(0, 5);
  const finalFeatures = features.length > 0 ? features : finalHighlights.slice(0, 4);
  const finalFixes = fixes.length > 0 ? fixes : ["General stability improvements and optimizations."];

  return {
    summary: summaryLine || finalHighlights[0] || "New version with performance improvements and bug fixes.",
    highlights: finalHighlights.length > 0 ? finalHighlights : ["General improvements and fixes"],
    features: finalFeatures,
    fixes: finalFixes,
    sections: changelogSections
  };
}

/**
 * Check for actual updates against GitHub Releases API and official hosted manifests
 */
export async function checkForUpdates() {
  const currentVersion = await getCurrentVersion();
  const platform = detectUpdatePlatform();
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  try {
    localStorage.setItem(LAST_CHECK_KEY, timestamp);
  } catch {}

  let remoteRelease = null;

  // 1. Check GitHub Releases API for latest official release
  try {
    const ghRes = await fetch(GITHUB_RELEASES_API, {
      headers: { "Accept": "application/vnd.github.v3+json" },
      cache: "no-cache"
    });
    if (ghRes.ok) {
      const release = await ghRes.json();
      if (release && release.tag_name) {
        const asset = selectAssetForPlatform(release.assets || [], platform);
        const rawVersion = release.tag_name.replace(/^v/, '');
        const downloadUrl = asset?.browser_download_url || release.html_url || "https://github.com/HappyNatsu10/HappyGen_Studio/releases/latest";
        remoteRelease = {
          version: rawVersion,
          platform,
          releaseName: release.name || `HappyGen Studio v${rawVersion}`,
          releaseDate: release.published_at ? release.published_at.split("T")[0] : new Date().toISOString().split("T")[0],
          downloadUrl,
          fileName: asset?.name || extractFileNameFromUrl(downloadUrl, rawVersion, platform),
          downloadSize: asset?.size ? `${(asset.size / (1024 * 1024)).toFixed(1)} MB` : "Latest",
          releasePageUrl: release.html_url || "https://github.com/HappyNatsu10/HappyGen_Studio/releases/latest",
          whatsNew: parseReleaseNotes(release.body)
        };
      }
    }
  } catch (ghErr) {
    console.warn("GitHub Release endpoint check notice:", ghErr);
  }

  // 2. Check official public version manifest on happygenstudio.online (no GitHub rate limits)
  if (!remoteRelease) {
    try {
      const publicRes = await fetch(PUBLIC_MANIFEST_URL, { cache: "no-cache" });
      if (publicRes.ok) {
        const manifest = await publicRes.json();
        remoteRelease = resolvePlatformManifest(manifest, platform);
      }
    } catch (pubErr) {
      console.warn("Public version.json check notice:", pubErr);
    }
  }

  // 3. Check remote repository version manifest on GitHub raw
  if (!remoteRelease) {
    try {
      const rawRes = await fetch(RAW_MANIFEST_URL, { cache: "no-cache" });
      if (rawRes.ok) {
        const manifest = await rawRes.json();
        remoteRelease = resolvePlatformManifest(manifest, platform);
      }
    } catch (rawErr) {
      console.warn("Remote raw version.json notice:", rawErr);
    }
  }

  // 4. Fallback to bundled version manifest
  if (!remoteRelease) {
    try {
      const localRes = await fetch("/version.json", { cache: "no-cache" });
      if (localRes.ok) {
        const manifest = await localRes.json();
        remoteRelease = resolvePlatformManifest(manifest, platform);
      }
    } catch (localErr) {
      console.warn("Hosted version.json notice:", localErr);
    }
  }

  // If no remote releases found anywhere, report up to date with current version
  if (!remoteRelease) {
    return {
      updateAvailable: false,
      currentVersion,
      latestVersion: currentVersion,
      release: null
    };
  }

  const isNewer = compareVersions(remoteRelease.version, currentVersion) > 0;

  return {
    updateAvailable: isNewer,
    currentVersion,
    latestVersion: remoteRelease.version,
    release: remoteRelease
  };
}

/**
 * Execute in-app update download & installation tailored to the current OS.
 * - On Electron Desktop: streams the installer to Downloads with live progress and launches it natively.
 * - On Android / Web: downloads the package and opens the installer/download cleanly.
 */
export async function installUpdate(updateInfo, onProgress) {
  const platform = updateInfo.platform || detectUpdatePlatform();
  const downloadUrl = updateInfo.downloadUrl || "https://github.com/HappyNatsu10/HappyGen_Studio/releases/latest";
  const fileName = updateInfo.fileName || extractFileNameFromUrl(downloadUrl, updateInfo.version, platform);
  const isNative = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform();
  const hasElectronUpdater = typeof window !== 'undefined' && typeof window.electronAPI?.downloadAndInstallUpdate === 'function';

  // Persist pending "What's New" notice — only shown AFTER the user actually installs & opens the new version!
  const recordPendingWhatsNew = () => {
    try {
      localStorage.setItem(RECENT_UPDATE_KEY, JSON.stringify({
        version: updateInfo.version,
        releaseName: updateInfo.releaseName,
        releaseDate: updateInfo.releaseDate,
        downloadSize: updateInfo.downloadSize,
        whatsNew: updateInfo.whatsNew,
        downloadedAt: new Date().toISOString()
      }));
    } catch (err) {
      console.error("Could not record pending update notice:", err);
    }
  };

  // 1. Native Electron Desktop Path: real streaming download + automatic installer launch
  if (hasElectronUpdater) {
    let unsubProgress = null;
    try {
      if (onProgress) onProgress(5, "Connecting to GitHub Releases...");
      if (typeof window.electronAPI.onUpdateProgress === 'function') {
        unsubProgress = window.electronAPI.onUpdateProgress(({ percent, statusText }) => {
          if (onProgress) onProgress(percent, statusText);
        });
      }

      const res = await window.electronAPI.downloadAndInstallUpdate({
        url: downloadUrl,
        fileName,
        autoQuit: true,
      });

      recordPendingWhatsNew();
      return {
        success: true,
        version: updateInfo.version,
        fileName: res?.fileName || fileName,
        filePath: res?.filePath || null,
        launched: Boolean(res?.launched),
        willQuit: Boolean(res?.willQuit),
        platform,
      };
    } catch (electronErr) {
      console.warn("Electron native updater failed, falling back to browser download:", electronErr);
    } finally {
      if (typeof unsubProgress === 'function') {
        try { unsubProgress(); } catch {}
      }
    }
  }

  if (onProgress) onProgress(8, "Connecting to download server...");

  let blob = null;
  let openedExternal = false;
  let launched = false;

  // On Desktop / Web without Electron IPC, cross-origin GitHub release redirects block fetch() via CORS —
  // trigger direct browser download immediately so it never hangs or double-opens tabs.
  const isCrossOriginExternal = typeof window !== 'undefined'
    && /^https?:\/\//i.test(downloadUrl)
    && !downloadUrl.startsWith(window.location.origin);

  if (!isNative && isCrossOriginExternal) {
    if (onProgress) onProgress(45, `Starting ${fileName} download...`);
    await new Promise(res => setTimeout(res, 250));
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = fileName;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
    }, 500);
    openedExternal = true;
    if (onProgress) onProgress(95, `Installer download started (${fileName})`);
    await new Promise(res => setTimeout(res, 300));
  } else {
    // Native Android or same-origin package: stream bytes with real progress
    try {
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status}`);
      }

      const contentLengthHeader = response.headers.get("content-length");
      const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 55000000;

      if (response.body && response.body.getReader) {
        const reader = response.body.getReader();
        let loadedBytes = 0;
        const chunks = [];

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          loadedBytes += value.length;

          const percent = Math.min(Math.round((loadedBytes / totalBytes) * 90), 90);
          const mbLoaded = (loadedBytes / (1024 * 1024)).toFixed(1);
          const mbTotal = (totalBytes / (1024 * 1024)).toFixed(1);

          if (onProgress) {
            onProgress(percent, `Downloading: ${mbLoaded} MB / ${mbTotal} MB (${percent}%)`);
          }
        }

        const mimeType = fileName.endsWith(".apk")
          ? "application/vnd.android.package-archive"
          : "application/octet-stream";
        blob = new Blob(chunks, { type: mimeType });
      } else {
        if (onProgress) onProgress(50, "Downloading package binary...");
        blob = await response.blob();
      }
    } catch (downloadErr) {
      console.warn("Direct fetch streaming unavailable, opening system download:", downloadErr);
      if (typeof window !== 'undefined') {
        window.open(downloadUrl, isNative ? '_system' : '_blank');
        openedExternal = true;
      }
    }
  }

  if (onProgress) onProgress(92, "Preparing installer package...");
  await new Promise(res => setTimeout(res, 350));

  if (isNative && platform === 'android' && blob) {
    try {
      if (onProgress) onProgress(96, "Saving package to device storage...");

      const reader = new FileReader();
      const base64Data = await new Promise((resolve, reject) => {
        reader.onloadend = () => {
          const base64 = (reader.result || "").toString().split(',')[1];
          resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const writeResult = await Filesystem.writeFile({
        path: fileName.endsWith(".apk") ? fileName : "HappyGen_Studio_Update.apk",
        data: base64Data,
        directory: Directory.Cache
      });

      if (onProgress) onProgress(99, "Launching Android Package Installer...");

      if (writeResult && writeResult.uri) {
        window.open(writeResult.uri, '_system');
        launched = true;
      } else {
        window.open(downloadUrl, '_system');
      }
    } catch (fsErr) {
      console.warn("Capacitor Filesystem write error, falling back to system browser download:", fsErr);
      window.open(downloadUrl, '_system');
    }
  } else if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  } else if (!openedExternal && typeof window !== 'undefined') {
    window.open(downloadUrl, isNative ? '_system' : '_blank');
  }

  if (onProgress) onProgress(100, "Installer ready!");
  recordPendingWhatsNew();

  return {
    success: true,
    version: updateInfo.version,
    fileName,
    filePath: null,
    launched,
    willQuit: false,
    platform,
  };
}

/**
 * Check if the app was ACTUALLY upgraded to the pending version and has "What's New" to display.
 * Returns null if the user downloaded an installer earlier but hasn't installed/opened the new version yet.
 */
export async function getRecentUpdateNotice() {
  try {
    const raw = localStorage.getItem(RECENT_UPDATE_KEY);
    if (!raw) return null;
    const notice = JSON.parse(raw);
    if (!notice || !notice.version) return null;
    const actualVersion = await getCurrentVersion();
    if (compareVersions(actualVersion, notice.version) >= 0) {
      return notice;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Clear the post-install "What's New" flag
 */
export function clearRecentUpdateNotice() {
  try {
    localStorage.removeItem(RECENT_UPDATE_KEY);
  } catch {}
}
