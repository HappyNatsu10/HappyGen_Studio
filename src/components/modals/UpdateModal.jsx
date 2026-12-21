import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUpdateStore } from '../../store/useUpdateStore';
import { 
  Sparkles, 
  DownloadCloud, 
  CheckCircle2, 
  X, 
  ArrowRight, 
  ShieldCheck, 
  Clock, 
  HardDrive, 
  RotateCw, 
  Zap, 
  ChevronRight,
  Layers,
  Wrench,
  Check,
  FolderOpen,
  Play
} from 'lucide-react';

export default function UpdateModal() {
  const { t } = useTranslation();
  const { 
    showModal, 
    modalMode, 
    releaseInfo, 
    currentVersion, 
    latestVersion, 
    installing, 
    installProgress, 
    installStatusText, 
    downloadedInfo,
    startInstall, 
    closeModal 
  } = useUpdateStore();

  const [activeTab, setActiveTab] = useState('highlights');

  if (!showModal || !releaseInfo) return null;

  const whatsNew = releaseInfo.whatsNew || {};
  const isPostInstall = modalMode === 'post-install';
  const isInstalling = modalMode === 'installing';
  const isDownloaded = modalMode === 'downloaded';

  const summaryText = whatsNew.summary || t('updates.summaryDefault', 'Explore the newest features, enhancements, and optimizations.');

  const highlightsList = Array.isArray(whatsNew.highlights) && whatsNew.highlights.length > 0
    ? whatsNew.highlights
    : [
        t('updates.h1', 'Full Hires. fix upscaling with 5 upscalers and T4-safe tiling'),
        t('updates.h2', 'CodeFormer & Crop-and-Paste ADetailer Face Fix'),
        t('updates.h3', '105+ searchable world languages with full RTL support'),
        t('updates.h4', '10-second Colab & Kaggle setup with zero browser lag'),
        t('updates.h5', 'Anima DiT bfloat16 fix and faster model hot-swapping')
      ];

  const sections = Array.isArray(whatsNew.sections) ? whatsNew.sections : [];
  const extractedFeatures = sections
    .filter(s => !/highlight|fix|bug|resolved/i.test(s?.title || ''))
    .flatMap(s => s?.items || []);
  const extractedFixes = sections
    .filter(s => /fix|bug|resolved/i.test(s?.title || ''))
    .flatMap(s => s?.items || []);

  const featuresList = Array.isArray(whatsNew.features) && whatsNew.features.length > 0
    ? whatsNew.features
    : extractedFeatures.length > 0
    ? extractedFeatures
    : [
        t('updates.f1', 'Prompt Weight Guide helper with one-click Compel weight controls'),
        t('updates.f2', 'Upgraded WD14 v3 + BLIP Image-to-Prompt engine with keepalive streaming'),
        t('updates.f3', 'Refined showcase, interactive guides, and platform installers')
      ];

  const fixesList = Array.isArray(whatsNew.fixes) && whatsNew.fixes.length > 0
    ? whatsNew.fixes
    : extractedFixes.length > 0
    ? extractedFixes
    : [
        t('updates.fix1', 'Fixed Anima DiT returning black images on Tesla T4 GPUs'),
        t('updates.fix2', 'Eliminated Colab & Kaggle editor freezes and BasicSR Python 3.13 crashes'),
        t('updates.fix3', 'Fixed Hires. fix panel collapse and translation rate-limit fallbacks')
      ];

  const getStatusText = () => {
    if (!installStatusText) return t('updates.downloadingProgress', 'Processing update package...');
    if (installStatusText.startsWith('Downloading:')) return installStatusText;
    if (installProgress < 30) return t('updates.statusConnecting', installStatusText);
    if (installProgress < 92) return t('updates.statusDownloading', installStatusText);
    if (installProgress < 98) return t('updates.statusVerifying', installStatusText);
    return t('updates.statusLaunching', installStatusText);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{ 
          background: 'var(--surface-0, #0c0d14)', 
          borderColor: 'var(--border-default, rgba(255,255,255,0.12))' 
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Gradient Accent Line */}
        <div
          className="h-1.5 w-full"
          style={{ background: 'linear-gradient(90deg, var(--accent, #6366f1), #6366f1, #ec4899)' }}
        />

        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b flex items-start justify-between gap-3" style={{ borderColor: 'var(--border-subtle, rgba(255,255,255,0.08))' }}>
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase flex items-center gap-1.5 border"
                style={
                  isPostInstall
                    ? { background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.35)' }
                    : isDownloaded
                    ? { background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.35)' }
                    : isInstalling
                    ? { background: 'rgba(245, 158, 11, 0.14)', color: '#d97706', borderColor: 'rgba(245, 158, 11, 0.35)' }
                    : { background: 'rgba(99, 102, 241, 0.14)', color: 'var(--accent, #6366f1)', borderColor: 'rgba(99, 102, 241, 0.35)' }
                }
              >
                {isPostInstall ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    {t('updates.badgeUpdated', 'Successfully Updated')}
                  </>
                ) : isDownloaded ? (
                  <>
                    <DownloadCloud className="w-3 h-3" />
                    {downloadedInfo?.launched
                      ? t('updates.badgeLaunched', 'Installer Launched')
                      : t('updates.badgeDownloaded', 'Installer Downloaded')}
                  </>
                ) : isInstalling ? (
                  <>
                    <RotateCw className="w-3 h-3 animate-spin" />
                    {t('updates.badgeInstalling', 'Downloading Update')}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3 h-3" />
                    {t('updates.badgeNew', 'New Update Available')}
                  </>
                )}
              </span>
              <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                v{releaseInfo.version || latestVersion}
              </span>
            </div>

            <h2 className="text-[18px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {isPostInstall
                ? `${t('updates.whatsNewIn', "What's New in")} HappyGen Studio v${releaseInfo.version || latestVersion}`
                : isDownloaded
                ? (downloadedInfo?.launched
                  ? `Finish Installing HappyGen Studio v${releaseInfo.version || latestVersion}`
                  : `Run Installer to Finish Updating to v${releaseInfo.version || latestVersion}`)
                : isInstalling
                ? `${t('updates.installingTitle', 'Downloading HappyGen Studio')} v${releaseInfo.version || latestVersion}`
                : releaseInfo.releaseName || `HappyGen Studio v${releaseInfo.version || latestVersion}`}
            </h2>

            {!isInstalling && (
              <p className="text-[12px] line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                {summaryText}
              </p>
            )}
          </div>

          {!isInstalling && (
            <button 
              onClick={closeModal}
              className="p-1.5 rounded-lg transition-colors cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-2)] shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Metadata pill bar (Version, Date, Size) */}
          {!isInstalling && (
            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl border text-[11px]"
              style={{ background: 'var(--surface-1)', borderColor: 'var(--border-default)' }}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent, #6366f1)' }} />
                <div className="min-w-0">
                  <span className="block text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>{t('updates.installed', 'Installed')}</span>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>v{currentVersion}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>{t('updates.released', 'Released')}</span>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{releaseInfo.releaseDate || t('updates.recent', 'Recent')}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <HardDrive className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>{t('updates.packageSize', 'Size')}</span>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{releaseInfo.downloadSize || 'Latest'}</span>
                </div>
              </div>
            </div>
          )}

          {/* DOWNLOADED / READY TO INSTALL STATE */}
          {isDownloaded ? (
            <div className="py-5 space-y-4 text-center">
              <div
                className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center border"
                style={{ background: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.35)', color: '#10b981' }}
              >
                <DownloadCloud className="w-8 h-8" />
              </div>

              <div className="space-y-1.5">
                <div className="text-[15px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {downloadedInfo?.launched
                    ? (downloadedInfo?.willQuit
                      ? 'Installer launched — closing app to upgrade...'
                      : 'Installer launched!')
                    : 'Update downloaded to your Downloads folder'}
                </div>
                <p className="text-[12px] leading-relaxed max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
                  {downloadedInfo?.launched
                    ? `Follow the ${downloadedInfo?.fileName || 'installer'} setup window to complete upgrading from v${currentVersion} to v${releaseInfo.version || latestVersion}.`
                    : `Open ${downloadedInfo?.fileName || releaseInfo.fileName || 'the downloaded installer'} from your Downloads folder to finish upgrading from v${currentVersion} to v${releaseInfo.version || latestVersion}.`}
                </p>
              </div>

              {downloadedInfo?.fileName && (
                <div
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-mono"
                  style={{ background: 'var(--surface-1)', borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}
                >
                  <HardDrive className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent, #6366f1)' }} />
                  <span className="truncate max-w-[320px]">{downloadedInfo.fileName}</span>
                </div>
              )}
            </div>
          ) : isInstalling ? (
            <div className="py-8 space-y-6 text-center">
              <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full animate-ping opacity-40" style={{ background: 'var(--accent, #6366f1)' }} />
                <div
                  className="relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
                  style={{ background: 'linear-gradient(135deg, var(--accent, #6366f1), #6366f1)' }}
                >
                  <DownloadCloud className="w-8 h-8 text-white animate-bounce" />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[28px] font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  {installProgress}%
                </div>
                <div className="text-[13px] font-medium" style={{ color: 'var(--accent, #6366f1)' }}>
                  {getStatusText()}
                </div>
                <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {t('updates.keepAppOpen', 'Please keep the studio open while the update installs.')}
                </p>
              </div>

              {/* Progress Bar */}
              <div
                className="w-full rounded-full h-2.5 overflow-hidden border"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border-default)' }}
              >
                <div 
                  className="h-full rounded-full transition-all duration-300 shadow-md"
                  style={{
                    width: `${installProgress}%`,
                    background: 'linear-gradient(90deg, var(--accent, #6366f1), #6366f1, #ec4899)'
                  }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 text-[10px]">
                <div
                  className="p-2 rounded-lg border font-medium"
                  style={
                    installProgress >= 30
                      ? { borderColor: 'rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }
                      : { borderColor: 'var(--border-subtle)', background: 'var(--surface-1)', color: 'var(--text-secondary)' }
                  }
                >
                  {t('updates.step1', '1. Stream Package')}
                </div>
                <div
                  className="p-2 rounded-lg border font-medium"
                  style={
                    installProgress >= 70
                      ? { borderColor: 'rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }
                      : { borderColor: 'var(--border-subtle)', background: 'var(--surface-1)', color: 'var(--text-secondary)' }
                  }
                >
                  {t('updates.step2', '2. Verify & Cache')}
                </div>
                <div
                  className="p-2 rounded-lg border font-medium"
                  style={
                    installProgress >= 100
                      ? { borderColor: 'rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }
                      : { borderColor: 'var(--border-subtle)', background: 'var(--surface-1)', color: 'var(--text-secondary)' }
                  }
                >
                  {t('updates.step3', '3. Launch Installer')}
                </div>
              </div>
            </div>
          ) : (
            /* WHAT'S NEW SECTION (Both Before & After Install) */
            <div className="space-y-4">
              {/* Category tabs */}
              <div
                className="flex items-center gap-1.5 p-1 rounded-xl border text-[12px]"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('highlights')}
                  className={`flex-1 py-1.5 px-3 rounded-lg font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    activeTab === 'highlights'
                      ? 'text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  style={activeTab === 'highlights' ? { background: 'var(--accent, #6366f1)' } : undefined}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('updates.tabHighlights', 'Highlights')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('features')}
                  className={`flex-1 py-1.5 px-3 rounded-lg font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    activeTab === 'features'
                      ? 'text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  style={activeTab === 'features' ? { background: 'var(--accent, #6366f1)' } : undefined}
                >
                  <Layers className="w-3.5 h-3.5" />
                  {t('updates.tabFeatures', 'Features')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('fixes')}
                  className={`flex-1 py-1.5 px-3 rounded-lg font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    activeTab === 'fixes'
                      ? 'text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  style={activeTab === 'fixes' ? { background: 'var(--accent, #6366f1)' } : undefined}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  {t('updates.tabFixes', 'Fixes')}
                </button>
              </div>

              {/* Tab: Highlights */}
              {activeTab === 'highlights' && (
                <div className="space-y-2.5 animate-in fade-in duration-150">
                  {highlightsList.map((highlight, idx) => (
                    <div 
                      key={idx} 
                      className="flex items-start gap-3 p-3 rounded-xl border transition-colors"
                      style={{ background: 'var(--surface-1)', borderColor: 'var(--border-default)' }}
                    >
                      <div
                        className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                        style={{ background: 'rgba(99, 102, 241, 0.14)', borderColor: 'rgba(99, 102, 241, 0.3)', color: 'var(--accent, #6366f1)' }}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-[12px] leading-relaxed font-medium" style={{ color: 'var(--text-primary)' }}>
                        {highlight}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Tab: Features */}
              {activeTab === 'features' && (
                <div className="space-y-2.5 animate-in fade-in duration-150">
                  {featuresList.map((item, idx) => (
                    <div 
                      key={idx}
                      className="flex items-start gap-3 p-3 rounded-xl border"
                      style={{ background: 'var(--surface-1)', borderColor: 'var(--border-default)' }}
                    >
                      <div
                        className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                        style={{ background: 'rgba(168, 85, 247, 0.14)', borderColor: 'rgba(168, 85, 247, 0.3)', color: '#a855f7' }}
                      >
                        <Zap className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-[12px] leading-relaxed font-medium" style={{ color: 'var(--text-primary)' }}>
                        {item}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Tab: Fixes */}
              {activeTab === 'fixes' && (
                <div className="space-y-2.5 animate-in fade-in duration-150">
                  {fixesList.map((fix, idx) => (
                    <div 
                      key={idx}
                      className="flex items-start gap-3 p-3 rounded-xl border"
                      style={{ background: 'var(--surface-1)', borderColor: 'var(--border-default)' }}
                    >
                      <div
                        className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                        style={{ background: 'rgba(236, 72, 153, 0.14)', borderColor: 'rgba(236, 72, 153, 0.3)', color: '#ec4899' }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-[12px] leading-relaxed font-medium" style={{ color: 'var(--text-primary)' }}>
                        {fix}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-1)' }}>
          {isPostInstall ? (
            <div className="w-full flex items-center justify-between gap-3">
              <span className="text-[12px] flex items-center gap-1.5 font-medium" style={{ color: '#10b981' }}>
                <CheckCircle2 className="w-4 h-4" />
                {t('updates.readyToCreate', 'You are running the newest version')}
              </span>
              <button
                type="button"
                onClick={closeModal}
                className="btn btn-primary px-5 py-2 text-[13px] font-semibold cursor-pointer flex items-center gap-2"
              >
                {t('updates.startCreating', 'Start Creating')}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : isDownloaded ? (
            <div className="w-full flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={closeModal}
                className="btn btn-ghost px-4 py-2 text-[12px] cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {t('common.close', 'Close')}
              </button>
              <div className="flex items-center gap-2">
                {downloadedInfo?.filePath && window.electronAPI?.showInstallerInFolder && (
                  <button
                    type="button"
                    onClick={() => window.electronAPI.showInstallerInFolder(downloadedInfo.filePath)}
                    className="btn btn-secondary px-3 py-2 text-[12px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Show in Folder
                  </button>
                )}
                {downloadedInfo?.filePath && window.electronAPI?.openDownloadedInstaller ? (
                  <button
                    type="button"
                    onClick={() => window.electronAPI.openDownloadedInstaller(downloadedInfo.filePath)}
                    className="btn btn-primary px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Launch Installer
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startInstall}
                    className="btn btn-primary px-4 py-2 text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <DownloadCloud className="w-3.5 h-3.5" />
                    Download Again
                  </button>
                )}
              </div>
            </div>
          ) : isInstalling ? (
            <div className="w-full text-center text-[12px] py-1" style={{ color: 'var(--text-secondary)' }}>
              {t('updates.applyingUpdate', 'Applying in-app update... Please wait')}
            </div>
          ) : (
            <div className="w-full space-y-2.5">
              <div className="text-[11px] text-center" style={{ color: 'var(--text-secondary)' }}>
                {t('updates.confirmPrompt', 'Would you like to download and install this update now?')}
              </div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="btn btn-ghost px-4 py-2 text-[13px] cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {t('updates.notNow', 'Not Now')}
                </button>

                <button
                  type="button"
                  onClick={startInstall}
                  className="btn btn-primary px-6 py-2.5 text-[13px] font-semibold flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  <DownloadCloud className="w-4 h-4" />
                  {t('updates.updateNow', 'Update Now')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
