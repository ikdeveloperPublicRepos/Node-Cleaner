import { app, shell, BrowserWindow, dialog, ipcMain } from 'electron'
import { readdir, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

async function getDirectorySize(directoryPath) {
  const entries = await readdir(directoryPath, { withFileTypes: true })
  let size = 0

  for (const entry of entries) {
    const entryPath = join(directoryPath, entry.name)

    if (entry.isDirectory()) {
      size += await getDirectorySize(entryPath)
    } else if (entry.isFile()) {
      size += (await stat(entryPath)).size
    }
  }

  return size
}

async function scanForNodeModules(directoryPath, results, sender) {
  const entries = await readdir(directoryPath, { withFileTypes: true })

  for (const entry of entries) {
    if (!entry.isDirectory()) continue

    const entryPath = join(directoryPath, entry.name)

    if (entry.name === 'node_modules') {
      const directoryStats = await stat(entryPath)
      const size = await getDirectorySize(entryPath)

      sender('scan-progress', { count: results.length + 1, currentPath: entryPath })
      results.push({
        path: entryPath,
        sizeMB: Number((size / (1024 * 1024)).toFixed(2)),
        lastModified: directoryStats.mtime.toISOString()
      })
      continue
    }

    await scanForNodeModules(entryPath, results, sender)
  }
}

ipcMain.handle('scan-folder', async (_, folderPath) => {
  if (typeof folderPath !== 'string' || !folderPath.trim()) {
    throw new TypeError('A folder path is required')
  }

  const resolvedPath = resolve(folderPath)
  const directoryStats = await stat(resolvedPath)

  if (!directoryStats.isDirectory()) {
    throw new Error('The provided path is not a directory')
  }

  const win = BrowserWindow.getAllWindows()[0]
  const sender = (channel, data) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, data)
    }
  }

  const results = []
  await scanForNodeModules(resolvedPath, results, sender)
  return results
})

ipcMain.handle('select-folder', async () => {
  const win = BrowserWindow.getAllWindows()[0]
  const result = await dialog.showOpenDialog(win, {
    properties: ['openDirectory']
  })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('open-folder', async (_, folderPath) => {
  if (typeof folderPath !== 'string' || !folderPath.trim()) {
    throw new TypeError('A folder path is required')
  }

  const error = await shell.openPath(folderPath)
  if (error) throw new Error(error)
})

ipcMain.handle('delete-folder', async (_, folderPath) => {
  if (typeof folderPath !== 'string' || !folderPath.trim()) {
    throw new TypeError('A folder path is required')
  }

  const resolvedPath = resolve(folderPath)
  await stat(resolvedPath)
  await rm(resolvedPath, { recursive: true, force: true })
})

function createWindow() {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 680,
    show: false,
    title: 'Node Cleaner',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0f0f1a', symbolColor: '#00d4ff', height: 40 },
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
