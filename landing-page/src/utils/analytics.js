/**
 * Google Analytics 4 (GA4) Integration for HappyGen Studio Landing Page
 *
 * Tracks:
 * - Page views on route navigation (SPA-friendly)
 * - Visitor engagement & conversions (downloads, interactive demo, external community links)
 */

export const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID || 'G-VCYV2HRFT1';

export const ROUTE_TITLES = {
  '/': 'HappyGen Studio — The Ultimate AI Art Workstation',
  '/download': 'Download HappyGen Studio — APK, Desktop & iOS',
  '/faq': 'FAQ — HappyGen Studio',
  '/contact': 'Contact Us — HappyGen Studio',
  '/walkthrough': 'Walkthrough & Guides — HappyGen Studio',
  '/privacy': 'Privacy Policy — HappyGen Studio',
  '/terms': 'Terms of Service — HappyGen Studio',
};

/**
 * Initialize gtag safely and ensure the script is present in <head>.
 */
export function initGA() {
  if (typeof window === 'undefined') return;

  // Ensure dataLayer exists
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
  }

  // Inject script tag if not already present in the document
  const scriptId = 'google-analytics-gtag';
  if (!document.getElementById(scriptId) && GA_MEASUREMENT_ID) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    document.head.appendChild(script);

    window.gtag('js', new Date());
    window.gtag('config', GA_MEASUREMENT_ID, {
      send_page_view: false, // Page views handled via trackPageView on route changes
    });
  }
}

/**
 * Track a page view with accurate path, title, and full URL.
 * Automatically updates document.title if a title is resolved.
 */
export function trackPageView(path, title) {
  if (typeof window === 'undefined') return;
  initGA();

  const currentPath = path || (window.location.pathname + window.location.search);
  const currentTitle = title || ROUTE_TITLES[window.location.pathname] || document.title;

  if (currentTitle && document.title !== currentTitle) {
    document.title = currentTitle;
  }

  if (window.gtag && GA_MEASUREMENT_ID) {
    window.gtag('event', 'page_view', {
      page_path: currentPath,
      page_title: currentTitle,
      page_location: window.location.href,
      send_to: GA_MEASUREMENT_ID,
    });
  }
}

/**
 * Track a generic custom event in Google Analytics.
 */
export function trackEvent(eventName, params = {}) {
  if (typeof window === 'undefined') return;
  initGA();

  if (window.gtag && GA_MEASUREMENT_ID) {
    window.gtag('event', eventName, {
      ...params,
      send_to: GA_MEASUREMENT_ID,
    });
  }
}

/**
 * Track app binary downloads (APK, Windows .exe, macOS .dmg, iOS .ipa)
 */
export function trackDownload(platform, fileName, downloadUrl) {
  const extension = fileName && fileName.includes('.') 
    ? fileName.split('.').pop() 
    : '';

  trackEvent('file_download', {
    file_name: fileName || platform,
    file_extension: extension,
    link_url: downloadUrl || '',
    platform_name: platform,
  });

  trackEvent('download_click', {
    platform: platform,
    file_name: fileName || platform,
    link_url: downloadUrl || '',
  });
}

/**
 * Track outbound clicks (Discord, X/Twitter, CivitAI, GitHub)
 */
export function trackOutboundLink(url, label) {
  trackEvent('outbound_click', {
    link_url: url,
    link_label: label,
  });
}

