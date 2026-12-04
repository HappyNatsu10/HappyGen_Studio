import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Info,
  Lightbulb,
  X,
  Copy,
  Check,
  MessageSquare,
  Settings,
  Terminal,
  RotateCw,
  ChevronDown,
  ChevronUp,
  Cpu,
  WifiOff,
  HardDrive,
  Clock,
  Key,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import { parseAppError } from '../../utils/errorHandler';
import { flushVRAM } from '../../services/aiService';
import useAppStore from '../../store/useAppStore';

const SEVERITY_STYLES = {
  info: {
    bg: 'rgba(30, 41, 59, 0.92)',
    border: 'rgba(99, 102, 241, 0.45)',
    shadow: '0 8px 28px rgba(0, 0, 0, 0.35), 0 0 14px rgba(99, 102, 241, 0.14)',
    iconBg: 'rgba(99, 102, 241, 0.18)',
    iconBorder: 'rgba(99, 102, 241, 0.35)',
    tipBg: 'rgba(15, 23, 42, 0.75)',
    tipBorder: 'rgba(99, 102, 241, 0.25)',
    tipLabel: '#a5b4fc',
    tipText: '#e2e8f0',
  },
  warning: {
    bg: '#1c160c',
    border: 'rgba(245, 158, 11, 0.45)',
    shadow: '0 8px 28px rgba(0, 0, 0, 0.38), 0 0 14px rgba(245, 158, 11, 0.14)',
    iconBg: 'rgba(245, 158, 11, 0.16)',
    iconBorder: 'rgba(245, 158, 11, 0.35)',
    tipBg: '#271e0f',
    tipBorder: 'rgba(245, 158, 11, 0.25)',
    tipLabel: '#fcd34d',
    tipText: '#fde68a',
  },
  error: {
    bg: '#190e13',
    border: 'rgba(248, 113, 113, 0.45)',
    shadow: '0 8px 30px rgba(0, 0, 0, 0.4), 0 0 15px rgba(239, 68, 68, 0.15)',
    iconBg: 'rgba(239, 68, 68, 0.15)',
    iconBorder: 'rgba(239, 68, 68, 0.3)',
    tipBg: '#24141a',
    tipBorder: 'rgba(248, 113, 113, 0.25)',
    tipLabel: '#fcd34d',
    tipText: '#fed7aa',
  },
};

