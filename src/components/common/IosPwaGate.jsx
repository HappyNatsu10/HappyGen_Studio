import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share, PlusSquare, Smartphone, Download, Copy, Check, ExternalLink, Sparkles } from 'lucide-react';
import logoSquare from '../../assets/logo_square.png';

const RELEASE_TAG = 'v2.1.1';
const RELEASE_VER = '2.1.1';

const NATIVE_DOWNLOADS = {
  android: {
    label: 'Download for Android (.apk)',
    osName: 'Android',
    href: `https://github.com/HappyNatsu10/HappyGen_Studio/releases/download/${RELEASE_TAG}/HappyGen-Studio-${RELEASE_TAG}.apk`,
    sub: 'Direct Android APK • Background generation & Biometric Vault',
  },
  windows: {
    label: 'Download for Windows (.exe)',
    osName: 'Windows',
    href: `https://github.com/HappyNatsu10/HappyGen_Studio/releases/download/${RELEASE_TAG}/HappyGen-Studio-Setup-${RELEASE_TAG}.exe`,
    sub: '64-bit Windows Desktop Installer • Auto-updates included',
  },
  macos: {
    label: 'Download for macOS (.dmg)',
    osName: 'macOS',
    href: `https://github.com/HappyNatsu10/HappyGen_Studio/releases/download/${RELEASE_TAG}/HappyGen.Studio-${RELEASE_VER}-arm64.dmg`,
    sub: 'Apple Silicon (M1–M4) Desktop App • Auto-updates included',
  },
};

function isNativeAppOrLocalDev() {
  if (typeof window === 'undefined') return true;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {}
  if (window.electronAPI) return true;
  if (window.location.protocol === 'file:' || window.location.protocol === 'capacitor:') return true;

  const ua = navigator.userAgent || '';
  if (/Electron/i.test(ua)) return true;

  const host = window.location.hostname || '';
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return true;
  }
  return false;
}

function isIOSDevice() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ in desktop Safari mode reports MacIntel with multi-touch support
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
  return false;
}

function isStandalonePWA() {
  if (typeof window === 'undefined') return false;
  if (window.navigator.standalone === true) return true;
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch {}
  return false;
}

function isIOSSafari() {
  const ua = navigator.userAgent || '';
  // Exclude Chrome (CriOS), Firefox (FxiOS), Edge (EdgiOS), Opera (OPiOS), Brave/DuckDuckGo in-app browsers
  return /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|FBAN|FBAV|Instagram|Line/i.test(ua);
}

function detectDesktopOrAndroidOS() {
  const ua = (navigator.userAgent || '').toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('mac')) return 'macos';
  return 'windows';
}

const IOS_PWA_INSTALL_TRACKED_KEY = 'happygen_ios_pwa_install_tracked';

function sendPwaAnalyticsEvent(eventName, params = {}) {
  try {
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      window.gtag('event', eventName, {
        ...params,
        send_to: 'G-VCYV2HRFT1',
      });
    }
  } catch {}
}

