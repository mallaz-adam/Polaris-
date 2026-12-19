import { contextBridge, ipcRenderer } from 'electron';
import type { PolarisBridge } from '../shared/library-types.cjs';

const bridge: PolarisBridge = {
  onToggleSolitude(callback) {
    const listener = () => callback();
    ipcRenderer.on('polaris:toggle-solitude', listener);
    return () => ipcRenderer.removeListener('polaris:toggle-solitude', listener);
  },
  openLibrary: () => ipcRenderer.invoke('polaris:open-library'),
  listManuscripts: (query) => ipcRenderer.invoke('polaris:list-manuscripts', query),
  readManuscript: (id) => ipcRenderer.invoke('polaris:read-manuscript', id),
  saveManuscript: (record) => ipcRenderer.invoke('polaris:save-manuscript', record),
  savePreferences: (preferences) => ipcRenderer.invoke('polaris:save-preferences', preferences),
  saveBeforeClose: (record, preferences) => ipcRenderer.sendSync('polaris:save-before-close', record, preferences) === true,
  deleteManuscript: (id) => ipcRenderer.invoke('polaris:delete-manuscript', id),
  restoreManuscript: (id) => ipcRenderer.invoke('polaris:restore-manuscript', id),
  trashManuscript: (id) => ipcRenderer.invoke('polaris:trash-manuscript', id),
  backUp: () => ipcRenderer.invoke('polaris:back-up'),
  exportManuscript: (title, body, format) => ipcRenderer.invoke('polaris:export-manuscript', title, body, format),
};

contextBridge.exposeInMainWorld('polarisDesktop', bridge);
