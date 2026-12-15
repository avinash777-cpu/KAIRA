const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kairaDesktop', {
  captureScreen: () => ipcRenderer.invoke('kaira:capture'),
  show: () => ipcRenderer.send('kaira:show'),
  quit: () => ipcRenderer.send('kaira:quit'),
});
