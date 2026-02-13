import { app, shell, BrowserWindow, ipcMain, session, globalShortcut, dialog } from 'electron'
import { join } from 'path'
import { writeFile } from 'fs/promises'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { McpService } from './mcp'

const mcpService = new McpService()

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })
  if (is.dev) {
    mainWindow.webContents.openDevTools({
      mode: 'bottom'
    })
  }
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
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' http://*.virtualearth.net https://*.virtualearth.net blob:;" +
            "connect-src 'self' http://*.virtualearth.net https://*.virtualearth.net https://dev.virtualearth.net http://webrd02.is.autonavi.com http://webst02.is.autonavi.com http://wprd01.is.autonavi.com https://gisserver.tianditu.gov.cn https://*.tianditu.gov.cn https://api.cesium.com;" +
            "img-src 'self' data: https: http:;" +
            "style-src 'self' 'unsafe-inline';" +
            "worker-src 'self' blob:;" + // 允许 worker 来自自身和 Blob URL
            "child-src 'self' blob:;" + // 允许 iframe 和 worker 来自自身和 Blob
            "object-src 'self';"
        ]
      }
    })
  })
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

  ipcMain.handle('export:captureAndSave', async (_, { x, y, width, height } = {}) => {
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow
    if (!win) return { canceled: true }

    const defaultPath = join(app.getPath('pictures'), `gis-export-${Date.now()}.png`)
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: '导出 PNG',
      defaultPath,
      filters: [{ name: 'PNG', extensions: ['png'] }]
    })
    if (canceled || !filePath) return { canceled: true }

    // Use rect if provided, otherwise capture full page
    const rect = (x !== undefined && y !== undefined && width && height) 
      ? { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }
      : undefined
      
    const image = await win.webContents.capturePage(rect)
    await writeFile(filePath, image.toPNG())
    return { canceled: false, filePath }
  })

  ipcMain.handle('tdt:wfs', async (_, { typeName, bbox, maxFeatures } = {}) => {
    const safeTypeName = typeof typeName === 'string' ? typeName : ''
    const safeBbox = typeof bbox === 'string' ? bbox : ''
    const safeMax = Number.isFinite(Number(maxFeatures)) ? Number(maxFeatures) : 3000

    if (!safeTypeName || !safeBbox) {
      return { ok: false, status: 0, error: 'Missing parameters' }
    }

    const params = new URLSearchParams({
      service: 'WFS',
      version: '1.1.0',
      request: 'GetFeature',
      typeName: safeTypeName,
      srsName: 'EPSG:4326',
      outputFormat: 'application/json',
      bbox: safeBbox,
      maxFeatures: String(safeMax)
    })

    const urls = [
      `https://gisserver.tianditu.gov.cn/TDTService/wfs?${params.toString()}`,
      `http://gisserver.tianditu.gov.cn/TDTService/wfs?${params.toString()}`
    ]

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20000)
    try {
      for (const url of urls) {
        try {
          const res = await fetch(url, { signal: controller.signal })
          const status = res.status
          const contentType = res.headers.get('content-type') || ''
          const text = await res.text()

          if (!res.ok) continue
          if (!/json/i.test(contentType)) continue

          try {
            const json = JSON.parse(text)
            return { ok: true, status, json }
          } catch (e) {
            continue
          }
        } catch (e) {}
      }
      return { ok: false, status: 0, error: 'Request failed' }
    } finally {
      clearTimeout(timer)
    }
  })

  ipcMain.handle('mcp:createMap', async (_, params) => {
    try {
      const result = await mcpService.createMap(params)
      return { success: true, result }
    } catch (error: any) {
      console.error('MCP CreateMap Error:', error)
      return { success: false, error: error.message || String(error) }
    }
  })

  ipcMain.handle('mcp:callTool', async (_, { name, args }) => {
    try {
      const result = await mcpService.callTool(name, args)
      return { success: true, result }
    } catch (error: any) {
      console.error(`MCP CallTool ${name} Error:`, error)
      return { success: false, error: error.message || String(error) }
    }
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  globalShortcut.register('CommandOrControl+Shift+I', () => {
    const focusedWindow = BrowserWindow.getFocusedWindow()
    if (focusedWindow) {
      focusedWindow.webContents.toggleDevTools()
    }
  })
  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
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
