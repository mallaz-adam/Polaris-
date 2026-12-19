import { writeFile } from 'node:fs/promises';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { Library } from './library.cjs';

function fileName(title: string) {
  const safe = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '');
  return !safe || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(safe) ? 'Untitled' : safe;
}

/** Markdown joins single line breaks, so each one inside a paragraph becomes a hard break. */
function toMarkdown(title: string, body: string) {
  const heading = title.replace(/\s+/g, ' ').trim();
  const text = body.replace(/([^\n])\n(?=[^\n])/g, '$1  \n');
  return heading ? `# ${heading}\n\n${text}` : text;
}

export function registerLibrary() {
  const library = new Library(app.getPath('userData'));

  ipcMain.handle('polaris:open-library', () => library.open());
  ipcMain.handle('polaris:list-manuscripts', (_event, query: unknown) => library.list(query));
  ipcMain.handle('polaris:read-manuscript', (_event, id: unknown) => library.read(id));
  ipcMain.handle('polaris:save-manuscript', (_event, record: unknown) => library.save(record));
  ipcMain.handle('polaris:save-preferences', (_event, value: unknown) => library.savePreferences(value));
  ipcMain.handle('polaris:delete-manuscript', (_event, id: unknown) => library.discard(id));
  ipcMain.handle('polaris:restore-manuscript', (_event, id: unknown) => library.restore(id));
  ipcMain.handle('polaris:trash-manuscript', (_event, id: unknown) => shell.trashItem(library.deletedPath(id)));

  ipcMain.on('polaris:save-before-close', (event, record: unknown, preferences: unknown) => {
    let saved = true;
    try {
      if (record !== null) library.saveNow(record);
    } catch (error) {
      console.error('Polaris could not save before closing.', error);
      saved = false;
    }
    try {
      library.savePreferencesNow(preferences);
    } catch (error) {
      console.error('Polaris could not save its preferences.', error);
    }
    event.returnValue = saved;
  });

  ipcMain.handle('polaris:back-up', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) throw new Error('Nowhere to ask.');
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: 'Choose where to keep a copy of your writings',
      buttonLabel: 'Back up here',
      defaultPath: app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory'],
    });
    return canceled || !filePaths[0] ? null : library.backup(filePaths[0]);
  });

  ipcMain.handle('polaris:export-manuscript', async (event, title: unknown, body: unknown, format: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window || typeof title !== 'string' || typeof body !== 'string') throw new Error('Nothing to export.');
    const markdown = format === 'md';
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: 'Export manuscript',
      defaultPath: `${fileName(title)}.${markdown ? 'md' : 'txt'}`,
      filters: [markdown ? { name: 'Markdown', extensions: ['md'] } : { name: 'Text', extensions: ['txt'] }],
    });
    if (canceled || !filePath) return false;
    const text = title.trim() ? `${title.trim()}\n\n${body}` : body;
    await writeFile(filePath, markdown ? toMarkdown(title, body) : text, 'utf8');
    return true;
  });
}

/** The page blocks closing only when its last save failed. */
export function confirmUnsavedClose(window: BrowserWindow) {
  window.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(window, {
      type: 'warning',
      title: 'Polaris',
      message: 'Your latest words could not be saved.',
      detail: 'Keep Polaris open to copy or export your manuscript, or close it and lose the changes since the last save.',
      buttons: ['Keep writing', 'Close without saving'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (choice === 1) event.preventDefault();
  });
}
