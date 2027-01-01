import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  X,
  RefreshCw,
  Download,
  Copy,
  Check,
  Monitor,
  Smartphone,
  Laptop,
  Package,
  TrendingUp,
  Calendar,
  Layers,
  FileSpreadsheet,
  FileJson,
  FileText,
  KeyRound,
  Search,
  ArrowUpDown,
  ExternalLink,
  Upload,
  Database,
  Sparkles,
  AlertCircle,
  Users,
  UserPlus,
} from 'lucide-react';
import {
  EXPORT_ASSET_COLUMNS,
  PLATFORM_KEYS,
  buildExportContent,
  computeAnalyticsView,
  exportSnapshotsJson,
  getSavedGitHubToken,
  importSnapshotsJson,
  setSavedGitHubToken,
  triggerFileDownload,
} from '../../services/downloadStatsService';
import {
  buildUserStatsExport,
  computeUserSignupBuckets,
  setUserDeletedStatus,
} from '../../services/userStatsService';

export const PLATFORM_META = [
  { key: 'windows', label: 'Windows', sub: '.exe / .zip', icon: Monitor, color: '#3b82f6' },
  { key: 'android', label: 'Android', sub: '.apk', icon: Smartphone, color: '#10b981' },
  { key: 'macos', label: 'macOS', sub: '.dmg / .zip', icon: Laptop, color: '#a855f7' },
  { key: 'ios', label: 'iOS', sub: '.ipa / App.zip', icon: Smartphone, color: '#ec4899' },
  { key: 'other', label: 'Other', sub: 'Linux / misc', icon: Package, color: '#64748b' },
];

const PLATFORM_MAP = Object.fromEntries(PLATFORM_META.map((p) => [p.key, p]));

