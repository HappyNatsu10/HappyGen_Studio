import { app, BrowserWindow, shell, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import https from 'https';
import fs from 'fs';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Hosted auth bridge on the exact same origin as Firebase authDomain ("happygenstudio.online")
// so signInWithRedirect works reliably in Chrome, Safari, Edge, and Firefox with zero popups.
const EXTERNAL_AUTH_BASE_URL = process.env.HAPPYGEN_AUTH_URL || 'https://happygenstudio.online/auth.html';

// 1. Set explicit application identity for OS toast notifications and taskbar
app.setName('HappyGen Studio');
if (process.platform === 'win32') {
  app.setAppUserModelId('HappyGen Studio');
}

// 2. Register custom protocol for deep-linking back from web browsers
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('happygen', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('happygen');
}

let mainWindow = null;
let localServer = null;
let serverPort = null;
let pendingAuthState = null;

function focusMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
}

function decodeBase64Payload(encoded) {
  if (!encoded || typeof encoded !== 'string') return null;
  // Support both standard and URL-safe base64
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const jsonStr = Buffer.from(normalized, 'base64').toString('utf-8');
  return JSON.parse(jsonStr);
}

function deliverAuthPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: 'Invalid payload' };
  }

  // Validate one-time state nonce if an auth session is active
  if (!pendingAuthState || payload.state !== pendingAuthState) {
    return { ok: false, reason: 'Stale or invalid auth state' };
  }

  // Consume one-time state so duplicate callbacks/refreshes are safely ignored
  pendingAuthState = null;
  focusMainWindow();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop-auth-callback', payload);
  }
  return { ok: true };
}

function handleDeepLink(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return;
  focusMainWindow();

  try {
    const parsed = new URL(rawUrl);
    const encodedData = parsed.searchParams.get('data');
    if (encodedData) {
      const payload = decodeBase64Payload(encodedData);
      deliverAuthPayload(payload);
    }
  } catch (err) {
    console.warn('[DeepLink] Could not parse deep link URL:', err?.message);
  }
}

