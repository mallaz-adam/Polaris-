import { join } from 'node:path';
import { app, BrowserWindow, Menu, protocol, session } from 'electron';
import { devUrl } from './dev-endpoint.mjs';
import { registerRendererProtocol, rendererUrl } from './renderer-protocol.cjs';

const isDevelopment = !app.isPackaged && process.env.POLARIS_DEV === '1';

protocol.registerSchemesAsPrivileged([
  { scheme: 'polaris', privileges: { standard: true, secure: true, corsEnabled: true } },
]);
app.enableSandbox();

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
  window.once('ready-to-show', () => window.show());

  const url = new URL(isDevelopment ? devUrl : rendererUrl);
  if (!app.isPackaged && (isDevelopment || process.argv.includes('--writing-review'))) {
    url.hash = 'writing-review';
  }
  await window.loadURL(url.href);
}

app.on('window-all-closed', () => app.quit());

void app.whenReady().then(async () => {
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => {
    respond(false);
  });
  Menu.setApplicationMenu(null);

  if (!isDevelopment) {
    registerRendererProtocol(join(__dirname, '../renderer'));
  }

  await openWindow();
}).catch((error: unknown) => {
  console.error('Polaris could not start.', error);
  app.exit(1);
});
