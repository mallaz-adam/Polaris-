import { join } from 'node:path';
import { app, BrowserWindow, Menu, protocol, session } from 'electron';
import { devUrl } from './dev-endpoint.mjs';
import { confirmUnsavedClose, registerLibrary } from './library-ipc.cjs';
import { registerRendererProtocol, rendererUrl } from './renderer-protocol.cjs';

const isDevelopment = !app.isPackaged && process.env.POLARIS_DEV === '1';

// Polaris never goes online. Without this, Chromium looks for a proxy when it starts.
app.commandLine.appendSwitch('no-proxy-server');
// Keeps the taskbar button and its shortcuts together. The same name is in package.json.
if (app.isPackaged) app.setAppUserModelId('com.mallazadam.polaris');

protocol.registerSchemesAsPrivileged([
  { scheme: 'polaris', privileges: { standard: true, secure: true, corsEnabled: true } },
]);
app.enableSandbox();

// Two windows on one library could overwrite each other's words.
const isOnlyInstance = app.requestSingleInstanceLock();
if (!isOnlyInstance) app.quit();
app.on('second-instance', () => {
  const [window] = BrowserWindow.getAllWindows();
  if (window?.isMinimized()) window.restore();
  window?.focus();
});

async function openWindow(): Promise<void> {
  const window = new BrowserWindow({
    title: 'Polaris',
    width: 1120,
    height: 780,
    backgroundColor: '#1a1b19',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      devTools: isDevelopment,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-frame-navigate', (event) => event.preventDefault());
  window.webContents.on('will-redirect', (event) => event.preventDefault());
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  window.webContents.on('before-input-event', (event, input) => {
    if (input.key !== 'F11' || input.isComposing || input.alt || input.control || input.meta || input.shift) return;
    event.preventDefault();
    if (input.type === 'keyDown' && !input.isAutoRepeat) window.webContents.send('polaris:toggle-solitude');
  });
  confirmUnsavedClose(window);
  window.once('ready-to-show', () => window.show());

  const url = new URL(isDevelopment ? devUrl : rendererUrl);
  if (!app.isPackaged && (isDevelopment || process.argv.includes('--writing-review'))) {
    url.hash = 'writing-review';
  }
  await window.loadURL(url.href);
}

app.on('window-all-closed', () => app.quit());

void app.whenReady().then(async () => {
  if (!isOnlyInstance) return;
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => {
    respond(false);
  });
  Menu.setApplicationMenu(null);

  if (!isDevelopment) {
    registerRendererProtocol(join(__dirname, '../renderer'));
  }

  registerLibrary();
  await openWindow();
}).catch((error: unknown) => {
  console.error('Polaris could not start.', error);
  app.exit(1);
});