function renderCallbackSuccessHtml(displayName = '') {
  const safeName = String(displayName || '').replace(/[<>&"']/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
  const subtitle = safeName
    ? `Signed in as ${safeName}. Returning to HappyGen Studio...`
    : 'You are signed in. Returning to HappyGen Studio...';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>HappyGen Studio — Signed In</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #07070d;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: rgba(18, 18, 30, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 20px;
      padding: 36px 28px;
      text-align: center;
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.5);
    }
    .icon {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: rgba(16, 185, 129, 0.14);
      border: 2px solid #10b981;
      color: #10b981;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 18px;
    }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #94a3b8; line-height: 1.5; margin: 0 0 20px; }
    .btn {
      display: inline-block;
      padding: 10px 20px;
      border-radius: 12px;
      background: linear-gradient(135deg, #8b5cf6, #7028e4);
      color: #fff;
      font-weight: 600;
      font-size: 14px;
      text-decoration: none;
    }
    .hint { font-size: 12px; color: #64748b; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    </div>
    <h1>Authentication Successful!</h1>
    <p>${subtitle}</p>
    <a class="btn" href="happygen://auth-callback">Open HappyGen Studio</a>
    <p class="hint">You can safely close this browser tab now.</p>
  </div>
  <script>
    try { window.location.href = 'happygen://auth-callback'; } catch (e) {}
    setTimeout(function () { try { window.close(); } catch (e) {} }, 1800);
  </script>
</body>
</html>`;
}

// Single instance lock (ensures protocol callbacks open in the existing app instance on Windows/Linux)
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine) => {
    focusMainWindow();
    const deepLinkUrl = commandLine.find((arg) => arg.startsWith('happygen://'));
    if (deepLinkUrl) {
      handleDeepLink(deepLinkUrl);
    }
  });
}

// Deep linking on macOS
app.on('open-url', (event, url) => {
  event.preventDefault();
  handleDeepLink(url);
});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

/**
 * Starts a lightweight local HTTP server for desktop builds.
 * Serves static assets and provides the /api/auth-callback loopback endpoint (POST & GET)
 * so the external system browser (Chrome/Safari/Edge/Firefox) can send auth tokens back into the app.
 */
function startLocalServer(distDir, preferredPort = 28991) {
  if (localServer && serverPort) {
    return Promise.resolve(serverPort);
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const parsedUrl = new URL(req.url, `http://127.0.0.1:${preferredPort}`);

        // CORS + Private Network Access headers so https://happygenstudio.online can POST to localhost/127.0.0.1
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Access-Control-Allow-Private-Network', 'true');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          return res.end();
        }

        // Loopback endpoint (POST): Chrome / Edge / Firefox background fetch from https://happygenstudio.online/auth.html
        if (parsedUrl.pathname === '/api/auth-callback' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              const payload = JSON.parse(body);
              const result = deliverAuthPayload(payload);
              res.statusCode = result.ok ? 200 : 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result.ok ? { success: true } : { error: result.reason }));
            } catch (err) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
            }
          });
          return;
        }

        // Loopback endpoint (GET): Top-level browser redirect fallback (essential for Safari on macOS)
        if (parsedUrl.pathname === '/api/auth-callback' && req.method === 'GET') {
          const encodedData = parsedUrl.searchParams.get('data');
          try {
            const payload = decodeBase64Payload(encodedData);
            deliverAuthPayload(payload);
            const displayName = payload?.user?.displayName || payload?.user?.email || '';
            const html = renderCallbackSuccessHtml(displayName);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            return res.end(html);
          } catch (err) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            return res.end('Invalid authentication callback data.');
          }
        }

        let decodedPath = decodeURIComponent(parsedUrl.pathname);
        if (decodedPath === '/' || decodedPath === '') {
          decodedPath = '/index.html';
        }

        let safePath = path.normalize(path.join(distDir, decodedPath));
        if (!safePath.toLowerCase().startsWith(distDir.toLowerCase())) {
          res.statusCode = 403;
          return res.end('Forbidden');
        }

        // SPA fallback: return index.html if specific file does not exist
        if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
          safePath = path.join(distDir, 'index.html');
        }

        const ext = path.extname(safePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        res.setHeader('Content-Type', contentType);
        if (ext === '.html' || ext === '') {
          res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        }

        const fileBuffer = fs.readFileSync(safePath);
        res.setHeader('Content-Length', fileBuffer.length);
        res.end(fileBuffer);
      } catch (err) {
        res.statusCode = 500;
        res.end('Server error');
      }
    });

    server.listen(preferredPort, '127.0.0.1', () => {
      localServer = server;
      serverPort = server.address().port;
      resolve(serverPort);
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', () => {
          localServer = server;
          serverPort = server.address().port;
          resolve(serverPort);
        });
      } else {
        reject(err);
      }
    });
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: 'HappyGen Studio',
    backgroundColor: '#080811',
    icon: fs.existsSync(path.join(__dirname, '../dist/logo.png'))
      ? path.join(__dirname, '../dist/logo.png')
      : path.join(__dirname, '../public/logo.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
    autoHideMenuBar: true,
    show: false,
  });

  const isDev = process.env.NODE_ENV === 'development';
  const distPath = fs.existsSync(path.join(__dirname, '../dist'))
    ? path.join(__dirname, '../dist')
    : path.join(__dirname, '../public');

  const port = await startLocalServer(distPath, 28991);

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173/#/studio');
  } else {
    mainWindow.loadURL(`http://localhost:${port}/#/studio`);
  }

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[Renderer] [level ${level}] ${message} (${sourceId}:${line})`);
  });

  // Auto-recover if Chromium renderer ever crashes (e.g. GPU driver reset or OOM) instead of staying a blank dark screen
  let lastCrashTime = 0;
  let crashCount = 0;
  mainWindow.webContents.on('render-process-gone', (event, details) => {
    console.error('[Electron] Renderer process gone:', details);
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (details.reason === 'clean-exit') return;
    const now = Date.now();
    if (now - lastCrashTime > 30000) crashCount = 0;
    lastCrashTime = now;
    crashCount += 1;
    if (crashCount <= 3) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          const targetUrl = isDev ? 'http://localhost:5173/#/studio' : `http://localhost:${port}/#/studio`;
          mainWindow.loadURL(targetUrl);
        }
      }, 400);
    }
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error(`[Electron] did-fail-load (${errorCode}): ${errorDescription}`);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // CRITICAL: Block all in-app popup windows. Any link or popup is opened externally in the user's default browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC Handlers for desktop browser authentication (redirects user's default browser directly to OAuth)
ipcMain.handle('start-desktop-auth', async (event, provider) => {
  const port = serverPort || 28991;
  pendingAuthState = crypto.randomBytes(16).toString('hex');
  const authUrl = `${EXTERNAL_AUTH_BASE_URL}?provider=${encodeURIComponent(provider)}&port=${port}&state=${encodeURIComponent(pendingAuthState)}`;
  await shell.openExternal(authUrl);
  return { success: true, url: authUrl };
});

ipcMain.handle('cancel-desktop-auth', () => {
  pendingAuthState = null;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop-auth-error', { cancelled: true, message: 'Sign-in cancelled.' });
  }
  return { cancelled: true };
});

// Trusted hosts for in-app update downloads (GitHub Releases + official site)
const ALLOWED_UPDATE_HOSTS = [
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'happygenstudio.online',
];

function isAllowedUpdateUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_UPDATE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

