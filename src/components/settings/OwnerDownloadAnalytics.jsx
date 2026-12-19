import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Lock,
  KeyRound,
  Monitor,
  Smartphone,
  Laptop,
  Package,
  ExternalLink,
  AlertCircle,
  Check,
} from 'lucide-react';
import {
  fetchOwnerDownloadStats,
  getSavedGitHubToken,
  setSavedGitHubToken,
} from '../../services/downloadStatsService';

const PLATFORM_META = [
  { key: 'windows', label: 'Windows', sub: '.exe / .zip', icon: Monitor, color: '#3b82f6' },
  { key: 'android', label: 'Android', sub: '.apk', icon: Smartphone, color: '#10b981' },
  { key: 'macos', label: 'macOS', sub: '.dmg / .zip', icon: Laptop, color: '#a855f7' },
  { key: 'ios', label: 'iOS', sub: '.ipa / App.zip', icon: Smartphone, color: '#ec4899' },
];

export default function OwnerDownloadAnalytics({ unlockedViaPasscode = false, onLock }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedTag, setExpandedTag] = useState(null);
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [tokenInput, setTokenInput] = useState(() => getSavedGitHubToken());
  const [tokenSaved, setTokenSaved] = useState(false);

  const loadStats = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchOwnerDownloadStats({ forceRefresh });
      setStats(data);
      if (data?.releases?.length > 0 && !expandedTag) {
        setExpandedTag(data.releases[0].tag);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load download statistics.');
    } finally {
      setLoading(false);
    }
  }, [expandedTag]);

  useEffect(() => {
    loadStats(false);
  }, []);

  const handleSaveToken = () => {
    setSavedGitHubToken(tokenInput);
    setTokenSaved(true);
    setTimeout(() => setTokenSaved(false), 1800);
    loadStats(true);
  };

  const total = stats?.totalDownloads || 0;
  const topPlatform = stats
    ? [...PLATFORM_META].sort(
        (a, b) => (stats.platformTotals?.[b.key] || 0) - (stats.platformTotals?.[a.key] || 0)
      )[0]
    : null;

  return (
    <div
      className="card p-4 space-y-4 border"
      style={{
        borderColor: 'rgba(99, 102, 241, 0.35)',
        background: 'var(--surface-1)',
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent, #6366f1)' }} />
            <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Download Analytics
            </span>
            <span
              className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full border"
              style={{
                background: 'rgba(99, 102, 241, 0.14)',
                color: 'var(--accent, #6366f1)',
                borderColor: 'rgba(99, 102, 241, 0.3)',
              }}
            >
              Owner Only
            </span>
          </div>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
            Live GitHub Release downloads by version and app type
            {stats?.fetchedAt ? ` • Updated ${new Date(stats.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowTokenBox((v) => !v)}
            className="btn btn-secondary p-1.5 cursor-pointer"
            title="Optional GitHub API token (avoids 60/hr IP rate limit)"
          >
            <KeyRound className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => loadStats(true)}
            disabled={loading}
            className="btn btn-secondary px-2.5 py-1.5 text-[11px] flex items-center gap-1 cursor-pointer"
            title="Refresh live counts"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {unlockedViaPasscode && onLock && (
            <button
              type="button"
              onClick={onLock}
              className="btn btn-secondary p-1.5 cursor-pointer text-rose-400"
              title="Lock Owner View"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Optional GitHub Token Input (local only) */}
      {showTokenBox && (
        <div
          className="p-3 rounded-xl border space-y-2"
          style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>
            Optional GitHub Token (stored only on this device)
          </div>
          <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
            Unauthenticated GitHub API allows 60 requests/hour per IP. A read-only token increases this to 5,000/hr.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="ghp_... or github_pat_... (leave empty to clear)"
              className="input flex-1 text-[11px] py-1.5"
            />
            <button
              type="button"
              onClick={handleSaveToken}
              className="btn btn-primary px-3 py-1.5 text-[11px] flex items-center gap-1 cursor-pointer"
            >
              {tokenSaved ? <Check className="w-3.5 h-3.5" /> : null}
              {tokenSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Stale / Rate-Limit Notice */}
      {stats?.staleNotice && (
        <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-400 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{stats.staleNotice}</span>
        </div>
      )}

      {/* Error State */}
      {error && !stats && (
        <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-400 space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowTokenBox(true)}
            className="text-[11px] underline font-medium cursor-pointer"
          >
            Add GitHub Token
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !stats && (
        <div className="py-6 text-center text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 opacity-60" />
          Fetching live release download counts...
        </div>
      )}

      {/* Stats Dashboard */}
      {stats && (
        <>
          {/* Hero Summary Row */}
          <div className="grid grid-cols-3 gap-2">
            <div
              className="p-3 rounded-xl border"
              style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                Total Downloads
              </div>
              <div className="text-[22px] font-extrabold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {total.toLocaleString()}
              </div>
            </div>
            <div
              className="p-3 rounded-xl border"
              style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                Releases
              </div>
              <div className="text-[22px] font-extrabold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {stats.releaseCount}
              </div>
            </div>
            <div
              className="p-3 rounded-xl border"
              style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                Top Platform
              </div>
              <div className="text-[14px] font-bold mt-1.5 truncate" style={{ color: topPlatform?.color || 'var(--text-primary)' }}>
                {total > 0 && topPlatform ? topPlatform.label : '—'}
              </div>
              {total > 0 && topPlatform && (
                <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                  {(stats.platformTotals?.[topPlatform.key] || 0).toLocaleString()} ({Math.round(((stats.platformTotals?.[topPlatform.key] || 0) / total) * 100)}%)
                </div>
              )}
            </div>
          </div>

          {/* Platform Breakdown */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
              By App Type / Platform
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PLATFORM_META.map((p) => {
                const Icon = p.icon;
                const count = stats.platformTotals?.[p.key] || 0;
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div
                    key={p.key}
                    className="p-2.5 rounded-xl border space-y-1.5"
                    style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: p.color }} />
                        <span className="text-[12px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {p.label}
                        </span>
                      </div>
                      <span className="text-[12px] font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                        {count.toLocaleString()}
                      </span>
                    </div>
                    <div
                      className="w-full h-1.5 rounded-full overflow-hidden"
                      style={{ background: 'var(--surface-2)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, background: p.color }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                      <span>{p.sub}</span>
                      <span>{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
            {(stats.platformTotals?.other || 0) > 0 && (
              <div className="text-[11px] flex items-center justify-between px-1" style={{ color: 'var(--text-tertiary)' }}>
                <span className="flex items-center gap-1.5">
                  <Package className="w-3 h-3" /> Other files
                </span>
                <span className="font-mono font-semibold">{stats.platformTotals.other.toLocaleString()}</span>
              </div>
            )}
          </div>

          {/* Per-Version Breakdown */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
              By Version
            </div>
            <div className="space-y-2">
              {stats.releases.map((rel) => {
                const isExpanded = expandedTag === rel.tag;
                return (
                  <div
                    key={rel.id || rel.tag}
                    className="rounded-xl border overflow-hidden"
                    style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedTag(isExpanded ? null : rel.tag)}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--surface-2)]/50 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                            {rel.tag}
                          </span>
                          {rel.publishedAt && (
                            <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                              {rel.publishedAt}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 mt-1 text-[10px] font-mono" style={{ color: 'var(--text-secondary)' }}>
                          <span>Win: {rel.byPlatform.windows || 0}</span>
                          <span>Android: {rel.byPlatform.android || 0}</span>
                          <span>macOS: {rel.byPlatform.macos || 0}</span>
                          <span>iOS: {rel.byPlatform.ios || 0}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className="text-[12px] font-bold font-mono px-2 py-0.5 rounded-md"
                          style={{ background: 'var(--surface-2)', color: 'var(--text-primary)' }}
                        >
                          {rel.totalDownloads.toLocaleString()}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
                        ) : (
                          <ChevronDown className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div
                        className="px-3 pb-3 pt-2 border-t space-y-1.5"
                        style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-1)' }}
                      >
                        {rel.assets.length === 0 ? (
                          <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                            No downloadable release assets attached.
                          </div>
                        ) : (
                          rel.assets.map((asset) => (
                            <div
                              key={asset.id || asset.name}
                              className="flex items-center justify-between gap-2 text-[11px] py-1"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }} title={asset.name}>
                                  {asset.name}
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                                  {asset.platformLabel} • {asset.fileType}
                                  {asset.sizeMB ? ` • ${asset.sizeMB}` : ''}
                                </div>
                              </div>
                              <span
                                className="font-mono font-bold text-[12px] shrink-0"
                                style={{ color: 'var(--accent, #6366f1)' }}
                              >
                                {asset.downloads.toLocaleString()}
                              </span>
                            </div>
                          ))
                        )}
                        {rel.htmlUrl && (
                          <a
                            href={rel.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-medium pt-1"
                            style={{ color: 'var(--accent, #6366f1)' }}
                          >
                            View release on GitHub <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
