const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => async (...args) => {
  const { value, error } = await ipcRenderer.invoke(name, ...args);
  if (error) throw new Error(error);
  return value;
};
contextBridge.exposeInMainWorld('hvm', { write: call('write'), speak: call('speak'), save: call('save') });
