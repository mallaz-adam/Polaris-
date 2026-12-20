import { writeFile } from 'node:fs/promises';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { fileName, Library, toMarkdown } from './library.cjs';

export function registerLibrary() {
  const library = new Library(app.getPath('userData'));

  app.on('will-quit', () => library.close());

  ipcMain.handle('polaris:open-library', () => {
    const opened = library.open();
    // Once the window has what it needs. A copy that fails is tried again at the next opening.
    setTimeout(() => void library.keepDailyCopy().catch((error: unknown) => console.error('The copy of the library could not be made.', error)), 4000).unref();
    return opened;
  });
  ipcMain.handle('polaris:list-manuscripts', (_event, query: unknown) => library.list(query));
  ipcMain.handle('polaris:read-manuscript', (_event, id: unknown) => library.read(id));
  ipcMain.handle('polaris:save-manuscript', (_event, record: unknown) => library.save(record));
  ipcMain.handle('polaris:finish-manuscript', (_event, id: unknown, design: unknown, at: unknown) => library.finish(id, design, at));
  ipcMain.handle('polaris:list-notes', (_event, id: unknown) => library.notes(id));
  ipcMain.handle('polaris:save-note', (_event, note: unknown) => library.saveNote(note));
  ipcMain.handle('polaris:delete-note', (_event, id: unknown) => library.deleteNote(id));
  ipcMain.handle('polaris:save-preferences', (_event, value: unknown) => library.savePreferences(value));
  ipcMain.handle('polaris:delete-manuscript', (_event, id: unknown) => library.discard(id));
  ipcMain.handle('polaris:restore-manuscript', (_event, id: unknown) => library.restore(id));
  ipcMain.handle('polaris:trash-manuscript', (_event, id: unknown) => library.release(id, (path) => shell.trashItem(path)));

  ipcMain.on('polaris:save-before-close', (event, record: unknown, notes: unknown, preferences: unknown) => {
    let saved = true;
    try {
      if (record !== null) library.save(record);
      if (Array.isArray(notes)) for (const note of notes) library.saveNote(note);
    } catch (error) {
      console.error('Polaris could not save before closing.', error);
      saved = false;
    }
    try {
      library.savePreferences(preferences);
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

  ipcMain.handle('polaris:bring-back', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) throw new Error('Nowhere to ask.');
    const { canceled, filePaths } = await dialog.showOpenDialog(window, {
      title: 'Choose Polaris.db from a backup',
      buttonLabel: 'Bring back',
      defaultPath: app.getPath('documents'),
      filters: [{ name: 'Polaris backup', extensions: ['db'] }],
      properties: ['openFile'],
    });
    return canceled || !filePaths[0] ? null : library.bringBack(filePaths[0]);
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