export default function IosPwaGate({ children }) {
  const [copied, setCopied] = useState(false);

  const bypass = isNativeAppOrLocalDev();
  const ios = !bypass && isIOSDevice();
  const standalone = !bypass && isStandalonePWA();
  const inSafari = ios && isIOSSafari();
  const desktopOs = !bypass && !ios ? detectDesktopOrAndroidOS() : null;

  useEffect(() => {
    if (bypass) return;
    if (ios && standalone) {
      try {
        if (!localStorage.getItem(IOS_PWA_INSTALL_TRACKED_KEY)) {
          localStorage.setItem(IOS_PWA_INSTALL_TRACKED_KEY, new Date().toISOString());
          sendPwaAnalyticsEvent('ios_pwa_first_install', {
            platform: 'iOS',
            display_mode: 'standalone',
          });
        }
      } catch {}
      sendPwaAnalyticsEvent('ios_pwa_launch', {
        platform: 'iOS',
        display_mode: 'standalone',
      });
    } else if (ios) {
      sendPwaAnalyticsEvent('ios_pwa_install_screen', {
        platform: 'iOS',
        browser: inSafari ? 'safari' : 'other_ios_browser',
      });
    } else {
      sendPwaAnalyticsEvent('non_ios_pwa_gate', {
        detected_os: desktopOs || 'unknown',
      });
    }
  }, [bypass, ios, standalone, inSafari, desktopOs]);

  // Never gate Electron desktop, native Capacitor Android/iOS builds, or local dev servers
  if (bypass) {
    return children;
  }

  // Installed iOS Home Screen Web App -> enter full HappyGen Studio
  if (ios && standalone) {
    return children;
  }

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  // Case 1: iPhone / iPad opened in browser -> Require "Add to Home Screen" first
  if (ios) {
    return (
      <div className="min-h-screen w-full bg-[#0a0b12] text-slate-100 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl border border-indigo-500/25 bg-[#121422] shadow-2xl p-6 sm:p-7 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <img
              src={logoSquare}
              alt="HappyGen Studio"
              className="w-20 h-20 rounded-2xl shadow-xl shadow-purple-500/25 border border-white/10"
            />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-purple-500/15 text-purple-300 border border-purple-500/30">
              <Sparkles className="w-3 h-3" /> iOS Web App
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Install HappyGen Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Add HappyGen Studio to your iPhone or iPad Home Screen to launch the full-screen app — free, no App Store or sideloading needed.
            </p>
          </div>

          {!inSafari && (
            <div className="p-3.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 space-y-2.5">
              <div className="text-xs font-bold text-amber-300">
                Open in Safari for the best install
              </div>
              <p className="text-[11px] text-amber-200/80 leading-relaxed">
                You appear to be viewing this in an in-app or third-party browser. Copy this link and open it in <strong>Safari</strong>, then follow the steps below.
              </p>
              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Link Copied!' : 'Copy Link for Safari'}
              </button>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center font-bold text-xs shrink-0">
                1
              </div>
              <div className="text-xs leading-relaxed">
                <div className="font-bold text-white flex items-center gap-1.5">
                  Tap the Share button <Share className="w-3.5 h-3.5 text-indigo-400 inline" />
                </div>
                <p className="text-slate-400 mt-0.5">
                  Find the square-with-arrow icon in Safari&apos;s bottom toolbar (or top right on iPad).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
              <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-400/30 text-purple-300 flex items-center justify-center font-bold text-xs shrink-0">
                2
              </div>
              <div className="text-xs leading-relaxed">
                <div className="font-bold text-white flex items-center gap-1.5">
                  Tap &ldquo;Add to Home Screen&rdquo; <PlusSquare className="w-3.5 h-3.5 text-purple-400 inline" />
                </div>
                <p className="text-slate-400 mt-0.5">
                  Scroll down in the Share menu, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                3
              </div>
              <div className="text-xs leading-relaxed">
                <div className="font-bold text-white flex items-center gap-1.5">
                  Launch from your Home Screen <Smartphone className="w-3.5 h-3.5 text-emerald-400 inline" />
                </div>
                <p className="text-slate-400 mt-0.5">
                  Tap the new <strong>HappyGen</strong> icon on your Home Screen to open the full Studio!
                </p>
              </div>
            </div>
          </div>

          <div className="text-center pt-1">
            <a
              href="https://happygenstudio.online"
              className="text-[11px] text-slate-400 hover:text-white transition-colors"
            >
              ← Back to happygenstudio.online
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Non-iOS browser (Windows / macOS / Android / Linux) -> Direct to Native Installer
  const primary = NATIVE_DOWNLOADS[desktopOs] || NATIVE_DOWNLOADS.windows;

  return (
    <div className="min-h-screen w-full bg-[#0a0b12] text-slate-100 flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#121422] shadow-2xl p-6 sm:p-8 text-center space-y-6">
        <div className="flex flex-col items-center space-y-3">
          <img
            src={logoSquare}
            alt="HappyGen Studio"
            className="w-20 h-20 rounded-2xl shadow-xl shadow-purple-500/25 border border-white/10"
          />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            iOS Exclusive Web App
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            Get the Native {primary.osName} App
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            The HappyGen Web App is reserved exclusively for iPhone &amp; iPad users. On <strong>{primary.osName}</strong>, install the native app for faster performance, local gallery storage, and automatic updates.
          </p>
        </div>

        <div className="space-y-3">
          <a
            href={primary.href}
            className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 transition-all"
          >
            <Download className="w-4 h-4" />
            {primary.label}
          </a>
          <p className="text-[11px] text-slate-500">{primary.sub}</p>
        </div>

        <div className="pt-2 border-t border-white/10 flex flex-col items-center gap-2">
          <a
            href="https://happygenstudio.online/download"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
          >
            View all platforms (Windows, macOS, Android) <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
