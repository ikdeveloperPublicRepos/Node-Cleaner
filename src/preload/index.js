import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  scanFolder: (folderPath) => ipcRenderer.invoke('scan-folder', folderPath),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  openFolder: (folderPath) => ipcRenderer.invoke('open-folder', folderPath),
  deleteFolder: (folderPath) => ipcRenderer.invoke('delete-folder', folderPath),
  onScanProgress: (callback) => ipcRenderer.on('scan-progress', (_, data) => callback(data)),
  removeScanProgress: () => ipcRenderer.removeAllListeners('scan-progress')
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}
