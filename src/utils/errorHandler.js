/**
 * HappyGen Studio — Intelligent Error Handler
 * Classifies Studio, Colab/Kaggle, CivitAI, and Firebase Auth errors into
 * clear, actionable, severity-graded guidance while keeping full technical
 * details available for debugging.
 */

import { Capacitor } from '@capacitor/core';

export function isDevEnvironment() {
  if (typeof window !== 'undefined' && localStorage.getItem('happygen_dev_mode') === 'true') {
    return true;
  }

  // Native mobile app (Android / iOS APK) is never the laptop dev environment
  try {
    if (Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform()) {
      return false;
    }
  } catch {
    // ignore
  }

  if (import.meta.env && import.meta.env.PROD) {
    return false;
  }

  if (import.meta.env && import.meta.env.DEV) {
    return true;
  }

  if (typeof window !== 'undefined') {
    const hostname = window.location?.hostname || '';
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.startsWith('192.168.') ||
      hostname.endsWith('.local')
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true if an error was caused by the user intentionally cancelling/aborting a request.
 */
export function isCancelledError(rawError) {
  if (!rawError) return false;
  if (rawError?.name === 'AbortError' || rawError?.code === 'ERR_CANCELED') return true;
  const msg = (typeof rawError === 'string' ? rawError : rawError?.message || '').toLowerCase();
  return (
    msg.includes('aborterror') ||
    msg.includes('user aborted') ||
    msg.includes('signal is aborted') ||
    msg.includes('request was aborted') ||
    msg.includes('generation cancelled') ||
    msg.includes('generation canceled')
  );
}

/**
 * Converts raw Firebase Auth errors into friendly, readable user messages.
 */
export function formatAuthError(error, fallback = 'An error occurred during authentication.') {
  if (!error) return fallback;
  const code = error?.code || '';
  const msg = String(error?.message || '');

  const map = {
    'auth/invalid-credential': 'Invalid email or password. Please check your credentials and try again.',
    'auth/user-not-found': 'No account found with this email address.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/email-already-in-use': 'An account with this email already exists. Try signing in instead.',
    'auth/weak-password': 'Password is too weak. Please use at least 6 characters.',
    'auth/too-many-requests': 'Too many attempts. Please wait a minute before trying again.',
    'auth/network-request-failed': 'Network error. Please check your internet connection and try again.',
    'auth/user-disabled': 'This account has been disabled. Please contact support.',
    'auth/requires-recent-login': 'For security, please sign out and sign back in before making this change.',
    'auth/account-exists-with-different-credential': 'An account already exists with this email using another sign-in method (e.g. Google, X, or Email).',
    'auth/popup-blocked': 'Sign-in popup was blocked by your browser. Please allow popups and try again.',
    'auth/unauthorized-domain': 'This domain is not authorized for sign-in yet.',
    'auth/operation-not-allowed': 'This sign-in provider is not currently enabled.',
  };

  if (code && map[code]) return map[code];
  for (const [key, friendly] of Object.entries(map)) {
    if (msg.includes(key)) return friendly;
  }

  // Strip noisy "Firebase: Error (auth/...)" wrapper if present
  const cleaned = msg.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?/i, '').trim();
  return cleaned || fallback;
}

export function parseAppError(rawError) {
  if (!rawError) return null;

  // Never show an error card when the user intentionally clicked Cancel
  if (isCancelledError(rawError)) return null;

  let rawMessage = '';
  if (typeof rawError === 'string') {
    rawMessage = rawError;
  } else if (typeof rawError?.message === 'string') {
    rawMessage = rawError.message;
  } else if (typeof rawError?.error === 'string') {
    rawMessage = rawError.error;
  } else if (typeof rawError?.detail === 'string') {
    rawMessage = rawError.detail;
  } else {
    try {
      rawMessage = JSON.stringify(rawError) || String(rawError);
    } catch {
      rawMessage = String(rawError);
    }
  }

  if (!rawMessage || rawMessage.trim() === '' || rawMessage === '{}') {
    rawMessage = 'Inference or connection error. Please verify your backend server and settings.';
  }

  const rawStack = typeof rawError?.stack === 'string' ? rawError.stack : '';
  const isDev = isDevEnvironment();
  const lowerMsg = rawMessage.toLowerCase();
  const deviceOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  // 1. Device Completely Offline
  if (
    deviceOffline ||
    lowerMsg.includes('err_internet_disconnected') ||
    lowerMsg.includes('you appear to be offline') ||
    lowerMsg.includes('no internet connection')
  ) {
    return {
      type: 'offline',
      severity: 'error',
      title: 'No Internet Connection',
      message: 'Your device appears to be offline.',
      solution: 'Reconnect to Wi-Fi or mobile data, then tap Retry.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 2. GPU Out of Memory (OOM)
  if (
    lowerMsg.includes('out of memory') ||
    lowerMsg.includes('cuda out of memory') ||
    lowerMsg.includes('cuda oom') ||
    lowerMsg.includes('cudnn_status_alloc_failed') ||
    lowerMsg.includes('mps backend out of memory') ||
    lowerMsg.includes('allocation on device') ||
    lowerMsg.includes('torch.cuda.outofmemoryerror')
  ) {
    return {
      type: 'gpu_oom',
      severity: 'error',
      title: 'GPU Memory Limit Reached',
      message: 'The GPU ran out of VRAM while rendering this image.',
      solution: 'Tap Flush VRAM below, lower your resolution (e.g. 512×768 or 768×1024), or set Batch Count to 1.',
      canUserFix: true,
      actionType: 'flush_vram',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 3. Cloud Server Disk Full (Colab / Kaggle / Local)
  if (
    lowerMsg.includes('no space left on device') ||
    lowerMsg.includes('errno 28') ||
    lowerMsg.includes('enospc') ||
    lowerMsg.includes('disk quota')
  ) {
    return {
      type: 'disk_full',
      severity: 'error',
      title: 'GPU Server Storage Full',
      message: 'Your Colab or Kaggle runtime ran out of disk space while downloading models.',
      solution: 'In Colab/Kaggle, click Runtime → Disconnect and delete runtime (or Restart Session), then run the notebook again to start with fresh storage.',
      canUserFix: true,
      actionType: 'backend',
      showGuideLink: true,
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 3.5. HuggingFace Gated Repository / Token Required (e.g. Krea 2, Flux Dev)
  const isHuggingFaceAuth =
    lowerMsg.includes('gatedrepoerror') ||
    lowerMsg.includes('cannot access gated repo') ||
    lowerMsg.includes('requires an approved huggingface account') ||
    lowerMsg.includes('huggingface token') ||
    (lowerMsg.includes('huggingface.co') && (
      lowerMsg.includes('401') ||
      lowerMsg.includes('403') ||
      lowerMsg.includes('unauthorized') ||
      lowerMsg.includes('restricted') ||
      lowerMsg.includes('gated')
    ));
  if (isHuggingFaceAuth) {
    const repoMatch = rawMessage.match(/huggingface\.co\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i)
      || rawMessage.match(/access to model\s+([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i);
    const repoId = repoMatch ? repoMatch[1] : null;
    return {
      type: 'hf_auth_required',
      severity: 'error',
      title: 'HuggingFace Access & Token Required',
      message: repoId
        ? `This model requires access to the gated HuggingFace repository "${repoId}". Your CivitAI API key is fine.`
        : 'This model requires a HuggingFace Read token with access approved for its gated base repository.',
      solution: repoId
        ? `1) Open https://huggingface.co/${repoId} and accept the license terms. 2) Create a Read token at huggingface.co/settings/tokens and paste it into Backend Server → HuggingFace Token.`
        : 'Open Backend Server settings and paste a HuggingFace Read token (hf_...) from huggingface.co/settings/tokens after accepting the model terms.',
      canUserFix: true,
      actionType: 'backend',
      showGuideLink: false,
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 3.55. Missing / Non-Downloadable Checkpoint File (e.g. CivitAI on-site-only model or empty fileName)
  if (
    lowerMsg.includes('invalid `pretrained_model_name_or_path`') ||
    lowerMsg.includes('no downloadable checkpoint') ||
    lowerMsg.includes('does not provide a downloadable checkpoint') ||
    lowerMsg.includes('no base model selected') ||
    lowerMsg.includes('no base model is loaded')
  ) {
    return {
      type: 'missing_input',
      severity: 'error',
      title: 'Checkpoint File Unavailable',
      message: 'The selected base model does not have a valid downloadable checkpoint file (some CivitAI models are on-site generation only).',
      solution: 'Open Model Explorer and select a checkpoint that has a downloadable .safetensors file (e.g. Illustrious, Pony, NoobAI, SDXL, or Anima).',
      canUserFix: true,
      actionType: 'none',
      showGuideLink: false,
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 3.6. Unsupported Model Architecture / Outdated Diffusers / Component Mismatch
  if (
    lowerMsg.includes('krea2pipeline') ||
    lowerMsg.includes('unsupported model architecture') ||
    lowerMsg.includes('requires a newer diffusers') ||
    lowerMsg.includes('singlefilecomponenterror') ||
    lowerMsg.includes('failed to load unet2dconditionmodel') ||
    lowerMsg.includes('weights for this component appear to be missing in the checkpoint')
  ) {
    const isUnsupported = lowerMsg.includes('unsupported model architecture') || lowerMsg.includes('singlefilecomponenterror') || lowerMsg.includes('failed to load unet2dconditionmodel');
    return {
      type: 'unsupported_arch',
      severity: 'error',
      title: isUnsupported ? 'Unsupported Model Architecture' : 'Model Architecture Requires Updated Backend',
      message: isUnsupported
        ? 'This checkpoint uses a model architecture or quantized format that is not compatible with the current pipeline loader.'
        : 'This checkpoint uses a newer model architecture that your current GPU backend needs updated libraries to load.',
      solution: 'Use a supported model (SDXL, Illustrious, NoobAI, Pony, SD 1.5, Anima, Flux, Krea 2, or MOSS Image), or re-run Cell 1 & Cell 4 in your Colab/Kaggle notebook to update diffusers.',
      canUserFix: true,
      actionType: 'backend',
      showGuideLink: false,
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 4. CivitAI Authentication Required / Restricted Model / Early Access (from App OR Colab Backend)
  if (
    !lowerMsg.includes('huggingface.co') &&
    !lowerMsg.includes('gatedrepoerror') && (
      lowerMsg.includes('civitai api error: 401') ||
      lowerMsg.includes('civitai api error: 403') ||
      lowerMsg.includes('invalid api key') ||
      lowerMsg.includes('expired api key') ||
      lowerMsg.includes('invalid token') ||
      lowerMsg.includes('early access') ||
      lowerMsg.includes('requires authentication') ||
      (lowerMsg.includes('civitai') && (lowerMsg.includes('401') || lowerMsg.includes('403') || lowerMsg.includes('unauthorized') || lowerMsg.includes('forbidden'))) ||
      (lowerMsg.includes('failed to download') && (lowerMsg.includes('401') || lowerMsg.includes('403') || lowerMsg.includes('unauthorized')))
    )
  ) {
    const isExpiredOrInvalid = lowerMsg.includes('invalid') || lowerMsg.includes('expired') || lowerMsg.includes('401');
    return {
      type: 'auth_required',
      severity: 'error',
      title: isExpiredOrInvalid ? 'CivitAI API Key Invalid or Expired' : 'CivitAI API Key Required',
      message: isExpiredOrInvalid
        ? 'Your CivitAI API key was rejected or has expired.'
        : 'This checkpoint or LoRA requires a CivitAI API key to download.',
      solution: 'Open Backend Server settings and paste a valid Read-Only CivitAI API key. You can also watch the 40-second API Key setup video.',
      canUserFix: true,
      actionType: 'backend',
      showGuideLink: true,
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 5. CivitAI Connection Error
  if (
    lowerMsg.includes('civitai') && (
      lowerMsg.includes('failed to fetch') ||
      lowerMsg.includes('connection error') ||
      lowerMsg.includes('network') ||
      lowerMsg.includes('offline') ||
      lowerMsg.includes('unable to reach')
    )
  ) {
    return {
      type: 'offline',
      severity: 'error',
      title: 'CivitAI Temporarily Unreachable',
      message: 'Could not reach CivitAI servers right now.',
      solution: 'Check your internet connection or wait a moment — CivitAI occasionally has brief outages — then tap Retry.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 6. Cloudflare / Colab / Kaggle Tunnel Expired or Dead (530, 502, 503, 1033, 404 on tunnel)
  const isTunnelUrl = lowerMsg.includes('trycloudflare.com') || lowerMsg.includes('ngrok') || lowerMsg.includes('loca.lt');
  if (
    lowerMsg.includes('http 530') ||
    lowerMsg.includes('http 502') ||
    lowerMsg.includes('http 503') ||
    lowerMsg.includes('error 1033') ||
    lowerMsg.includes('bad gateway') ||
    lowerMsg.includes('service unavailable') ||
    lowerMsg.includes('tunnel') && (lowerMsg.includes('expired') || lowerMsg.includes('not found') || lowerMsg.includes('530')) ||
    (isTunnelUrl && (lowerMsg.includes('http 404') || lowerMsg.includes('err_name_not_resolved') || lowerMsg.includes('failed to fetch')))
  ) {
    return {
      type: 'tunnel_expired',
      severity: 'error',
      title: 'Colab / Kaggle Session Disconnected',
      message: 'Your cloud GPU tunnel URL is no longer active or the notebook stopped running.',
      solution: 'Free Colab and Kaggle sessions disconnect after inactivity. Re-run the notebook, copy the new trycloudflare.com URL, and paste it in Backend Server settings.',
      canUserFix: true,
      actionType: 'backend',
      showGuideLink: true,
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 7. Timeout / First-Time Model Caching (524 / 504 / 100s Proxy Timeout)
  if (
    lowerMsg.includes('524') ||
    lowerMsg.includes('504') ||
    lowerMsg.includes('gateway timeout') ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('timeout after 100s') ||
    lowerMsg.includes('still be downloading')
  ) {
    return {
      type: 'timeout',
      severity: 'warning',
      title: 'Server Still Loading Model (Timed Out)',
      message: 'The request took longer than Cloudflare’s 100-second limit — usually because a new 6GB model is still downloading.',
      solution: 'Wait 1–2 minutes for the Colab/Kaggle notebook to finish downloading the model, then tap Retry.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 8. Backend Server Not Connected / Localhost Unreachable
  if (
    !lowerMsg.includes('civitai') && (
      lowerMsg.includes('failed to fetch') ||
      lowerMsg.includes('networkerror') ||
      lowerMsg.includes('connection refused') ||
      lowerMsg.includes('err_connection_refused') ||
      lowerMsg.includes('econnrefused') ||
      lowerMsg.includes('err_connection_reset') ||
      lowerMsg.includes('err_name_not_resolved') ||
      lowerMsg.includes('localhost:8000') ||
      (lowerMsg.includes('backend error') && (lowerMsg.includes('connection') || lowerMsg.includes('dropped') || lowerMsg.includes('failed')))
    )
  ) {
    const isLocalDefault = lowerMsg.includes('localhost:8000') || lowerMsg.includes('127.0.0.1:8000');
    return {
      type: 'backend_offline',
      severity: 'error',
      title: isLocalDefault ? 'No GPU Backend Connected' : 'AI Server Disconnected',
      message: isLocalDefault
        ? 'HappyGen Studio is still set to the default local URL and no GPU backend is running.'
        : 'Could not reach your configured inference server.',
      solution: 'Click Configure Backend to connect a free Google Colab or Kaggle GPU notebook (or start your local GPU server).',
      canUserFix: true,
      actionType: 'backend',
      showGuideLink: true,
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 9. Incompatible LoRA / Model Architecture Mismatch
  if (
    lowerMsg.includes('size mismatch') ||
    lowerMsg.includes('shape mismatch') ||
    lowerMsg.includes('shapes cannot be multiplied') ||
    lowerMsg.includes('label_emb') ||
    lowerMsg.includes('add_embedding') ||
    lowerMsg.includes('incompatible lora') ||
    (lowerMsg.includes('lora') && (lowerMsg.includes('mismatch') || lowerMsg.includes('failed to load') || lowerMsg.includes('keyerror')))
  ) {
    return {
      type: 'lora_mismatch',
      severity: 'warning',
      title: 'Incompatible Model & LoRA Combination',
      message: 'One of your active LoRAs or embeddings does not match the selected base model architecture.',
      solution: 'Remove mismatched LoRAs (e.g. only pair SDXL/Pony/Illustrious LoRAs with SDXL models, and SD 1.5 LoRAs with SD 1.5 models), then try again.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 10. Corrupted or Failed Model Download
  if (
    lowerMsg.includes('safetensors') && (lowerMsg.includes('header') || lowerMsg.includes('corrupt') || lowerMsg.includes('invalid') || lowerMsg.includes('error')) ||
    lowerMsg.includes('failed to download') ||
    lowerMsg.includes('model download failed') ||
    lowerMsg.includes('not a valid checkpoint')
  ) {
    return {
      type: 'model_download',
      severity: 'error',
      title: 'Model Download Failed or Incomplete',
      message: 'The backend could not download or load the selected checkpoint file.',
      solution: 'Check that your CivitAI API key is set in Backend Server settings, or try selecting a different model version and retrying.',
      canUserFix: true,
      actionType: 'backend',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 11. CivitAI Rate Limit (429)
  if (lowerMsg.includes('429') || lowerMsg.includes('too many requests') || lowerMsg.includes('rate limit')) {
    return {
      type: 'rate_limit',
      severity: 'warning',
      title: 'Rate Limit Reached',
      message: 'Too many requests were sent in a short time.',
      solution: 'Wait 30–60 seconds, then tap Retry.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 12. Content Safety / Adult Mode Blocked
  if (
    lowerMsg.includes('adult mode is disabled') ||
    lowerMsg.includes('+18 switch') ||
    lowerMsg.includes('restricted term') ||
    (lowerMsg.includes('nsfw') && lowerMsg.includes('disabled'))
  ) {
    return {
      type: 'content_safety',
      severity: 'warning',
      title: 'Content Filter Active',
      message: 'Your prompt contains 18+ terms while Adult Mode is turned off.',
      solution: 'Remove the restricted keywords from your prompt, or enable 18+ Content in Settings.',
      canUserFix: true,
      actionType: 'settings',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 13. Missing Input or Unreadable Image
  if (
    (lowerMsg.includes('prompt') && (lowerMsg.includes('enter') || lowerMsg.includes('empty') || lowerMsg.includes('provide') || lowerMsg.includes('describe') || lowerMsg.includes('missing') || lowerMsg.includes('required'))) ||
    lowerMsg.includes('please upload a source image') ||
    lowerMsg.includes('please draw a mask') ||
    lowerMsg.includes('upload a base image') ||
    lowerMsg.includes('no image selected') ||
    lowerMsg.includes('could not read the uploaded image')
  ) {
    const isPrompt = lowerMsg.includes('prompt');
    const isMask = lowerMsg.includes('mask');
    const isCorruptImg = lowerMsg.includes('could not read');
    return {
      type: 'missing_input',
      severity: 'info',
      title: isPrompt ? 'Prompt Required' : isMask ? 'Mask Required' : isCorruptImg ? 'Invalid Image File' : 'Source Image Required',
      message: rawMessage,
      solution: isPrompt
        ? 'Type a description of what you want to create in the prompt box, or tap a few quick tags.'
        : isMask
          ? 'Use the brush tool to paint over the area of the image you want to edit.'
          : isCorruptImg
            ? 'Upload a standard PNG, JPG, or WebP image file and try again.'
            : 'Upload a source image from your device before generating.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 14. Render Quality Warning (e.g. flat/noisy output)
  if (lowerMsg.includes('quality warning') || lowerMsg.includes('suspiciously small')) {
    return {
      type: 'quality_warning',
      severity: 'warning',
      title: 'Render Quality Tip',
      message: rawMessage.replace(/^⚠️\s*Quality Warning:\s*/i, ''),
      solution: 'For SDXL Lightning models, use Steps = 4 and CFG = 1.5. Otherwise, check that your LoRAs match your base model architecture.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 15. Parameter / Validation Error (HTTP 422 / 400)
  if (
    lowerMsg.includes('http 422') ||
    lowerMsg.includes('http 400') ||
    lowerMsg.includes('divisible by 8') ||
    lowerMsg.includes('validation error')
  ) {
    return {
      type: 'validation_error',
      severity: 'warning',
      title: 'Invalid Generation Settings',
      message: 'The backend rejected one of the generation parameters (such as image dimensions or step count).',
      solution: 'Choose a standard aspect ratio (width & height divisible by 8) and keep Steps between 4 and 50.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 16. Server Busy / Already Generating
  if (lowerMsg.includes('already generating') || lowerMsg.includes('server busy') || lowerMsg.includes('queue is full')) {
    return {
      type: 'server_busy',
      severity: 'warning',
      title: 'GPU Server Busy',
      message: 'Your backend is currently finishing another generation task.',
      solution: 'Wait a few seconds for the current job to complete, then tap Retry.',
      canUserFix: true,
      actionType: 'none',
      rawError: rawMessage,
      rawStack,
      isDev,
    };
  }

  // 17. UNKNOWN / INTERNAL ERROR
  return {
    type: 'unknown',
    severity: 'error',
    title: 'Unexpected Application Error',
    message: isDev ? rawMessage : 'An unexpected issue prevented this task from completing.',
    solution: 'Try again once. If this keeps happening, tap Report Issue so we can investigate and fix it.',
    canUserFix: false,
    actionType: 'report',
    rawError: rawMessage,
    rawStack,
    isDev,
  };
}
