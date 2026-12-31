import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Server, Check, X, Wifi, RefreshCw, Globe, Terminal, Trash2, AlertCircle, ShieldCheck } from 'lucide-react';
import { flushVRAM, getTunnelHeaders } from '../services/aiService';
import useAppStore from '../store/useAppStore';

export default function BackendConfigModal({ isOpen, onClose }) {
  const { t } = useTranslation();
  const { studioMode } = useAppStore();
  const isBasicMode = studioMode === 'basic';
  const [backendType, setBackendType] = useState(() => localStorage.getItem('omnigen_backend_type') || 'local');
  const [colabUrl, setColabUrl] = useState(() => localStorage.getItem('omnigen_colab_url') || '');
  const [animaColabUrl, setAnimaColabUrl] = useState(() => localStorage.getItem('omnigen_anima_url') || '');
  const [localIp, setLocalIp] = useState(() => localStorage.getItem('omnigen_local_url') || 'http://127.0.0.1:8000');
  const [civitaiKey, setCivitaiKey] = useState(() => localStorage.getItem('omnigen_civitai_key') || '');
  const [hfToken, setHfToken] = useState(() => localStorage.getItem('omnigen_hf_token') || '');
  const [isChecking, setIsChecking] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [statusResult, setStatusResult] = useState(null);

  useEffect(() => {
    localStorage.setItem('omnigen_backend_type', backendType);
    if (backendType === 'colab') {
      localStorage.setItem('omnigen_backend_url', colabUrl.trim());
    } else {
      localStorage.setItem('omnigen_backend_url', localIp.trim());
    }
    localStorage.setItem('omnigen_colab_url', colabUrl);
    localStorage.setItem('omnigen_anima_url', animaColabUrl);
    localStorage.setItem('omnigen_local_url', localIp);
    localStorage.setItem('omnigen_civitai_key', civitaiKey);
    localStorage.setItem('omnigen_hf_token', hfToken.trim());
  }, [backendType, colabUrl, animaColabUrl, localIp, civitaiKey, hfToken]);

  if (!isOpen) return null;

  const handleHealthCheck = async () => {
    setIsChecking(true);
    setStatusResult(null);
    const targetUrl = backendType === 'colab' ? colabUrl.trim() : localIp.trim();
    if (!targetUrl) {
      setIsChecking(false);
      setStatusResult({ error: t('backendModal.invalidUrl', 'Please enter a valid URL.') });
      return;
    }
    const t0 = performance.now();
    try {
      const res = await fetch(targetUrl, { method: 'GET', mode: 'cors', headers: getTunnelHeaders(targetUrl) });
      const t1 = performance.now();
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setStatusResult({
          online: true,
          latencyMs: Math.round(t1 - t0),
          gpu: data.gpu || t('backendModal.gpuDetected', 'GPU Detected'),
          baseModel: data.base_model || t('backendModal.modelReady', 'Model Ready'),
        });
      } else {
        setStatusResult({ error: `${t('backendModal.httpError', 'Server returned HTTP')} ${res.status}` });
      }
    } catch (err) {
      setStatusResult({ error: t('backendModal.connError', 'Cannot connect to target. Ensure the server is running.') });
    } finally {
      setIsChecking(false);
    }
  };

  const handleFlush = async () => {
    setIsFlushing(true);
    setStatusResult(null);
    try {
      const data = await flushVRAM();
      setStatusResult({ 
        online: true, 
        latencyMs: 0,
        gpu: t('backendModal.gpuDetected', 'GPU Detected'), 
        baseModel: `${t('backendModal.vramFlushed', 'VRAM Flushed! Free:')} ${data.vram_free_gb || '?'} GB` 
      });
    } catch (err) {
      setStatusResult({ error: err.message });
    } finally {
      setIsFlushing(false);
    }
  };

  return (
    <div className="modal-overlay overlay-enter" onClick={onClose}>
      <div className="modal-panel" onClick={e => e.stopPropagation()}>
        <div className="p-6 space-y-5">

          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-5 h-5" style={{ color: 'var(--text-accent)' }} />
              <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{t('backendModal.title', 'Backend Server')}</h2>
            </div>
            <button onClick={onClose} className="btn-ghost p-1.5 rounded-md cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Backend Type Toggle */}
          <div className="mode-toggle">
            <button
              onClick={() => setBackendType('local')}
              className={`mode-toggle-option flex-1 ${backendType === 'local' ? 'active' : ''}`}
            >
              <Terminal className="inline w-3 h-3 mr-1" style={{ verticalAlign: 'middle' }} />
              {t('backendModal.localGpu', 'Local GPU')}
            </button>
            <button
              onClick={() => setBackendType('colab')}
              className={`mode-toggle-option flex-1 ${backendType === 'colab' ? 'active' : ''}`}
            >
              <Globe className="inline w-3 h-3 mr-1" style={{ verticalAlign: 'middle' }} />
              {t('backendModal.cloud', 'Colab / Kaggle')}
            </button>
          </div>

          {/* URL Input */}
          <div className="space-y-4">
            {backendType === 'colab' ? (
              <>
                <div>
                  <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                    {t('backendModal.cloudUrl', 'Colab / Kaggle Tunnel URL')}
                  </label>
                  <input
                    type="url"
                    value={colabUrl}
                    onChange={e => setColabUrl(e.target.value)}
                    placeholder="http://localhost:8000"
                    className="input w-full text-[13px]"
                  />
                  <div className="mt-2 flex flex-col gap-2">
                    <a 
                      href="https://colab.research.google.com/github/HappyNatsu10/HappyGen_Studio/blob/main/colab_server.ipynb"
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="btn btn-secondary w-full text-[12px] flex items-center justify-center gap-2 border border-[#a855f7]"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#a855f7]" /> 
                      <span className="text-[#a855f7]">{t('backendModal.openColab', 'Open Google Colab Notebook (Free GPU)')}</span>
                    </a>
                    <a 
                      href="https://kaggle.com/kernels/welcome?src=https://github.com/HappyNatsu10/HappyGen_Studio/blob/main/kaggle_server.ipynb"
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="btn btn-secondary w-full text-[12px] flex items-center justify-center gap-2 border border-[#00a6f4]"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#00a6f4]" /> 
                      <span className="text-[#00a6f4]">{t('backendModal.openKaggle', 'Open Kaggle Notebook (Free GPU)')}</span>
                    </a>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  {t('backendModal.localUrl', 'Local Server URL')}
                </label>
                <input
                  type="url"
                  value={localIp}
                  onChange={e => setLocalIp(e.target.value)}
                  placeholder="http://127.0.0.1:8000"
                  className="input w-full text-[13px]"
                />
              </div>
            )}
          </div>

          {/* API Keys (Pro Mode only — Basic Mode models require zero API keys) */}
          {isBasicMode ? (
            <div
              className="p-3 rounded-xl border flex items-start gap-2.5"
              style={{
                background: 'color-mix(in srgb, var(--success) 10%, var(--surface-0))',
                borderColor: 'color-mix(in srgb, var(--success) 35%, transparent)',
              }}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--success)' }} />
              <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {t('backendModal.basicNoKeyTitle', 'No API Keys Needed in Basic Mode')}
                </div>
                <p className="mt-0.5">
                  {t('backendModal.basicNoKeyDesc', 'All Basic Mode models and styles download automatically with zero account setup. Just connect your GPU URL and start creating!')}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  {t('backendModal.civitaiKey', 'CivitAI API Key (Required for some models)')}
                </label>
                <input
                  type="password"
                  value={civitaiKey}
                  onChange={e => setCivitaiKey(e.target.value)}
                  placeholder="Paste your CivitAI API Key here..."
                  className="input w-full text-[13px]"
                />
                <div className="mt-2 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  {t('backendModal.civitaiDesc', 'Get your API key from your ')}
                  <a href="https://civitai.com/user/account/security" target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: 'var(--accent)' }}>
                    {t('backendModal.civitaiLink', 'CivitAI Account Security Settings')}
                  </a>.
                </div>
              </div>

              {/* HuggingFace Token (Optional — for gated models like Krea 2 / Flux Dev) */}
              <div>
                <label className="text-[11px] font-medium block mb-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  {t('backendModal.hfToken', 'HuggingFace Token (Optional — for gated models like Krea 2 / Flux)')}
                </label>
                <input
                  type="password"
                  value={hfToken}
                  onChange={e => setHfToken(e.target.value)}
                  placeholder="hf_..."
                  className="input w-full text-[13px]"
                />
                <div className="mt-2 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  {t('backendModal.hfDesc', 'Create a Read token at ')}
                  <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: 'var(--accent)' }}>
                    huggingface.co/settings/tokens
                  </a>
                  {' '}{t('backendModal.hfDescSuffix', 'and accept the model license on HuggingFace.')}
                </div>
              </div>
            </div>
          )}


          {/* Actions */}
          <div className="flex gap-2">
            <button
              onClick={handleHealthCheck}
              disabled={isChecking || isFlushing}
              className="btn btn-secondary flex-1 text-[12px]"
            >
              {isChecking ? (
                <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {t('backendModal.checking', 'Checking...')}</>
              ) : (
                <><Wifi className="w-3.5 h-3.5" /> {t('backendModal.testConn', 'Test Connection')}</>
              )}
            </button>
            <button
              onClick={handleFlush}
              disabled={isChecking || isFlushing}
              className="btn btn-secondary flex-1 text-[12px] border-red-500/30 hover:border-red-500/50 hover:bg-red-500/10 text-red-400"
            >
              {isFlushing ? (
                <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {t('backendModal.flushing', 'Flushing...')}</>
              ) : (
                <><Trash2 className="w-3.5 h-3.5" /> {t('backendModal.flushVram', 'Flush VRAM')}</>
              )}
            </button>
          </div>

          {/* Status Result */}
          {statusResult && (
            <div className="card p-3 space-y-1.5">
              {statusResult.online ? (
                <>
                  <div className="flex items-center gap-2">
                    <div className="status-dot online" />
                    <span className="text-[12px] font-medium" style={{ color: 'var(--success)' }}>{t('backendModal.connected', 'Connected')}</span>
                    <span className="text-[10px] ml-auto" style={{ color: 'var(--text-tertiary)' }}>
                      {statusResult.latencyMs}ms
                    </span>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                    {statusResult.gpu} • {statusResult.baseModel}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="status-dot offline" />
                  <span className="text-[12px]" style={{ color: 'var(--error)' }}>{statusResult.error}</span>
                </div>
              )}
            </div>
          )}

          {/* Done */}
          <button onClick={onClose} className="btn btn-primary w-full text-[13px]">
            {t('backendModal.done', 'Done')}
          </button>
        </div>
      </div>
    </div>
  );
}