const TIMEFRAME_TABS = [
  { key: 'daily', label: 'Daily' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' },
  { key: 'all', label: 'All Time' },
];

const DAILY_RANGES = [
  { key: '7d', label: '7D' },
  { key: '14d', label: '14D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: 'all', label: 'All' },
];

const MONTHLY_RANGES = [
  { key: '6m', label: '6M' },
  { key: '12m', label: '12M' },
  { key: 'all', label: 'All' },
];

// ============================================================================
// Interactive SVG Time-Series Chart (Stacked Bar / Trend Line)
// ============================================================================
function TimeSeriesChart({ buckets, chartStyle, platformFilter }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!buckets || buckets.length === 0) {
    return (
      <div
        className="h-56 rounded-xl border flex flex-col items-center justify-center text-center px-4"
        style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)', color: 'var(--text-tertiary)' }}
      >
        <Calendar className="w-6 h-6 mb-2 opacity-50" />
        <div className="text-[12px] font-medium">No data points for this filter yet.</div>
      </div>
    );
  }

  const activePlatforms =
    platformFilter !== 'all'
      ? [platformFilter]
      : buckets.some((b) => (b.byPlatform?.other || 0) > 0)
        ? ['windows', 'android', 'macos', 'ios', 'other']
        : ['windows', 'android', 'macos', 'ios'];

  const maxVal =
    chartStyle === 'line'
      ? Math.max(1, ...buckets.map((b) => b.total || 0))
      : Math.max(
          1,
          ...buckets.flatMap((b) => activePlatforms.map((k) => b.byPlatform?.[k] || 0))
        );
  const niceMax = maxVal <= 5 ? Math.max(5, maxVal) : Math.ceil(maxVal / 5) * 5;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t));

  const W = 720;
  const H = 225;
  const padL = 42;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const count = buckets.length;
  const stepX = plotW / Math.max(1, count);
  const numSeries = activePlatforms.length;
  const groupW = Math.min(130, stepX * 0.72);
  const innerGap = numSeries > 1 ? Math.min(6, Math.max(2, groupW * 0.06)) : 0;
  const subBarW = Math.min(28, Math.max(5, (groupW - innerGap * (numSeries - 1)) / Math.max(1, numSeries)));
  const totalGroupSpan = subBarW * numSeries + innerGap * (numSeries - 1);

  const hovered = hoverIdx !== null ? buckets[hoverIdx] : null;

  const linePoints = buckets.map((b, i) => {
    const cx = padL + stepX * i + stepX / 2;
    const cy = padT + plotH - ((b.total || 0) / niceMax) * plotH;
    return { cx, cy, b };
  });

  const linePath = linePoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.cx.toFixed(1)} ${pt.cy.toFixed(1)}`).join(' ');
  const areaPath =
    linePoints.length > 0
      ? `${linePath} L ${linePoints[linePoints.length - 1].cx.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${linePoints[0].cx.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const labelStep = count > 16 ? Math.ceil(count / 10) : count > 9 ? 2 : 1;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[225px] select-none overflow-visible">
        <defs>
          <linearGradient id="hgAnalyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent, #6366f1)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--accent, #6366f1)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines & Y ticks */}
        {ticks.map((tick, idx) => {
          const y = padT + plotH - (tick / niceMax) * plotH;
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                stroke="var(--border-subtle)"
                strokeDasharray={idx === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--text-tertiary)"
                style={{ fontFamily: 'monospace' }}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Bars or Area/Line */}
        {chartStyle === 'line' ? (
          <g>
            {areaPath && <path d={areaPath} fill="url(#hgAnalyticsAreaGrad)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--accent, #6366f1)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {linePoints.map((pt, i) => (
              <g key={pt.b.key + i}>
                {hoverIdx === i && (
                  <line
                    x1={pt.cx}
                    x2={pt.cx}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="var(--accent, #6366f1)"
                    strokeOpacity="0.35"
                    strokeDasharray="3 3"
                  />
                )}
                <circle
                  cx={pt.cx}
                  cy={pt.cy}
                  r={hoverIdx === i ? 5.5 : 3.8}
                  fill="var(--accent, #6366f1)"
                  stroke="var(--surface-1)"
                  strokeWidth="2"
                />
              </g>
            ))}
          </g>
        ) : (
          buckets.map((b, i) => {
            const cx = padL + stepX * i + stepX / 2;
            const groupStartX = cx - totalGroupSpan / 2;
            return (
              <g key={b.key + i}>
                {hoverIdx === i && (
                  <rect
                    x={padL + stepX * i + 2}
                    y={padT}
                    width={Math.max(4, stepX - 4)}
                    height={plotH}
                    fill="var(--accent, #6366f1)"
                    fillOpacity="0.07"
                    rx="6"
                  />
                )}
                {activePlatforms.map((pKey, pIdx) => {
                  const val = b.byPlatform?.[pKey] || 0;
                  const bx = groupStartX + pIdx * (subBarW + innerGap);
                  const bh = val > 0 ? Math.max(3, (val / niceMax) * plotH) : 2;
                  const by = padT + plotH - bh;
                  const color = PLATFORM_MAP[pKey]?.color || '#6366f1';
                  return (
                    <g key={pKey}>
                      <rect
                        x={bx}
                        y={by}
                        width={subBarW}
                        height={bh}
                        fill={val > 0 ? color : 'var(--border-subtle)'}
                        rx="3"
                        opacity={val > 0 ? (hoverIdx === null || hoverIdx === i ? 0.92 : 0.48) : 0.45}
                      />
                      {val > 0 && count <= 10 && subBarW >= 12 && (
                        <text
                          x={bx + subBarW / 2}
                          y={Math.max(padT + 9, by - 4)}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="700"
                          fill="var(--text-secondary)"
                          style={{ fontFamily: 'monospace' }}
                        >
                          {val}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })
        )}

        {/* X labels + invisible hover hitboxes */}
        {buckets.map((b, i) => {
          const cx = padL + stepX * i + stepX / 2;
          const showLbl = i % labelStep === 0 || i === count - 1;
          return (
            <g key={`hit-${b.key}-${i}`}>
              {showLbl && (
                <text
                  x={cx}
                  y={H - 11}
                  textAnchor="middle"
                  fontSize="10"
                  fill={hoverIdx === i ? 'var(--text-primary)' : 'var(--text-tertiary)'}
                  fontWeight={hoverIdx === i ? '700' : '400'}
                >
                  {b.shortLabel}
                </text>
              )}
              <rect
                x={padL + stepX * i}
                y={padT}
                width={stepX}
                height={plotH + padB}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {/* Floating Tooltip */}
      {hovered && (
        <div
          className="pointer-events-none absolute top-2 right-2 z-10 p-2.5 rounded-xl border shadow-lg text-[11px] min-w-[175px] backdrop-blur-md"
          style={{
            background: 'var(--surface-1)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="font-bold flex items-center justify-between gap-2 pb-1 mb-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="truncate">{hovered.label}</span>
            <span className="font-mono" style={{ color: 'var(--accent, #6366f1)' }}>
              {hovered.total.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
            {['windows', 'android', 'macos', 'ios'].map((k) => (
              <div key={k} className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                  <span className="w-2 h-2 rounded-full inline-block" style={{ background: PLATFORM_MAP[k].color }} />
                  {PLATFORM_MAP[k].label}
                </span>
                <span className="font-mono font-semibold">{hovered.byPlatform?.[k] || 0}</span>
              </div>
            ))}
          </div>
          {hovered.velocityPerDay !== undefined && (
            <div className="text-[10px] pt-1 mt-1 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-tertiary)' }}>
              Avg pace: <strong style={{ color: 'var(--text-primary)' }}>{hovered.velocityPerDay}/day</strong> ({hovered.daysLive}d live)
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SVG Donut Chart for Platform Shares
// ============================================================================
function PlatformDonut({ platformTotals, total, activePlatform, onSelectPlatform }) {
  const radius = 52;
  const stroke = 14;
  const circ = 2 * Math.PI * radius;
  const visible = PLATFORM_META.filter((p) => p.key !== 'other' || (platformTotals?.other || 0) > 0);

  let offset = 0;
  const slices = visible.map((p) => {
    const val = platformTotals?.[p.key] || 0;
    const frac = total > 0 ? val / total : 0;
    const len = frac * circ;
    const slice = { ...p, val, pct: Math.round(frac * 100), len, offset };
    offset += len;
    return slice;
  });

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-[132px] h-[132px] shrink-0">
        <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
          <circle cx="66" cy="66" r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
          {slices.map((s) =>
            s.len > 0 ? (
              <circle
                key={s.key}
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={activePlatform === s.key ? stroke + 2 : stroke}
                strokeDasharray={`${s.len} ${circ - s.len}`}
                strokeDashoffset={-s.offset}
                className="cursor-pointer transition-all duration-300"
                opacity={activePlatform === 'all' || activePlatform === s.key ? 1 : 0.35}
                onClick={() => onSelectPlatform(activePlatform === s.key ? 'all' : s.key)}
              />
            ) : null
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[19px] font-extrabold font-mono leading-none" style={{ color: 'var(--text-primary)' }}>
            {total.toLocaleString()}
          </span>
          <span className="text-[9px] uppercase tracking-wider mt-1" style={{ color: 'var(--text-tertiary)' }}>
            Downloads
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-1.5 min-w-0">
        {slices.map((s) => {
          const Icon = s.icon;
          const isSelected = activePlatform === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => onSelectPlatform(isSelected ? 'all' : s.key)}
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer"
              style={{
                background: isSelected ? 'var(--surface-2)' : 'var(--surface-0)',
                borderColor: isSelected ? s.color : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: s.color }} />
                <span className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {s.label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                  {s.val.toLocaleString()}
                </span>
                <span className="text-[10px] font-mono w-8 text-right" style={{ color: 'var(--text-tertiary)' }}>
                  {s.pct}%
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function UserAvatar({ src, name }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setBroken(true)}
        className="w-5 h-5 rounded-full object-cover shrink-0"
      />
    );
  }
  return (
    <div
      className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0"
      style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}
    >
      {(name || 'U').charAt(0).toUpperCase()}
    </div>
  );
}

// ============================================================================
// Main Detailed Analytics Dashboard + Custom Export Modal
// ============================================================================
export default function DownloadAnalyticsDashboardModal({
  isOpen,
  onClose,
  stats,
  snapshots,
  loading,
  onRefresh,
  onSnapshotsUpdated,
  userStats = null,
  userLoading = false,
  userError = null,
  onRefreshUsers,
  initialTab = 'overview',
  initialTimeframe = 'daily',
}) {
  const [activeTab, setActiveTab] = useState(initialTab); // 'overview' | 'users' | 'export'
  const [timeframe, setTimeframe] = useState(initialTimeframe); // 'daily' | 'monthly' | 'yearly' | 'all'
  const [dailyRange, setDailyRange] = useState('14d');
  const [monthlyRange, setMonthlyRange] = useState('12m');
  const [monthlyBasis, setMonthlyBasis] = useState('auto');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [versionFilter, setVersionFilter] = useState('all');
  const [chartStyle, setChartStyle] = useState('bar'); // 'bar' | 'line'

  // Users tab controls
  const [userTimeframe, setUserTimeframe] = useState('daily'); // 'daily' | 'monthly' | 'yearly'
  const [userRange, setUserRange] = useState('14d');
  const [userSearch, setUserSearch] = useState('');
  const [userSort, setUserSort] = useState({ key: 'createdAt', dir: 'desc' });
  const [userHoverIdx, setUserHoverIdx] = useState(null);
  const [togglingUid, setTogglingUid] = useState(null);

  // Assets table controls
  const [assetSearch, setAssetSearch] = useState('');
  const [assetSort, setAssetSort] = useState({ key: 'downloads', dir: 'desc' });

  // GitHub token quick box
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [tokenInput, setTokenInput] = useState(() => getSavedGitHubToken());
  const [tokenSaved, setTokenSaved] = useState(false);

  // Export Studio state
  const [exportFormat, setExportFormat] = useState('csv'); // 'csv' | 'json' | 'markdown'
  const [exportScope, setExportScope] = useState('filtered'); // 'filtered' | 'all'
  const [exportSections, setExportSections] = useState({
    includeSummary: true,
    includeTimeline: true,
    includePlatforms: true,
    includeVersions: true,
    includeAssets: true,
  });
  const [selectedCols, setSelectedCols] = useState(() => EXPORT_ASSET_COLUMNS.map((c) => c.key));
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState('');
  const [snapshotStatus, setSnapshotStatus] = useState('');
  const importInputRef = useRef(null);

  const activeRange = timeframe === 'daily' ? dailyRange : timeframe === 'monthly' ? monthlyRange : 'all';

  const analytics = useMemo(
    () =>
      computeAnalyticsView(stats, snapshots, {
        timeframe,
        range: activeRange,
        platformFilter,
        versionFilter,
        monthlyBasis,
      }),
    [stats, snapshots, timeframe, activeRange, platformFilter, versionFilter, monthlyBasis]
  );

  const exportAnalytics = useMemo(() => {
    if (!stats) return null;
    if (exportScope === 'filtered') return analytics;
    return computeAnalyticsView(stats, snapshots, {
      timeframe,
      range: 'all',
      platformFilter: 'all',
      versionFilter: 'all',
      monthlyBasis,
    });
  }, [stats, snapshots, analytics, exportScope, timeframe, monthlyBasis]);

  const exportPreview = useMemo(() => {
    if (!exportAnalytics) return null;
    return buildExportContent(exportAnalytics, {
      format: exportFormat,
      ...exportSections,
      selectedAssetColumns: selectedCols,
    });
  }, [exportAnalytics, exportFormat, exportSections, selectedCols]);

  const sortedAssets = useMemo(() => {
    if (!analytics?.filteredAssets) return [];
    const q = assetSearch.trim().toLowerCase();
    const list = q
      ? analytics.filteredAssets.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.releaseTag.toLowerCase().includes(q) ||
            a.platformLabel.toLowerCase().includes(q) ||
            a.fileType.toLowerCase().includes(q)
        )
      : [...analytics.filteredAssets];

    list.sort((a, b) => {
      const mul = assetSort.dir === 'asc' ? 1 : -1;
      switch (assetSort.key) {
        case 'name': return a.name.localeCompare(b.name) * mul;
        case 'version': return a.releaseTag.localeCompare(b.releaseTag) * mul;
        case 'platform': return a.platformLabel.localeCompare(b.platformLabel) * mul;
        case 'size': return ((a.sizeBytes || 0) - (b.sizeBytes || 0)) * mul;
        case 'downloads':
        default:
          return ((a.downloads || 0) - (b.downloads || 0)) * mul;
      }
    });
    return list;
  }, [analytics, assetSearch, assetSort]);

  const userBuckets = useMemo(
    () =>
      userStats
        ? computeUserSignupBuckets(userStats, {
            timeframe: userTimeframe,
            range: userTimeframe === 'daily' ? userRange : userTimeframe === 'monthly' ? '12m' : 'all',
          })
        : [],
    [userStats, userTimeframe, userRange]
  );

  const filteredUsers = useMemo(() => {
    const list = userStats?.users ? [...userStats.users] : [];
    const q = userSearch.trim().toLowerCase();
    const searched = q
      ? list.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.tier.toLowerCase().includes(q)
        )
      : list;

    searched.sort((a, b) => {
      const mul = userSort.dir === 'asc' ? 1 : -1;
      switch (userSort.key) {
        case 'name':
          return a.name.localeCompare(b.name) * mul;
        case 'email':
          return a.email.localeCompare(b.email) * mul;
        case 'generatedCount':
          return ((a.generatedCount || 0) - (b.generatedCount || 0)) * mul;
        case 'createdAt':
        default:
          return ((a.createdTs || 0) - (b.createdTs || 0)) * mul;
      }
    });
    return searched;
  }, [userStats, userSearch, userSort]);

  if (!isOpen || !analytics) return null;

  const toggleUserSort = (key) => {
    setUserSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  };

  const handleExportUsers = (format) => {
    if (!userStats) return;
    const out = buildUserStatsExport(userStats, format);
    triggerFileDownload(out.content, out.filename, out.mimeType);
  };

  const handleToggleUserDeleted = async (u) => {
    if (togglingUid) return;
    setTogglingUid(u.id);
    try {
      await setUserDeletedStatus(u.id, !u.deleted);
      await onRefreshUsers?.();
    } catch (err) {
      console.error('Failed to update user deleted flag:', err);
    } finally {
      setTogglingUid(null);
    }
  };

  const toggleSort = (key) => {
    setAssetSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  };

  const toggleSection = (key) => {
    setExportSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleCol = (key) => {
    setSelectedCols((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return [...prev, key];
    });
  };

  const handleDownloadExport = () => {
    if (!exportPreview) return;
    triggerFileDownload(exportPreview.content, exportPreview.filename, exportPreview.mimeType);
    setDownloadedNotice(`Downloaded ${exportPreview.filename}`);
    setTimeout(() => setDownloadedNotice(''), 2500);
  };

  const handleCopyExport = async () => {
    if (!exportPreview) return;
    try {
      await navigator.clipboard.writeText(exportPreview.content.replace(/^\uFEFF/, ''));
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2000);
    } catch {}
  };

  const handleBackupSnapshots = () => {
    const content = exportSnapshotsJson();
    const stamp = new Date().toISOString().split('T')[0];
    triggerFileDownload(content, `happygen-daily-snapshots-${stamp}.json`, 'application/json;charset=utf-8');
    setSnapshotStatus('Daily history backup exported.');
    setTimeout(() => setSnapshotStatus(''), 2500);
  };

  const handleImportSnapshotsFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { snapshots: merged, importedCount } = importSnapshotsJson(text);
      onSnapshotsUpdated?.(merged);
      setSnapshotStatus(`Imported ${importedCount} daily snapshot(s) successfully.`);
      setTimeout(() => setSnapshotStatus(''), 3000);
    } catch (err) {
      setSnapshotStatus(`Import failed: ${err.message}`);
    }
  };

  const handleSaveToken = () => {
    setSavedGitHubToken(tokenInput);
    setTokenSaved(true);
    setTimeout(() => setTokenSaved(false), 1800);
    onRefresh?.(true);
  };

  const topPlatformMeta = analytics.topPlatformKey ? PLATFORM_MAP[analytics.topPlatformKey] : null;
  const maxRelDownloads = Math.max(1, ...analytics.filteredReleases.map((r) => r.filteredDownloads || 0));

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{ background: 'var(--surface-2)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <BarChart3 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent, #6366f1)' }} />
              <h2 className="text-[15px] font-bold" style={{ color: 'var(--text-primary)' }}>
                Download Analytics Dashboard
              </h2>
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
              <span
                className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
                style={{
                  background: 'var(--surface-1)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {analytics.trackedDaysCount}d history
              </span>
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
              GitHub Releases telemetry • Updated{' '}
              {analytics.fetchedAt
                ? new Date(analytics.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'just now'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* View Switcher */}
            <div
              className="flex items-center p-0.5 rounded-xl border mr-1"
              style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1"
                style={{
                  background: activeTab === 'overview' ? 'var(--accent, #6366f1)' : 'transparent',
                  color: activeTab === 'overview' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Downloads
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1"
                style={{
                  background: activeTab === 'users' ? 'var(--accent, #6366f1)' : 'transparent',
                  color: activeTab === 'users' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Users className="w-3.5 h-3.5" />
                Users{userStats ? ` (${userStats.totalUsers})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('export')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1"
                style={{
                  background: activeTab === 'export' ? 'var(--accent, #6366f1)' : 'transparent',
                  color: activeTab === 'export' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                Export Studio
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowTokenBox((v) => !v)}
              className="btn btn-secondary p-1.5 cursor-pointer"
              title="Optional GitHub API token (5,000 req/hr)"
            >
              <KeyRound className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRefresh?.(true)}
              disabled={loading}
              className="btn btn-secondary px-2.5 py-1.5 text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary p-1.5 cursor-pointer"
              title="Close Dashboard"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Optional GitHub Token Drawer */}
          {showTokenBox && (
            <div
              className="p-3 rounded-xl border space-y-2"
              style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Optional GitHub Token (stored locally on this device)
              </div>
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
                  {tokenSaved && <Check className="w-3.5 h-3.5" />}
                  {tokenSaved ? 'Saved' : 'Save'}
                </button>
              </div>
            </div>
          )}

          {stats?.staleNotice && (
            <div className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-400 flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{stats.staleNotice}</span>
            </div>
          )}

          {activeTab === 'overview' ? (
            <>
              {/* Timeframe & Filters Bar */}
              <div
                className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
              >
                {/* Timeframe Segmented Control */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div
                    className="flex items-center p-0.5 rounded-lg border"
                    style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                  >
                    {TIMEFRAME_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setTimeframe(tab.key)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer"
                        style={{
                          background: timeframe === tab.key ? 'var(--accent, #6366f1)' : 'transparent',
                          color: timeframe === tab.key ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Sub-Range Pills */}
                  {timeframe === 'daily' && (
                    <div className="flex items-center gap-1">
                      {DAILY_RANGES.map((r) => (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() => setDailyRange(r.key)}
                          className="px-2 py-1 rounded-md text-[10px] font-mono font-semibold border cursor-pointer transition-colors"
                          style={{
                            background: dailyRange === r.key ? 'rgba(99, 102, 241, 0.14)' : 'var(--surface-1)',
                            borderColor: dailyRange === r.key ? 'var(--accent, #6366f1)' : 'var(--border-subtle)',
                            color: dailyRange === r.key ? 'var(--accent, #6366f1)' : 'var(--text-tertiary)',
                          }}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {timeframe === 'monthly' && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {MONTHLY_RANGES.map((r) => (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() => setMonthlyRange(r.key)}
                          className="px-2 py-1 rounded-md text-[10px] font-mono font-semibold border cursor-pointer transition-colors"
                          style={{
                            background: monthlyRange === r.key ? 'rgba(99, 102, 241, 0.14)' : 'var(--surface-1)',
                            borderColor: monthlyRange === r.key ? 'var(--accent, #6366f1)' : 'var(--border-subtle)',
                            color: monthlyRange === r.key ? 'var(--accent, #6366f1)' : 'var(--text-tertiary)',
                          }}
                        >
                          {r.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setMonthlyBasis((prev) =>
                            (prev === 'auto' ? analytics.effectiveMonthlyBasis : prev) === 'release' ? 'tracked' : 'release'
                          )
                        }
                        className="px-2 py-1 rounded-md text-[10px] font-medium border cursor-pointer"
                        style={{
                          background: 'var(--surface-1)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                        title="Switch between grouping by Release Month vs Tracked Snapshot Growth"
                      >
                        Mode: {analytics.effectiveMonthlyBasis === 'tracked' ? 'Tracked Growth' : 'By Release Month'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Platform & Version Filters */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setPlatformFilter('all')}
                      className="px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer"
                      style={{
                        background: platformFilter === 'all' ? 'rgba(99, 102, 241, 0.14)' : 'var(--surface-1)',
                        borderColor: platformFilter === 'all' ? 'var(--accent, #6366f1)' : 'var(--border-subtle)',
                        color: platformFilter === 'all' ? 'var(--accent, #6366f1)' : 'var(--text-secondary)',
                      }}
                    >
                      All Platforms
                    </button>
                    {PLATFORM_META.slice(0, 4).map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setPlatformFilter(platformFilter === p.key ? 'all' : p.key)}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer flex items-center gap-1"
                        style={{
                          background: platformFilter === p.key ? 'var(--surface-2)' : 'var(--surface-1)',
                          borderColor: platformFilter === p.key ? p.color : 'var(--border-subtle)',
                          color: platformFilter === p.key ? p.color : 'var(--text-secondary)',
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: p.color }} />
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={versionFilter}
                    onChange={(e) => setVersionFilter(e.target.value)}
                    className="input text-[11px] py-1 px-2.5 w-auto"
                    style={{ background: 'var(--surface-1)' }}
                  >
                    <option value="all">All Versions ({analytics.allReleases.length})</option>
                    {analytics.allReleases.map((r) => (
                      <option key={r.tag} value={r.tag}>
                        {r.tag} ({r.totalDownloads})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 4 Hero KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div
                  className="p-3.5 rounded-xl border"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                    {platformFilter === 'all' && versionFilter === 'all' ? 'Total Downloads' : 'Filtered Downloads'}
                  </div>
                  <div className="text-[26px] font-extrabold font-mono mt-1 leading-none" style={{ color: 'var(--text-primary)' }}>
                    {analytics.filteredTotal.toLocaleString()}
                  </div>
                  <div className="text-[10px] mt-1.5" style={{ color: 'var(--text-tertiary)' }}>
                    {analytics.shareOfAllTime}% of {analytics.allTimeTotal.toLocaleString()} all-time
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-xl border"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                    Daily Velocity
                  </div>
                  <div className="text-[26px] font-extrabold font-mono mt-1 leading-none" style={{ color: 'var(--accent, #6366f1)' }}>
                    {analytics.avgPerDay}
                    <span className="text-[12px] font-medium ml-1" style={{ color: 'var(--text-tertiary)' }}>/day</span>
                  </div>
                  <div className="text-[10px] mt-1.5" style={{ color: 'var(--text-tertiary)' }}>
                    {analytics.todayDelta !== null
                      ? `Today: +${analytics.todayDelta.toLocaleString()} • ${analytics.trackedDaysCount}d tracked`
                      : `Across ${analytics.totalDaysSpan}d live`}
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-xl border"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                    Top Platform
                  </div>
                  <div
                    className="text-[20px] font-extrabold mt-1 leading-tight truncate"
                    style={{ color: topPlatformMeta?.color || 'var(--text-primary)' }}
                  >
                    {analytics.filteredTotal > 0 && topPlatformMeta ? topPlatformMeta.label : '—'}
                  </div>
                  <div className="text-[10px] mt-1.5" style={{ color: 'var(--text-tertiary)' }}>
                    {analytics.filteredTotal > 0
                      ? `${analytics.topPlatformCount.toLocaleString()} downloads (${analytics.topPlatformPct}%)`
                      : 'No downloads in view'}
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-xl border"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                    Top Release &amp; Peak
                  </div>
                  <div className="text-[20px] font-extrabold font-mono mt-1 leading-tight truncate" style={{ color: 'var(--text-primary)' }}>
                    {analytics.topRelease ? analytics.topRelease.tag : '—'}
                  </div>
                  <div className="text-[10px] mt-1.5 truncate" style={{ color: 'var(--text-tertiary)' }}>
                    {analytics.topRelease
                      ? `${analytics.topRelease.filteredDownloads.toLocaleString()} dl • ${analytics.topRelease.downloadsPerDay}/day`
                      : 'No releases'}
                  </div>
                </div>
              </div>

              {/* Primary Time-Series Chart Card */}
              <div
                className="p-4 rounded-xl border space-y-3"
                style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      {analytics.seriesModeLabel}
                      {analytics.peakBucket && analytics.peakBucket.total > 0 && (
                        <span
                          className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
                          style={{
                            background: 'var(--surface-1)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Peak: {analytics.peakBucket.shortLabel} ({analytics.peakBucket.total})
                        </span>
                      )}
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                      {analytics.seriesSubtitle}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div
                      className="flex items-center p-0.5 rounded-lg border"
                      style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setChartStyle('bar')}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer"
                        style={{
                          background: chartStyle === 'bar' ? 'var(--accent, #6366f1)' : 'transparent',
                          color: chartStyle === 'bar' ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        Grouped Bars
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartStyle('line')}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer"
                        style={{
                          background: chartStyle === 'line' ? 'var(--accent, #6366f1)' : 'transparent',
                          color: chartStyle === 'line' ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        Trend Line
                      </button>
                    </div>
                  </div>
                </div>

                <TimeSeriesChart
                  buckets={analytics.buckets}
                  chartStyle={chartStyle}
                  platformFilter={platformFilter}
                />

                {/* Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                  <div className="flex items-center gap-3 flex-wrap">
                    {PLATFORM_META.slice(0, 4).map((p) => (
                      <span key={p.key} className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: p.color }} />
                        {p.label}
                      </span>
                    ))}
                  </div>
                  <span>Hover any point for exact breakdown</span>
                </div>
              </div>

              {/* Two-Column Breakdown: Platform Donut + Version Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left: Platform Share + Installer Format */}
                <div
                  className="p-4 rounded-xl border space-y-4"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      Platform Distribution
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                      Click any platform to cross-filter the entire dashboard
                    </p>
                  </div>

                  <PlatformDonut
                    platformTotals={analytics.platformTotals}
                    total={analytics.filteredTotal}
                    activePlatform={platformFilter}
                    onSelectPlatform={setPlatformFilter}
                  />

                  {/* Package / File Type Breakdown */}
                  {analytics.fileTypes.length > 0 && (
                    <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                        By Installer / Package Format
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {analytics.fileTypes.map((ft) => (
                          <div
                            key={ft.fileType}
                            className="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2"
                            style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                          >
                            <span className="text-[11px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                              {ft.fileType}
                            </span>
                            <span className="text-[11px] font-mono font-bold shrink-0" style={{ color: 'var(--accent, #6366f1)' }}>
                              {ft.downloads} <span className="text-[9px] font-normal" style={{ color: 'var(--text-tertiary)' }}>({ft.pct}%)</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Version Velocity & Performance */}
                <div
                  className="p-4 rounded-xl border space-y-3"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                        Version Performance &amp; Velocity
                      </div>
                      <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                        Downloads, days live, and daily average per release
                      </p>
                    </div>
                    <Layers className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
                  </div>

                  <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
                    {analytics.filteredReleases.map((rel) => {
                      const pctWidth = Math.round(((rel.filteredDownloads || 0) / maxRelDownloads) * 100);
                      return (
                        <div
                          key={rel.id || rel.tag}
                          className="p-2.5 rounded-xl border space-y-1.5"
                          style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[12px] font-bold font-mono" style={{ color: 'var(--text-primary)' }}>
                                {rel.tag}
                              </span>
                              {rel.publishedAt && (
                                <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                                  {rel.publishedAt} ({rel.daysLive}d)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] font-mono" style={{ color: 'var(--accent, #6366f1)' }}>
                                {rel.downloadsPerDay}/day
                              </span>
                              <span
                                className="text-[12px] font-bold font-mono px-2 py-0.5 rounded-md"
                                style={{ background: 'var(--surface-2)', color: 'var(--text-primary)' }}
                              >
                                {rel.filteredDownloads.toLocaleString()}
                              </span>
                            </div>
                          </div>

                          {/* Stacked platform bar for this version */}
                          <div
                            className="w-full h-2 rounded-full overflow-hidden flex"
                            style={{ background: 'var(--surface-2)' }}
                          >
                            {rel.filteredDownloads > 0 &&
                              PLATFORM_KEYS.map((k) => {
                                const c = rel.filteredByPlatform?.[k] || 0;
                                if (c <= 0) return null;
                                const segPct = (c / rel.filteredDownloads) * pctWidth;
                                return (
                                  <div
                                    key={k}
                                    style={{ width: `${segPct}%`, background: PLATFORM_MAP[k]?.color || '#6366f1' }}
                                    title={`${PLATFORM_MAP[k]?.label}: ${c}`}
                                  />
                                );
                              })}
                          </div>

                          <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                            <div className="flex flex-wrap gap-x-2.5 font-mono">
                              <span>Win: {rel.filteredByPlatform.windows || 0}</span>
                              <span>And: {rel.filteredByPlatform.android || 0}</span>
                              <span>Mac: {rel.filteredByPlatform.macos || 0}</span>
                              <span>iOS: {rel.filteredByPlatform.ios || 0}</span>
                            </div>
                            {rel.htmlUrl && (
                              <a
                                href={rel.htmlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 hover:underline"
                                style={{ color: 'var(--accent, #6366f1)' }}
                              >
                                GitHub <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sortable Detailed Asset Table */}
              <div
                className="p-4 rounded-xl border space-y-3"
                style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      Individual Installer / Asset Breakdown ({sortedAssets.length})
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                      Click any column header to sort, or search by version, platform, or filename
                    </p>
                  </div>
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-tertiary)' }} />
                    <input
                      type="text"
                      value={assetSearch}
                      onChange={(e) => setAssetSearch(e.target.value)}
                      placeholder="Filter assets..."
                      className="input w-full pl-8 py-1.5 text-[11px]"
                      style={{ background: 'var(--surface-1)' }}
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                        {[
                          { key: 'name', label: 'Asset Name' },
                          { key: 'version', label: 'Version' },
                          { key: 'platform', label: 'Platform' },
                          { key: 'size', label: 'Size' },
                          { key: 'downloads', label: 'Downloads', right: true },
                        ].map((col) => (
                          <th key={col.key} className={`py-2 px-2 font-semibold ${col.right ? 'text-right' : ''}`}>
                            <button
                              type="button"
                              onClick={() => toggleSort(col.key)}
                              className={`inline-flex items-center gap-1 cursor-pointer hover:opacity-80 ${col.right ? 'ml-auto' : ''}`}
                            >
                              {col.label}
                              <ArrowUpDown className="w-3 h-3 opacity-60" />
                            </button>
                          </th>
                        ))}
                        <th className="py-2 px-2 font-semibold text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedAssets.map((a) => {
                        const pMeta = PLATFORM_MAP[a.platform] || PLATFORM_MAP.other;
                        return (
                          <tr
                            key={`${a.releaseTag}-${a.id || a.name}`}
                            className="border-b last:border-b-0 hover:bg-[var(--surface-1)]/70 transition-colors"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <td className="py-2 px-2 max-w-[260px]">
                              <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }} title={a.name}>
                                {a.name}
                              </div>
                              <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                                {a.fileType}
                              </div>
                            </td>
                            <td className="py-2 px-2 font-mono whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                              {a.releaseTag}
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                                style={{ background: `${pMeta.color}1f`, color: pMeta.color }}
                              >
                                {a.platformLabel}
                              </span>
                            </td>
                            <td className="py-2 px-2 font-mono whitespace-nowrap" style={{ color: 'var(--text-tertiary)' }}>
                              {a.sizeMB || '—'}
                            </td>
                            <td className="py-2 px-2 font-mono font-bold text-right" style={{ color: 'var(--accent, #6366f1)' }}>
                              {a.downloads.toLocaleString()}
                            </td>
                            <td className="py-2 px-2 font-mono text-right" style={{ color: 'var(--text-tertiary)' }}>
                              {a.pctOfTotal}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : activeTab === 'users' ? (
            /* ================================================================
               USERS / SIGNUPS TAB — Owner-Only Live Firestore User Analytics
               ================================================================ */
            <div className="space-y-4">
              {userLoading && !userStats ? (
                <div className="py-12 text-center text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 opacity-60" />
                  Loading registered users from Firestore...
                </div>
              ) : userError && !userStats ? (
                <div
                  className="p-5 rounded-xl border space-y-3 text-center"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <AlertCircle className="w-7 h-7 mx-auto" style={{ color: 'var(--warning, #f59e0b)' }} />
                  <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Unable to Load Live User Signups
                  </div>
                  <p className="text-[11px] max-w-md mx-auto" style={{ color: 'var(--text-tertiary)' }}>
                    {userError.message}
                  </p>
                  {onRefreshUsers && (
                    <button
                      type="button"
                      onClick={onRefreshUsers}
                      className="btn btn-secondary px-3.5 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* 4 Hero KPI Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div
                      className="p-3.5 rounded-xl border"
                      style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--text-tertiary)' }}>
                        <Users className="w-3 h-3" style={{ color: '#10b981' }} />
                        Total Registered Users
                      </div>
                      <div className="text-[26px] font-extrabold font-mono mt-1 leading-none" style={{ color: 'var(--text-primary)' }}>
                        {(userStats?.totalUsers || 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] mt-1.5" style={{ color: '#10b981' }}>
                        {userStats?.deletedUsers > 0
                          ? `${userStats.activeUsers} active • ${userStats.deletedUsers} deleted`
                          : 'All signed-up accounts'}
                      </div>
                    </div>

                    <div
                      className="p-3.5 rounded-xl border"
                      style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--text-tertiary)' }}>
                        <UserPlus className="w-3 h-3" style={{ color: 'var(--accent, #6366f1)' }} />
                        New Today
                      </div>
                      <div className="text-[26px] font-extrabold font-mono mt-1 leading-none" style={{ color: 'var(--accent, #6366f1)' }}>
                        +{(userStats?.signupsToday || 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] mt-1.5" style={{ color: 'var(--text-tertiary)' }}>
                        Last 7d: +{(userStats?.signupsLast7d || 0).toLocaleString()}
                      </div>
                    </div>

                    <div
                      className="p-3.5 rounded-xl border"
                      style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                        Last 30 Days
                      </div>
                      <div className="text-[26px] font-extrabold font-mono mt-1 leading-none" style={{ color: 'var(--text-primary)' }}>
                        +{(userStats?.signupsLast30d || 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] mt-1.5" style={{ color: 'var(--text-tertiary)' }}>
                        {userStats?.totalUsers
                          ? `${Math.round(((userStats.signupsLast30d || 0) / userStats.totalUsers) * 100)}% of total users`
                          : '0% of total'}
                      </div>
                    </div>

                    <div
                      className="p-3.5 rounded-xl border"
                      style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                        Active Creators
                      </div>
                      <div className="text-[26px] font-extrabold font-mono mt-1 leading-none" style={{ color: 'var(--text-primary)' }}>
                        {(userStats?.activeCreators || 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] mt-1.5" style={{ color: 'var(--text-tertiary)' }}>
                        {(userStats?.totalImagesGenerated || 0).toLocaleString()} images generated
                      </div>
                    </div>
                  </div>

                  {/* Signups Over Time Chart */}
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          User Signups Over Time
                        </div>
                        <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                          New account registrations grouped by {userTimeframe}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <div
                          className="flex items-center p-0.5 rounded-lg border"
                          style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)' }}
                        >
                          {[
                            { key: 'daily', label: 'Daily' },
                            { key: 'monthly', label: 'Monthly' },
                            { key: 'yearly', label: 'Yearly' },
                          ].map((tf) => (
                            <button
                              key={tf.key}
                              type="button"
                              onClick={() => setUserTimeframe(tf.key)}
                              className="px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer"
                              style={{
                                background: userTimeframe === tf.key ? 'var(--accent, #6366f1)' : 'transparent',
                                color: userTimeframe === tf.key ? '#ffffff' : 'var(--text-secondary)',
                              }}
                            >
                              {tf.label}
                            </button>
                          ))}
                        </div>
                        {userTimeframe === 'daily' && (
                          <div className="flex items-center gap-1">
                            {DAILY_RANGES.map((r) => (
                              <button
                                key={r.key}
                                type="button"
                                onClick={() => setUserRange(r.key)}
                                className="px-2 py-1 rounded-md text-[10px] font-mono font-semibold border cursor-pointer"
                                style={{
                                  background: userRange === r.key ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface-1)',
                                  borderColor: userRange === r.key ? '#10b981' : 'var(--border-subtle)',
                                  color: userRange === r.key ? '#10b981' : 'var(--text-tertiary)',
                                }}
                              >
                                {r.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const maxVal = Math.max(1, ...userBuckets.map((b) => b.count || 0));
                      const labelStep = userBuckets.length > 16 ? Math.ceil(userBuckets.length / 10) : userBuckets.length > 10 ? 2 : 1;
                      const hoveredBucket = userHoverIdx !== null ? userBuckets[userHoverIdx] : null;
                      return (
                        <div className="relative pt-4">
                          {hoveredBucket && (
                            <div
                              className="absolute top-0 right-0 px-2.5 py-1 rounded-lg border text-[10px] font-mono"
                              style={{
                                background: 'var(--surface-1)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {hoveredBucket.label}: <strong style={{ color: '#10b981' }}>{hoveredBucket.count}</strong> signup{hoveredBucket.count === 1 ? '' : 's'}
                            </div>
                          )}
                          <div className="flex items-end gap-1 h-36 pt-3">
                            {userBuckets.map((b, i) => {
                              const pct = b.count > 0 ? Math.max(8, Math.round((b.count / maxVal) * 100)) : 3;
                              const showLbl = i % labelStep === 0 || i === userBuckets.length - 1;
                              return (
                                <div
                                  key={b.key}
                                  className="flex-1 flex flex-col items-center gap-1 min-w-0 cursor-pointer"
                                  onMouseEnter={() => setUserHoverIdx(i)}
                                  onMouseLeave={() => setUserHoverIdx(null)}
                                >
                                  <span className="text-[9px] font-mono leading-none" style={{ color: b.count > 0 ? 'var(--text-secondary)' : 'transparent' }}>
                                    {b.count}
                                  </span>
                                  <div className="w-full h-24 flex items-end justify-center">
                                    <div
                                      className="w-full max-w-[26px] rounded-t-md transition-all duration-200"
                                      style={{
                                        height: `${pct}%`,
                                        background: b.count > 0 ? '#10b981' : 'var(--border-subtle)',
                                        opacity: userHoverIdx === null || userHoverIdx === i ? (b.count > 0 ? 0.9 : 0.4) : 0.4,
                                      }}
                                    />
                                  </div>
                                  <span className="text-[9px] truncate w-full text-center" style={{ color: showLbl ? 'var(--text-tertiary)' : 'transparent' }}>
                                    {b.shortLabel}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Registered Users Table + Quick Export */}
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          Registered Accounts ({filteredUsers.length})
                        </div>
                        <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                          Live directory from Firestore • Owner view only
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="relative w-48">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-tertiary)' }} />
                          <input
                            type="text"
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                            placeholder="Search name or email..."
                            className="input w-full pl-8 py-1.5 text-[11px]"
                            style={{ background: 'var(--surface-1)' }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleExportUsers('csv')}
                          className="btn btn-secondary px-2.5 py-1.5 text-[10.5px] flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportUsers('json')}
                          className="btn btn-secondary px-2.5 py-1.5 text-[10.5px] flex items-center gap-1 cursor-pointer"
                        >
                          <FileJson className="w-3.5 h-3.5" />
                          JSON
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                            {[
                              { key: 'name', label: 'User' },
                              { key: 'email', label: 'Email' },
                              { key: 'createdAt', label: 'Signed Up' },
                              { key: 'generatedCount', label: 'Images', right: true },
                            ].map((col) => (
                              <th key={col.key} className={`py-2 px-2 font-semibold ${col.right ? 'text-right' : ''}`}>
                                <button
                                  type="button"
                                  onClick={() => toggleUserSort(col.key)}
                                  className={`inline-flex items-center gap-1 cursor-pointer hover:opacity-80 ${col.right ? 'ml-auto' : ''}`}
                                >
                                  {col.label}
                                  <ArrowUpDown className="w-3 h-3 opacity-60" />
                                </button>
                              </th>
                            ))}
                            <th className="py-2 px-2 font-semibold text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredUsers.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                                No matching users found.
                              </td>
                            </tr>
                          ) : (
                            filteredUsers.map((u) => (
                              <tr
                                key={u.id}
                                className="border-b last:border-b-0 hover:bg-[var(--surface-1)]/70 transition-colors"
                                style={{ borderColor: 'var(--border-subtle)', opacity: u.deleted ? 0.72 : 1 }}
                              >
                                <td className="py-2 px-2 font-medium" style={{ color: 'var(--text-primary)' }}>
                                  <div className="flex items-center gap-2">
                                    <UserAvatar src={u.avatar} name={u.name} />
                                    <span className={`truncate max-w-[160px] ${u.deleted ? 'line-through' : ''}`}>{u.name}</span>
                                  </div>
                                </td>
                                <td className="py-2 px-2 font-mono text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                                  {u.email || '—'}
                                </td>
                                <td className="py-2 px-2 whitespace-nowrap text-[10.5px]" style={{ color: 'var(--text-tertiary)' }}>
                                  {u.createdAt
                                    ? new Date(u.createdAt).toLocaleDateString(undefined, {
                                        year: 'numeric',
                                        month: 'short',
                                        day: 'numeric',
                                      })
                                    : 'Legacy'}
                                </td>
                                <td className="py-2 px-2 font-mono font-bold text-right" style={{ color: 'var(--accent, #6366f1)' }}>
                                  {u.generatedCount.toLocaleString()}
                                </td>
                                <td className="py-2 px-2 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    disabled={togglingUid === u.id}
                                    onClick={() => handleToggleUserDeleted(u)}
                                    title={u.deleted ? 'Click to mark as Active' : 'Click to mark as Deleted (removed from Auth)'}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold border cursor-pointer transition-opacity hover:opacity-85 disabled:opacity-40"
                                    style={
                                      u.deleted
                                        ? {
                                            background: 'rgba(244, 63, 94, 0.12)',
                                            borderColor: 'rgba(244, 63, 94, 0.35)',
                                            color: '#f43f5e',
                                          }
                                        : {
                                            background: 'rgba(16, 185, 129, 0.12)',
                                            borderColor: 'rgba(16, 185, 129, 0.3)',
                                            color: '#10b981',
                                          }
                                    }
                                  >
                                    {u.deleted ? 'Deleted' : 'Active'}
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* ================================================================
               EXPORT STUDIO TAB — Choose Exact Format, Scope, Sections & Columns
               ================================================================ */
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left: Export Builder Options */}
                <div
                  className="p-4 rounded-xl border space-y-4"
                  style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4" style={{ color: 'var(--accent, #6366f1)' }} />
                    <div>
                      <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                        Custom Data Export
                      </div>
                      <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                        Pick the exact format, timeframe, sections, and columns you want
                      </p>
                    </div>
                  </div>

                  {/* Format Selector */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: 'var(--text-tertiary)' }}>
                      1. Export Format
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { key: 'csv', label: 'CSV', sub: 'Excel / Sheets', icon: FileSpreadsheet },
                        { key: 'json', label: 'JSON', sub: 'Structured', icon: FileJson },
                        { key: 'markdown', label: 'Markdown', sub: 'Report (.md)', icon: FileText },
                      ].map((fmt) => {
                        const Icon = fmt.icon;
                        const active = exportFormat === fmt.key;
                        return (
                          <button
                            key={fmt.key}
                            type="button"
                            onClick={() => setExportFormat(fmt.key)}
                            className="p-2.5 rounded-xl border text-left transition-all cursor-pointer"
                            style={{
                              background: active ? 'rgba(99, 102, 241, 0.12)' : 'var(--surface-1)',
                              borderColor: active ? 'var(--accent, #6366f1)' : 'var(--border-subtle)',
                            }}
                          >
                            <Icon className="w-4 h-4 mb-1" style={{ color: active ? 'var(--accent, #6366f1)' : 'var(--text-secondary)' }} />
                            <div className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>{fmt.label}</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>{fmt.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scope & Timeframe */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: 'var(--text-tertiary)' }}>
                      2. Data Scope &amp; Timeframe
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { key: 'filtered', label: `Active Filters (${platformFilter} / ${versionFilter})` },
                        { key: 'all', label: 'All Data (Unfiltered)' },
                      ].map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => setExportScope(s.key)}
                          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer"
                          style={{
                            background: exportScope === s.key ? 'rgba(99, 102, 241, 0.14)' : 'var(--surface-1)',
                            borderColor: exportScope === s.key ? 'var(--accent, #6366f1)' : 'var(--border-subtle)',
                            color: exportScope === s.key ? 'var(--accent, #6366f1)' : 'var(--text-secondary)',
                          }}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>Timeline granularity:</span>
                      {TIMEFRAME_TABS.map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setTimeframe(t.key)}
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer"
                          style={{
                            background: timeframe === t.key ? 'var(--accent, #6366f1)' : 'var(--surface-1)',
                            borderColor: timeframe === t.key ? 'var(--accent, #6366f1)' : 'var(--border-subtle)',
                            color: timeframe === t.key ? '#ffffff' : 'var(--text-secondary)',
                          }}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sections Checkboxes */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider block" style={{ color: 'var(--text-tertiary)' }}>
                      3. Sections to Include
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {[
                        { key: 'includeSummary', label: 'Executive Summary & KPIs' },
                        { key: 'includeTimeline', label: `Timeline (${timeframe.toUpperCase()})` },
                        { key: 'includePlatforms', label: 'Platform & Format Shares' },
                        { key: 'includeVersions', label: 'Per-Version & Velocity' },
                        { key: 'includeAssets', label: 'Individual Asset Details' },
                      ].map((sec) => (
                        <label
                          key={sec.key}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-lg border cursor-pointer text-[11px]"
                          style={{ background: 'var(--surface-1)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                        >
                          <input
                            type="checkbox"
                            checked={exportSections[sec.key]}
                            onChange={() => toggleSection(sec.key)}
                            className="accent-indigo-500 cursor-pointer"
                          />
                          <span>{sec.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Asset Columns Picker */}
                  {exportSections.includeAssets && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                          4. Asset Columns
                        </label>
                        <div className="flex items-center gap-2 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setSelectedCols(EXPORT_ASSET_COLUMNS.map((c) => c.key))}
                            className="underline cursor-pointer"
                            style={{ color: 'var(--accent, #6366f1)' }}
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedCols(['version', 'assetName', 'platform', 'downloads'])}
                            className="underline cursor-pointer"
                            style={{ color: 'var(--text-tertiary)' }}
                          >
                            Minimal
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {EXPORT_ASSET_COLUMNS.map((col) => {
                          const active = selectedCols.includes(col.key);
                          return (
                            <button
                              key={col.key}
                              type="button"
                              onClick={() => toggleCol(col.key)}
                              className="px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors"
                              style={{
                                background: active ? 'rgba(99, 102, 241, 0.14)' : 'var(--surface-1)',
                                borderColor: active ? 'var(--accent, #6366f1)' : 'var(--border-subtle)',
                                color: active ? 'var(--accent, #6366f1)' : 'var(--text-tertiary)',
                              }}
                            >
                              {active ? '✓ ' : ''}{col.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Live Preview + Export Actions + Snapshot Backup */}
                <div className="flex flex-col gap-4">
                  <div
                    className="p-4 rounded-xl border flex-1 flex flex-col space-y-3"
                    style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                        Live Export Preview
                      </div>
                      {exportPreview && (
                        <span className="text-[10px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                          {exportPreview.filename} • {(new Blob([exportPreview.content]).size / 1024).toFixed(1)} KB
                        </span>
                      )}
                    </div>

                    <pre
                      className="flex-1 min-h-[210px] max-h-[300px] overflow-auto p-3 rounded-lg border text-[10px] font-mono leading-relaxed whitespace-pre"
                      style={{
                        background: 'var(--surface-1)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {exportPreview
                        ? exportPreview.content.replace(/^\uFEFF/, '').split('\n').slice(0, 32).join('\n')
                        : 'Select at least one section to preview.'}
                    </pre>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadExport}
                        className="btn btn-primary flex-1 py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Download {exportFormat.toUpperCase()}
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyExport}
                        className="btn btn-secondary px-3.5 py-2 text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedNotice ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        {copiedNotice ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    {downloadedNotice && (
                      <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" /> {downloadedNotice}
                      </div>
                    )}
                  </div>

                  {/* Daily Snapshot History Backup / Restore */}
                  <div
                    className="p-4 rounded-xl border space-y-2.5"
                    style={{ background: 'var(--surface-0)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Database className="w-4 h-4" style={{ color: 'var(--accent, #6366f1)' }} />
                        <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          Daily Snapshot History ({analytics.trackedDaysCount}d)
                        </span>
                      </div>
                      <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                        Since {analytics.firstTrackedDate}
                      </span>
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                      HappyGen records a daily snapshot automatically whenever you open the app as Owner. Export a backup to transfer your daily/monthly history to another device.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleBackupSnapshots}
                        className="btn btn-secondary flex-1 py-1.5 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Backup History (.json)
                      </button>
                      <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        className="btn btn-secondary flex-1 py-1.5 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Restore / Merge (.json)
                      </button>
                      <input
                        ref={importInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={handleImportSnapshotsFile}
                        className="hidden"
                      />
                    </div>
                    {snapshotStatus && (
                      <div className="text-[11px]" style={{ color: 'var(--accent, #6366f1)' }}>
                        {snapshotStatus}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
