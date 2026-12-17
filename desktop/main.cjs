const { app, BaseWindow, WebContentsView, ipcMain, shell, session, Menu, dialog } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const DEV_URL = process.env.SKYPREP_DEV_URL || '';
const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'dist', 'index.html');
const PRELOAD = path.join(__dirname, 'preload.cjs');
const MESSENGER_URL = 'https://www.facebook.com/messages/t';
const MESSENGER_SPLIT = 0.42;
const DEFAULT_SKYCHAT_URL = process.env.SKYCHAT_URL || '';

const LOG_DIR = path.join(process.env.APPDATA || process.env.LOCALAPPDATA || process.cwd(), 'SkyPrep');
const LOG_FILE = path.join(LOG_DIR, 'startup.log');

function logStartup(message) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${message}\n`);
  } catch {
    // Logging must never stop the app from starting.
  }
}

process.on('unhandledRejection', (error) => {
  logStartup(`unhandled rejection: ${error instanceof Error ? error.stack : String(error)}`);
  console.error('[desktop] unhandled rejection', error);
});
process.on('uncaughtException', (error) => {
  logStartup(`uncaught exception: ${error instanceof Error ? error.stack : String(error)}`);
  console.error('[desktop] uncaught exception', error);
  try {
    dialog.showErrorBox(
      'SkyPrep could not start',
      `${error instanceof Error ? error.message : String(error)}\n\nA log was written to:\n${LOG_FILE}`
    );
  } catch {
    // Ignore dialog failures.
  }
  app.quit();
});
logStartup(`starting SkyPrep ${app.getVersion()} on ${process.platform} ${process.arch}`);

let win = null;
let appView = null;
let messengerView = null;
let messengerOpen = false;
let authServer = null;
let authTimer = null;
let pendingAuth = null;
let pendingAuthTimer = null;

function closeAuthServer() {
  if (authTimer) clearTimeout(authTimer);
  authTimer = null;
  if (authServer) {
    try {
      authServer.close();
    } catch {
      // Already closed.
    }
    authServer = null;
  }
}

function startGoogleAuth(skyChatUrl) {
  let base;
  try {
    base = new URL(String(skyChatUrl || DEFAULT_SKYCHAT_URL));
  } catch {
    return Promise.resolve({ ok: false, error: 'SkyChat URL is not valid.' });
  }
  if (!['https:', 'http:'].includes(base.protocol)) {
    return Promise.resolve({ ok: false, error: 'SkyChat URL must use HTTP or HTTPS.' });
  }
  closeAuthServer();
  const state = crypto.randomBytes(18).toString('hex');

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const requestUrl = new URL(req.url || '/', 'http://127.0.0.1');
      if (req.method !== 'GET' || requestUrl.pathname !== `/auth/${state}`) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found.');
        return;
      }
      const token = requestUrl.searchParams.get('skyprep_token') || '';
      const refreshToken = requestUrl.searchParams.get('skyprep_refresh') || '';
      let user = null;
      try {
        user = JSON.parse(requestUrl.searchParams.get('skyprep_user') || 'null');
      } catch {
        user = null;
      }
      if (!token || !user?.id) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h1>Sign-in failed</h1><p>SkyChat did not return an account. Close this tab and try again.</p>');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<!doctype html><meta charset="utf-8"><title>SkyPrep signed in</title>' +
          '<style>body{font-family:system-ui,sans-serif;background:#edf8ff;color:#0d3550;display:grid;place-items:center;height:100vh;margin:0}main{text-align:center;background:#fff;padding:36px 42px;border-radius:22px;box-shadow:0 18px 60px rgba(17,94,140,.16)}h1{margin:0 0 8px}p{margin:0;color:#4b7188}</style>' +
          '<main><h1>You are signed in to SkyPrep.</h1><p>You can close this tab and return to the app.</p></main>'
      );
      closeAuthServer();
      pendingAuth = { token, refreshToken: refreshToken || undefined, user };
      if (pendingAuthTimer) clearTimeout(pendingAuthTimer);
      pendingAuthTimer = setTimeout(() => {
        pendingAuth = null;
        pendingAuthTimer = null;
      }, 10_000);
      if (appView && !appView.webContents.isDestroyed()) {
        appView.webContents.send('auth:complete', pendingAuth);
        if (win && !win.isDestroyed()) win.show();
      }
    });
    authServer = server;
    server.once('error', (error) => {
      closeAuthServer();
      resolve({ ok: false, error: error instanceof Error ? error.message : 'Could not start the sign-in listener.' });
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        closeAuthServer();
        resolve({ ok: false, error: 'Could not start the sign-in listener.' });
        return;
      }
      const returnTo = `http://127.0.0.1:${address.port}/auth/${state}`;
      base.searchParams.set('auth', 'google');
      base.searchParams.set('return', returnTo);
      shell.openExternal(base.toString()).catch((error) => {
        closeAuthServer();
        resolve({ ok: false, error: error instanceof Error ? error.message : 'Could not open the browser.' });
      });
      authTimer = setTimeout(() => {
        closeAuthServer();
        if (appView && !appView.webContents.isDestroyed()) {
          appView.webContents.send('auth:error', { error: 'Google sign-in timed out. Please try again.' });
        }
      }, 10 * 60 * 1000);
      resolve({ ok: true });
    });
  });
}

function allowedMessengerUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    const host = url.hostname.toLowerCase();
    return ['facebook.com', 'messenger.com', 'm.me', 'fb.com', 'fbcdn.net', 'facebook.net'].some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

function contentSize() {
  const bounds = win.getContentBounds();
  return { width: Math.max(bounds.width, 1), height: Math.max(bounds.height, 1) };
}

function layout() {
  if (!win || win.isDestroyed() || !appView) return;
  const { width, height } = contentSize();
  const split = Math.round(width * MESSENGER_SPLIT);
  appView.setBounds({
    x: 0,
    y: 0,
    width: messengerOpen ? Math.max(width - split, 360) : width,
    height,
  });
  if (messengerOpen && messengerView) {
    messengerView.setBounds({ x: width - split, y: 0, width: split, height });
  }
}

function createMessengerView() {
  if (messengerView) return;
  messengerView = new WebContentsView({
    webPreferences: {
      partition: 'persist:messenger',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      backgroundThrottling: false,
    },
  });
  messengerView.setBackgroundColor('#ffffff');
  const contents = messengerView.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    if (allowedMessengerUrl(url)) void contents.loadURL(url);
    else void shell.openExternal(url);
    return { action: 'deny' };
  });
  const blockExternal = (event, url) => {
    if (allowedMessengerUrl(url)) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) void shell.openExternal(url);
  };
  contents.on('will-navigate', blockExternal);
  contents.on('will-redirect', blockExternal);
  contents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    console.warn(`[messenger] failed ${code} ${description} ${url}`);
  });
  win.contentView.addChildView(messengerView);
}

async function openMessenger() {
  if (!win || win.isDestroyed()) return false;
  createMessengerView();
  messengerOpen = true;
  layout();
  try {
    await messengerView.webContents.loadURL(MESSENGER_URL);
    return true;
  } catch (error) {
    console.warn('[messenger] could not open', error);
    return false;
  }
}

function closeMessenger() {
  if (!messengerView) return;
  messengerOpen = false;
  if (win && !win.isDestroyed()) win.contentView.removeChildView(messengerView);
  messengerView.webContents.close();
  messengerView = null;
  layout();
}

function createWindow() {
  win = new BaseWindow({
    width: 1420,
    height: 920,
    show: false,
    minWidth: 980,
    minHeight: 620,
    title: 'SkyPrep',
    backgroundColor: '#edf8ff',
    icon: path.join(ROOT, 'build', 'icon.ico'),
  });
  Menu.setApplicationMenu(null);

  appView = new WebContentsView({
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  win.contentView.addChildView(appView);
  appView.setBackgroundColor('#edf8ff');

  appView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  appView.webContents.on('will-navigate', (event, url) => {
    const dev = DEV_URL && url.startsWith(DEV_URL);
    if (!url.startsWith('file:') && !dev) {
      event.preventDefault();
      if (/^https?:/i.test(url)) void shell.openExternal(url);
    }
  });

  const load = DEV_URL
    ? appView.webContents.loadURL(`${DEV_URL}#/`)
    : appView.webContents.loadFile(INDEX, { hash: '/' });
  load
    .then(() => {
      if (!process.env.SKYPREP_HIDE_WINDOW) win.show();
    })
    .catch((error) => {
      logStartup(`failed to load SkyPrep: ${error instanceof Error ? error.stack : String(error)}`);
      console.error('[desktop] failed to load SkyPrep', error);
      dialog.showErrorBox(
        'SkyPrep could not load',
        `${error instanceof Error ? error.message : String(error)}\n\nA log was written to:\n${LOG_FILE}`
      );
    });

  win.on('resize', layout);
  win.on('maximize', layout);
  win.on('unmaximize', layout);
  win.on('enter-full-screen', layout);
  win.on('leave-full-screen', layout);
  win.on('closed', () => {
    win = null;
    appView = null;
    messengerView = null;
  });
  layout();
}

ipcMain.handle('auth:pending', () => {
  const payload = pendingAuth;
  pendingAuth = null;
  if (pendingAuthTimer) clearTimeout(pendingAuthTimer);
  pendingAuthTimer = null;
  return payload;
});

ipcMain.handle('auth:google', (event, skyChatUrl) => {
  if (!appView || event.sender !== appView.webContents) return { ok: false, error: 'Sign-in is not available.' };
  return startGoogleAuth(skyChatUrl);
});

ipcMain.handle('messenger:open', (event) => {
  if (!appView || event.sender !== appView.webContents) return false;
  return openMessenger();
});

ipcMain.handle('messenger:close', (event) => {
  if (!appView || event.sender !== appView.webContents) return false;
  closeMessenger();
  return true;
});

app.whenReady().then(() => {
  const allowedPermissions = new Set([
    'notifications',
    'clipboard-sanitized-write',
    'media',
    'camera',
    'microphone',
    'display-capture',
    'fullscreen',
  ]);
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => allowedPermissions.has(permission));
  session.fromPartition('persist:messenger').setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  createWindow();
  app.on('activate', () => {
    if (!win) createWindow();
  });
});

app.on('window-all-closed', () => {
  closeAuthServer();
  app.quit();
});
