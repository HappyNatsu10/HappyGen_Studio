import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Maximize2,
  Download,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  computeAnalyticsView,
  fetchOwnerDownloadStats,
  getDailySnapshots,
  getSavedGitHubToken,
  setSavedGitHubToken,
} from '../../services/downloadStatsService';
import { fetchOwnerUserStats } from '../../services/userStatsService';
import DownloadAnalyticsDashboardModal from './DownloadAnalyticsDashboardModal';

const PLATFORM_META = [
  { key: 'windows', label: 'Windows', sub: '.exe / .zip', icon: Monitor, color: '#3b82f6' },
  { key: 'android', label: 'Android', sub: '.apk', icon: Smartphone, color: '#10b981' },
  { key: 'macos', label: 'macOS', sub: '.dmg / .zip', icon: Laptop, color: '#a855f7' },
  { key: 'ios', label: 'iOS', sub: '.ipa / App.zip', icon: Smartphone, color: '#ec4899' },
];

const QUICK_TIMEFRAMES = [
  { key: 'daily', label: 'Daily' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' },
  { key: 'all', label: 'All' },
];

export default function OwnerDownloadAnalytics({ unlockedViaPasscode = false, onLock }) {
  const [stats, setStats] = useState(null);
  const [snapshots, setSnapshots] = useState(() => getDailySnapshots());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userStats, setUserStats] = useState(null);
  const [userLoading, setUserLoading] = useState(true);
  const [userError, setUserError] = useState(null);
  const [expandedTag, setExpandedTag] = useState(null);
  const [quickTimeframe, setQuickTimeframe] = useState('daily');
  const [dashboardModal, setDashboardModal] = useState({ open: false, tab: 'overview' });
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [tokenInput, setTokenInput] = useState(() => getSavedGitHubToken());
  const [tokenSaved, setTokenSaved] = useState(false);

  const loadUserStats = useCallback(async (forceRefresh = false) => {
    setUserLoading(true);
    setUserError(null);
    try {
      const uData = await fetchOwnerUserStats({ forceRefresh });
      setUserStats(uData);
    } catch (err) {
      setUserError({
        code: err?.code || 'unknown',
        message: err?.message || 'Could not load user signup counts.',
      });
    } finally {
      setUserLoading(false);
    }
  }, []);

  const loadStats = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    const dlPromise = (async () => {
      try {
        const data = await fetchOwnerDownloadStats({ forceRefresh });
        setStats(data);
        setSnapshots(getDailySnapshots());
        if (data?.releases?.length > 0 && !expandedTag) {
          setExpandedTag(data.releases[0].tag);
        }
      } catch (err) {
        setError(err?.message || 'Failed to load download statistics.');
      } finally {
        setLoading(false);
      }
    })();
    await Promise.allSettled([dlPromise, loadUserStats(forceRefresh)]);
  }, [expandedTag, loadUserStats]);

  useEffect(() => {
    loadStats(false);
  }, []);

  const handleSaveToken = () => {
    setSavedGitHubToken(tokenInput);
    setTokenSaved(true);
    setTimeout(() => setTokenSaved(false), 1800);
    loadStats(true);
  };

  const quickAnalytics = useMemo(
    () =>
      stats
        ? computeAnalyticsView(stats, snapshots, {
            timeframe: quickTimeframe,
            range: quickTimeframe === 'daily' ? '14d' : quickTimeframe === 'monthly' ? '6m' : 'all',
          })
        : null,
    [stats, snapshots, quickTimeframe]
  );

  const total = stats?.totalDownloads || 0;
  const topPlatform = stats
    ? [...PLATFORM_META].sort(
        (a, b) => (stats.platformTotals?.[b.key] || 0) - (stats.platformTotals?.[a.key] || 0)
      )[0]
    : null;

  const miniBuckets = quickAnalytics?.buckets?.slice(-10) || [];
  const miniMax = Math.max(1, ...miniBuckets.map((b) => b.total || 0));

  return (
    <>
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
            <div className="flex items-center gap-2 flex-wrap">
              <BarChart3 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent, #6366f1)' }} />
              <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Owner Analytics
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
              Live user signups &amp; GitHub Release downloads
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

        {/* Stats Summary Card */}
        {stats && quickAnalytics && (
          <>
            {/* Quick Action Bar: Full Dashboard + Users + Custom Export */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDashboardModal({ open: true, tab: 'overview' })}
                className="btn btn-primary flex-1 py-2 text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Open Detailed Dashboard
              </button>
              <button
                type="button"
                onClick={() => setDashboardModal({ open: true, tab: 'users' })}
                className="btn btn-secondary px-3 py-2 text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                Users {userStats ? `(${userStats.totalUsers.toLocaleString()})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setDashboardModal({ open: true, tab: 'export' })}
                className="btn btn-secondary px-3 py-2 text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Data
              </button>
            </div>

            {/* Hero Summary Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setDashboardModal({ open: true, tab: 'users' })}
                className="p-3 rounded-xl border text-left transition-colors hover:border-[var(--accent)] cursor-pointer"
                style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                title="View signed-up users & signup trends"
              >
                <div className="text-[10px] uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--text-tertiary)' }}>
                  <Users className="w-3 h-3" style={{ color: '#10b981' }} />
                  Signed Up
                </div>
                <div className="text-[22px] font-extrabold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {userLoading && !userStats ? '…' : userStats ? userStats.totalUsers.toLocaleString() : '—'}
                </div>
                <div className="text-[10px] truncate" style={{ color: userError ? '#f59e0b' : '#10b981' }}>
                  {userStats
                    ? `+${userStats.signupsToday} today • +${userStats.signupsLast7d} (7d)`
                    : userError?.code === 'owner-auth-required'
                      ? 'Owner login needed'
                      : userError
                        ? 'Unavailable'
                        : 'Loading…'}
                </div>
              </button>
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
                <div className="text-[10px]" style={{ color: 'var(--accent, #6366f1)' }}>
                  {quickAnalytics.avgPerDay}/day avg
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
                <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                  {quickAnalytics.trackedDaysCount}d tracked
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

            {userError && !userStats && (
              <div
                className="p-2.5 rounded-lg border text-[11px] flex items-start gap-2"
                style={{
                  background: 'color-mix(in srgb, var(--warning, #f59e0b) 10%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--warning, #f59e0b) 30%, transparent)',
                  color: 'var(--warning, #f59e0b)',
                }}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{userError.message}</span>
              </div>
            )}

            {/* Inline Daily / Monthly / Yearly Mini Trend Preview */}
            <div
              className="p-3 rounded-xl border space-y-2.5"
              style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" style={{ color: 'var(--accent, #6366f1)' }} />
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {quickAnalytics.seriesModeLabel}
                  </span>
                </div>
                <div
                  className="flex items-center p-0.5 rounded-lg border"
                  style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                >
                  {QUICK_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf.key}
                      type="button"
                      onClick={() => setQuickTimeframe(tf.key)}
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all cursor-pointer"
                      style={{
                        background: quickTimeframe === tf.key ? 'var(--accent, #6366f1)' : 'transparent',
                        color: quickTimeframe === tf.key ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>
              </div>

              {miniBuckets.length > 0 && (
                <div className="flex items-end gap-1.5 h-16 pt-2">
                  {miniBuckets.map((b, i) => {
                    const hPct = Math.max(8, Math.round(((b.total || 0) / miniMax) * 100));
                    return (
                      <div key={b.key + i} className="flex-1 flex flex-col items-center gap-1 min-w-0" title={`${b.label}: ${b.total}`}>
                        <span className="text-[9px] font-mono leading-none" style={{ color: 'var(--text-secondary)' }}>
                          {b.total}
                        </span>
                        <div className="w-full h-9 flex items-end justify-center">
                          <div
                            className="w-full max-w-[28px] rounded-t-md transition-all duration-300"
                            style={{
                              height: `${hPct}%`,
                              background: 'var(--accent, #6366f1)',
                              opacity: 0.85,
                            }}
                          />
                        </div>
                        <span className="text-[9px] truncate w-full text-center" style={{ color: 'var(--text-tertiary)' }}>
                          {b.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                <span className="truncate">{quickAnalytics.seriesSubtitle}</span>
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

      {/* Full Detailed Analytics Dashboard + Custom Export Studio Modal */}
      {dashboardModal.open && stats && (
        <DownloadAnalyticsDashboardModal
          key={`${dashboardModal.tab}-${quickTimeframe}`}
          isOpen={dashboardModal.open}
          onClose={() => setDashboardModal((prev) => ({ ...prev, open: false }))}
          stats={stats}
          snapshots={snapshots}
          loading={loading}
          onRefresh={loadStats}
          onSnapshotsUpdated={(nextSnaps) => setSnapshots(nextSnaps)}
          userStats={userStats}
          userLoading={userLoading}
          userError={userError}
          onRefreshUsers={() => loadUserStats(true)}
          initialTab={dashboardModal.tab}
          initialTimeframe={quickTimeframe}
        />
      )}
    </>
  );
}
