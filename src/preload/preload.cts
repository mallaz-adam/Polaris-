import { contextBridge, ipcRenderer } from 'electron';
import type { PolarisBridge } from '../shared/library-types.cjs';

const bridge: PolarisBridge = {
  onToggleSolitude(callback) {
    const listener = () => callback();
    ipcRenderer.on('polaris:toggle-solitude', listener);
    return () => ipcRenderer.removeListener('polaris:toggle-solitude', listener);
  },
  openLibrary: () => ipcRenderer.invoke('polaris:open-library'),
  listManuscripts: () => ipcRenderer.invoke('polaris:list-manuscripts'),
  readManuscript: (id) => ipcRenderer.invoke('polaris:read-manuscript', id),
  saveManuscript: (record) => ipcRenderer.invoke('polaris:save-manuscript', record),
  savePreferences: (preferences) => ipcRenderer.invoke('polaris:save-preferences', preferences),
  saveBeforeClose: (record, preferences) => ipcRenderer.sendSync('polaris:save-before-close', record, preferences) === true,
  trashManuscript: (id) => ipcRenderer.invoke('polaris:trash-manuscript', id),
  exportText: (title, body) => ipcRenderer.invoke('polaris:export-text', title, body),
};

contextBridge.exposeInMainWorld('polarisDesktop', bridge);
