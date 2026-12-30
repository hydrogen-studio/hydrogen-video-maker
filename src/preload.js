const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => async (...args) => {
  const { value, error } = await ipcRenderer.invoke(name, ...args);
  if (error) throw new Error(error);
  return value;
};
contextBridge.exposeInMainWorld('hvm', {
  write: call('ai-write'), speak: call('speak'), voices: call('voices'), freeSpace: call('free-space'), openStudio: call('open-studio'), save: call('save'),
  getSettings: call('settings-get'), saveSettings: call('settings-save'),
  listModels: call('models-list'), pullModel: call('models-pull'), deleteModel: call('models-delete'),
  updateInfo: () => ipcRenderer.invoke('update-info'),
  checkUpdates: () => ipcRenderer.invoke('update-check'),
  onUpdate: (show) => ipcRenderer.on('update-status', (_event, text) => show(text))
});
