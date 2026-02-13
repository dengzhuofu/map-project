import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  exportPng: (rect) => ipcRenderer.invoke('export:captureAndSave', rect),
  tdtWfs: (params) => ipcRenderer.invoke('tdt:wfs', params),
  createMap: (params) => ipcRenderer.invoke('mcp:createMap', params),
  callTool: (name, args) => ipcRenderer.invoke('mcp:callTool', { name, args })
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
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