function downloadInstallerWithProgress(rawUrl, destPath, sendProgress, redirectsLeft = 8) {
  return new Promise((resolve, reject) => {
    if (!isAllowedUpdateUrl(rawUrl)) {
      return reject(new Error('Blocked untrusted update download host.'));
    }

    const partPath = `${destPath}.part`;
    const req = https.get(
      rawUrl,
      { headers: { 'User-Agent': 'HappyGen-Studio-Updater/2.1' } },
      (res) => {
        // Follow GitHub release 301/302/307/308 redirects
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            return reject(new Error('Too many redirects while downloading update.'));
          }
          const nextUrl = new URL(res.headers.location, rawUrl).toString();
          return downloadInstallerWithProgress(nextUrl, destPath, sendProgress, redirectsLeft - 1)
            .then(resolve)
            .catch(reject);
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Download server returned HTTP ${res.statusCode}`));
        }

        const totalBytes = parseInt(res.headers['content-length'] || '0', 10) || 0;
        let loadedBytes = 0;
        let lastEmit = 0;

        const outStream = fs.createWriteStream(partPath);

        res.on('data', (chunk) => {
          loadedBytes += chunk.length;
          const now = Date.now();
          if (now - lastEmit > 120 || (totalBytes > 0 && loadedBytes >= totalBytes)) {
            lastEmit = now;
            const loadedMB = (loadedBytes / (1024 * 1024)).toFixed(1);
            const totalMB = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(1) : null;
            const percent = totalBytes > 0
              ? Math.min(92, Math.max(8, Math.round((loadedBytes / totalBytes) * 90)))
              : 50;
            sendProgress(
              percent,
              totalMB
                ? `Downloading: ${loadedMB} MB / ${totalMB} MB (${percent}%)`
                : `Downloading: ${loadedMB} MB...`
            );
          }
        });

        res.pipe(outStream);

        outStream.on('finish', () => {
          outStream.close(() => {
            try {
              const stat = fs.statSync(partPath);
              if (stat.size < 256 * 1024) {
                try { fs.unlinkSync(partPath); } catch {}
                return reject(new Error('Downloaded installer file appears incomplete or corrupted.'));
              }
              if (fs.existsSync(destPath)) {
                try { fs.unlinkSync(destPath); } catch {}
              }
              fs.renameSync(partPath, destPath);
              resolve({ filePath: destPath, bytes: stat.size });
            } catch (fsErr) {
              try { fs.unlinkSync(partPath); } catch {}
              reject(fsErr);
            }
          });
        });

        outStream.on('error', (err) => {
          try { fs.unlinkSync(partPath); } catch {}
          reject(err);
        });
      }
    );

    req.on('error', (err) => {
      try { fs.unlinkSync(partPath); } catch {}
      reject(err);
    });
  });
}

ipcMain.handle('download-and-install-update', async (event, { url, fileName, autoQuit = true }) => {
  const safeName = path.basename(fileName || 'HappyGen-Studio-Update.exe').replace(/[<>:"/\\|?*]/g, '_');
  const downloadsDir = app.getPath('downloads');
  const destPath = path.join(downloadsDir, safeName);

  const sendProgress = (percent, statusText) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop-update-progress', { percent, statusText });
    }
  };

  sendProgress(5, 'Connecting to GitHub Releases...');
  await downloadInstallerWithProgress(url, destPath, sendProgress);

  sendProgress(96, `Launching ${safeName}...`);
  const openError = await shell.openPath(destPath);
  const launched = !openError;

  if (launched) {
    sendProgress(100, `Installer launched (${safeName})`);
    // On Windows NSIS installers, close the running app gracefully after launching setup so files aren't locked
    const willQuit = Boolean(autoQuit && process.platform === 'win32' && safeName.toLowerCase().endsWith('.exe'));
    if (willQuit) {
      setTimeout(() => {
        try { app.quit(); } catch {}
      }, 1500);
    }
    return { success: true, filePath: destPath, fileName: safeName, launched: true, willQuit };
  }

  sendProgress(100, `Saved to Downloads (${safeName})`);
  shell.showItemInFolder(destPath);
  return {
    success: true,
    filePath: destPath,
    fileName: safeName,
    launched: false,
    willQuit: false,
    openError,
  };
});

ipcMain.handle('open-downloaded-installer', async (_event, filePath) => {
  if (!filePath || typeof filePath !== 'string') return { ok: false };
  const downloadsDir = path.resolve(app.getPath('downloads'));
  const resolved = path.resolve(filePath);
  if (!resolved.toLowerCase().startsWith(downloadsDir.toLowerCase()) || !fs.existsSync(resolved)) {
    return { ok: false, error: 'Installer file not found in Downloads.' };
  }
  const openError = await shell.openPath(resolved);
  return { ok: !openError, error: openError || null };
});

ipcMain.handle('show-installer-in-folder', (_event, filePath) => {
  if (!filePath || typeof filePath !== 'string') return { ok: false };
  const downloadsDir = path.resolve(app.getPath('downloads'));
  const resolved = path.resolve(filePath);
  if (!resolved.toLowerCase().startsWith(downloadsDir.toLowerCase()) || !fs.existsSync(resolved)) {
    return { ok: false };
  }
  shell.showItemInFolder(resolved);
  return { ok: true };
});

app.whenReady().then(async () => {
  await createWindow();

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (localServer) {
    try {
      localServer.close();
    } catch {}
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
