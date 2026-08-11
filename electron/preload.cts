import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('kboard', {
  loadWorkspace: () => ipcRenderer.invoke('workspace:load'),
  saveWorkspace: (workspace: unknown) => ipcRenderer.invoke('workspace:save', workspace),
  getDataPath: () => ipcRenderer.invoke('workspace:dataPath'),
  importWorkspace: () => ipcRenderer.invoke('workspace:import'),
  exportWorkspace: (workspace: unknown) => ipcRenderer.invoke('workspace:export', workspace),
  onImportRequested: (callback: () => void) => {
    ipcRenderer.on('menu:import', callback)
    return () => ipcRenderer.removeListener('menu:import', callback)
  },
  onExportRequested: (callback: () => void) => {
    ipcRenderer.on('menu:export', callback)
    return () => ipcRenderer.removeListener('menu:export', callback)
  },
})
