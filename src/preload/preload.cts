import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('polarisDesktop', {
  onToggleSolitude(callback: () => void) {
    const listener = () => callback();
    ipcRenderer.on('polaris:toggle-solitude', listener);
    return () => ipcRenderer.removeListener('polaris:toggle-solitude', listener);
  },
});