export default function ErrorCard({
  error,
  onDismiss,
  onRetry,
  compact = false,
  className = '',
}) {
  const { i18n } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(null);
  const [flushing, setFlushing] = useState(false);
  const [flushStatus, setFlushStatus] = useState('');
  const { setShowBackendModal, openFeedbackModal, setActiveTab } = useAppStore();

  if (!error) return null;

  const parsed = parseAppError(error);
  if (!parsed) return null;

  const palette = SEVERITY_STYLES[parsed.severity || 'error'] || SEVERITY_STYLES.error;
  const detailsOpen = showDetails === null ? parsed.isDev : showDetails;
  const guideLang = ['en', 'es', 'fr', 'ja', 'ko', 'zh'].includes((i18n?.language || 'en').slice(0, 2).toLowerCase())
    ? (i18n?.language || 'en').slice(0, 2).toLowerCase()
    : 'en';
  const guideUrl = `https://happygenstudio.online/walkthrough?lang=${guideLang}`;

  const handleCopyDetails = () => {
    const textToCopy = `[${parsed.type}] ${parsed.title}\nError: ${parsed.rawError}${parsed.rawStack ? `\n\nStack:\n${parsed.rawStack}` : ''}`;
    try {
      navigator.clipboard?.writeText(textToCopy);
    } catch {
      // ignore clipboard errors on restricted contexts
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReport = () => {
    const reportTemplate = `[Automated Error Report]\n\nType: ${parsed.type}\nTitle: ${parsed.title}\nMessage: ${parsed.rawError}\n\nStack:\n${parsed.rawStack || 'N/A'}`;
    if (openFeedbackModal) {
      openFeedbackModal(reportTemplate);
    } else {
      useAppStore.getState().setShowFeedbackModal?.(true);
    }
  };

  const handleQuickFlushVram = async () => {
    setFlushing(true);
    setFlushStatus('');
    try {
      await flushVRAM();
      setFlushStatus('VRAM cleared! Ready to retry.');
    } catch {
      setFlushStatus('Could not reach backend to flush VRAM.');
    } finally {
      setFlushing(false);
    }
  };

  const getIcon = () => {
    switch (parsed.type) {
      case 'gpu_oom':
        return <Cpu className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />;
      case 'disk_full':
        return <HardDrive className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />;
      case 'backend_offline':
      case 'tunnel_expired':
      case 'offline':
        return <WifiOff className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />;
      case 'timeout':
      case 'rate_limit':
      case 'server_busy':
        return <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />;
      case 'auth_required':
      case 'hf_auth_required':
        return <Key className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />;
      case 'missing_input':
        return <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />;
      default:
        return (
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 ${parsed.severity === 'warning' ? 'text-amber-400' : 'text-rose-400'}`}
          />
        );
    }
  };

  return (
    <div
      role="alert"
      className={`w-full shrink-0 rounded-2xl border shadow-2xl transition-all duration-200 ${className}`}
      style={{
        background: palette.bg,
        borderColor: palette.border,
        boxShadow: palette.shadow,
      }}
    >
      {/* Top Banner for Development Environment */}
      {parsed.isDev && (
        <div
          className="rounded-t-2xl border-b px-3.5 py-1.5 flex items-center justify-between text-[11px] font-mono"
          style={{
            background: 'rgba(245, 158, 11, 0.15)',
            borderColor: 'rgba(245, 158, 11, 0.25)',
            color: '#fcd34d',
          }}
        >
          <div className="flex items-center gap-1.5 font-bold">
            <Terminal className="w-3.5 h-3.5" />
            <span>DEV MODE • {parsed.type}</span>
          </div>
          <span
            className="text-[10px] px-2 py-0.5 rounded font-semibold"
            style={{ background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24' }}
          >
            Dev Area Only
          </span>
        </div>
      )}

      <div className={`${compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3.5'}`}>
        {/* Header: Icon, Title, and Dismiss */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div
              className="p-2 rounded-xl shrink-0"
              style={{ background: palette.iconBg, border: `1px solid ${palette.iconBorder}` }}
            >
              {getIcon()}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-[14px] font-bold tracking-tight leading-snug" style={{ color: '#ffffff' }}>
                {parsed.title}
              </h4>
              <p className="text-[12.5px] mt-1 leading-relaxed break-words" style={{ color: '#e2e8f0' }}>
                {parsed.message}
              </p>
            </div>
          </div>

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
              style={{ background: 'rgba(255, 255, 255, 0.05)' }}
              title="Dismiss alert"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* How to fix it section */}
        {parsed.solution && (
          <div
            className="p-3 rounded-xl border flex items-start gap-2.5 text-[12px]"
            style={{
              background: palette.tipBg,
              borderColor: palette.tipBorder,
            }}
          >
            <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <span className="font-bold block text-[11px] uppercase tracking-wider" style={{ color: palette.tipLabel }}>
                How to fix this:
              </span>
              <p className="text-[12px] leading-relaxed" style={{ color: palette.tipText }}>
                {parsed.solution}
              </p>
              {flushStatus && (
                <p className="text-[11px] font-medium text-emerald-400 pt-1">{flushStatus}</p>
              )}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {onRetry && parsed.type !== 'missing_input' && (
            <button
              type="button"
              onClick={onRetry}
              className="btn text-[11px] py-1.5 px-3 flex items-center gap-1.5 cursor-pointer font-semibold rounded-lg"
              style={{ background: 'rgba(255, 255, 255, 0.1)', color: '#ffffff', border: '1px solid rgba(255, 255, 255, 0.15)' }}
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}

          {parsed.actionType === 'flush_vram' && (
            <button
              type="button"
              onClick={handleQuickFlushVram}
              disabled={flushing}
              className="btn text-[11px] py-1.5 px-3.5 flex items-center gap-1.5 cursor-pointer font-bold rounded-lg shadow-md disabled:opacity-60"
              style={{ background: '#d97706', color: '#ffffff' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{flushing ? 'Flushing VRAM...' : 'Flush VRAM'}</span>
            </button>
          )}

          {parsed.actionType === 'backend' && (
            <button
              type="button"
              onClick={() => setShowBackendModal?.(true)}
              className="btn text-[11px] py-1.5 px-3.5 flex items-center gap-1.5 cursor-pointer font-bold rounded-lg shadow-md"
              style={{ background: 'var(--accent, #6366f1)', color: '#ffffff' }}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>
                {parsed.type === 'auth_required'
                  ? 'Configure CivitAI Key'
                  : parsed.type === 'hf_auth_required'
                  ? 'Configure HuggingFace Token'
                  : 'Configure Backend'}
              </span>
            </button>
          )}

          {parsed.showGuideLink && (
            <a
              href={guideUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn text-[11px] py-1.5 px-3 flex items-center gap-1.5 cursor-pointer font-semibold rounded-lg"
              style={{ background: 'rgba(139, 92, 246, 0.18)', color: '#e9d5ff', border: '1px solid rgba(139, 92, 246, 0.35)' }}
            >
              <PlayCircle className="w-3.5 h-3.5" />
              <span>Watch Setup Video</span>
            </a>
          )}

          {parsed.actionType === 'settings' && (
            <button
              type="button"
              onClick={() => setActiveTab?.('settings')}
              className="btn text-[11px] py-1.5 px-3.5 flex items-center gap-1.5 cursor-pointer font-bold rounded-lg shadow-md"
              style={{ background: 'var(--accent, #6366f1)', color: '#ffffff' }}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Open Settings</span>
            </button>
          )}

          {!parsed.canUserFix && (
            <button
              type="button"
              onClick={handleReport}
              className="btn text-[11px] py-1.5 px-3.5 flex items-center gap-1.5 cursor-pointer rounded-lg text-white font-bold shadow-md"
              style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Report Issue to Developer</span>
            </button>
          )}

          {parsed.type !== 'missing_input' && (
            <button
              type="button"
              onClick={handleCopyDetails}
              className="text-[11px] text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-white/10 hover:bg-white/10 transition-colors cursor-pointer flex items-center gap-1 ml-auto"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy Error'}</span>
            </button>
          )}
        </div>

        {/* Collapsible Technical Details (expanded by default in Dev, collapsed in Production) */}
        {parsed.type !== 'missing_input' && parsed.rawError && (
          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowDetails(!detailsOpen)}
              className="flex items-center justify-between w-full text-[10px] uppercase font-mono tracking-wider text-slate-400 hover:text-slate-200 cursor-pointer py-1"
            >
              <span>{parsed.isDev ? 'Raw Exception & Stack Trace' : 'Technical Details'}</span>
              {detailsOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {detailsOpen && (
              <div
                className="mt-2 p-3 rounded-xl font-mono text-[11px] overflow-x-auto max-h-48 leading-relaxed select-all border"
                style={{ background: '#0a0507', borderColor: 'rgba(255, 255, 255, 0.1)', color: '#fca5a5' }}
              >
                <div className="font-bold text-rose-400 mb-1.5 break-words">{parsed.rawError}</div>
                {parsed.isDev && parsed.rawStack && (
                  <pre className="text-[10.5px] text-slate-400 whitespace-pre-wrap">{parsed.rawStack}</pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
