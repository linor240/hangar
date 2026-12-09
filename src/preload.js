const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hangar', {
  scan: () => ipcRenderer.invoke('scan'),
  launch: (id) => ipcRenderer.invoke('launch', id),
  icon: (file) => ipcRenderer.invoke('icon', file),
  toggle: (list, id) => ipcRenderer.invoke('toggle', list, id),
  setCover: (id, reset) => ipcRenderer.invoke('set-cover', id, reset),
  addCustom: () => ipcRenderer.invoke('add-custom'),
  renameCustom: (id, title) => ipcRenderer.invoke('rename-custom', id, title),
  removeCustom: (id) => ipcRenderer.invoke('remove-custom', id),
  openFolder: (id) => ipcRenderer.invoke('open-folder', id),
  openStore: (id) => ipcRenderer.invoke('open-store', id),
  saveSettings: (s) => ipcRenderer.invoke('save-settings', s),
  version: () => ipcRenderer.invoke('version'),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  downloadUpdate: () => ipcRenderer.invoke('update-download'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdateStatus: (cb) => ipcRenderer.on('update-status', (_e, s) => cb(s)),
});
