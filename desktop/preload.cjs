const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('skyprepDesktop', {
  isDesktop: true,
  platform: process.platform,
  openMessenger: () => ipcRenderer.invoke('messenger:open'),
  closeMessenger: () => ipcRenderer.invoke('messenger:close'),
  googleAuth: (skyChatUrl) => ipcRenderer.invoke('auth:google', skyChatUrl),
  getPendingAuth: () => ipcRenderer.invoke('auth:pending'),
  onAuthComplete: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('auth:complete', handler);
    return () => ipcRenderer.removeListener('auth:complete', handler);
  },
  onAuthError: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('auth:error', handler);
    return () => ipcRenderer.removeListener('auth:error', handler);
  },
});
