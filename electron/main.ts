import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'

const currentDir = dirname(fileURLToPath(import.meta.url))
const isDev = !app.isPackaged

function dataPath() {
  return join(app.getPath('userData'), 'workspace.json')
}

async function readWorkspace() {
  try {
    return JSON.parse(await readFile(dataPath(), 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

async function writeWorkspace(value: unknown) {
  const target = dataPath()
  const temporary = `${target}.tmp`
  await mkdir(dirname(target), { recursive: true })
  await writeFile(temporary, JSON.stringify(value, null, 2), 'utf8')
  await rename(temporary, target)
  return { savedAt: new Date().toISOString() }
}

async function importWorkspace(window: BrowserWindow) {
  const result = await dialog.showOpenDialog(window, {
    title: 'Import KBoard workspace',
    properties: ['openFile'],
    filters: [{ name: 'KBoard workspace', extensions: ['json'] }],
  })
  if (result.canceled || !result.filePaths[0]) return null
  const contents = await readFile(result.filePaths[0], 'utf8')
  if (Buffer.byteLength(contents, 'utf8') > 25 * 1024 * 1024) throw new Error('Workspace files must be smaller than 25 MB.')
  return JSON.parse(contents) as unknown
}

async function exportWorkspace(window: BrowserWindow, value: unknown) {
  const result = await dialog.showSaveDialog(window, {
    title: 'Export KBoard workspace',
    defaultPath: `kboard-workspace-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'KBoard workspace', extensions: ['json'] }],
  })
  if (result.canceled || !result.filePath) return false
  await writeFile(result.filePath, JSON.stringify(value, null, 2), 'utf8')
  return true
}

function installMenu(window: BrowserWindow) {
  const menu = Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [
        { label: 'Import Workspace…', accelerator: 'CmdOrCtrl+O', click: () => window.webContents.send('menu:import') },
        { label: 'Export Workspace…', accelerator: 'CmdOrCtrl+Shift+S', click: () => window.webContents.send('menu:export') },
        { type: 'separator' },
        process.platform === 'darwin' ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
  ])
  Menu.setApplicationMenu(menu)
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#101217',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: join(currentDir, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (isDev) void window.loadURL('http://localhost:5173')
  else void window.loadFile(join(currentDir, '../dist/index.html'))
  installMenu(window)
}

app.whenReady().then(() => {
  ipcMain.handle('workspace:load', readWorkspace)
  ipcMain.handle('workspace:save', (_event, value) => writeWorkspace(value))
  ipcMain.handle('workspace:dataPath', () => dataPath())
  ipcMain.handle('workspace:import', event => importWorkspace(BrowserWindow.fromWebContents(event.sender)!))
  ipcMain.handle('workspace:export', (event, value) => exportWorkspace(BrowserWindow.fromWebContents(event.sender)!, value))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
