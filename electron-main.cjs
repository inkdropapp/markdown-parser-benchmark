const { app, BrowserWindow, ipcMain, session } = require('electron')
const path = require('node:path')

const { toMdast, toMdastJson } = require('@inkdropapp/markdown-rs-node')

ipcMain.handle('parse:toMdast', (_, source, options) => toMdast(source, options))
ipcMain.handle('parse:toMdastJson', (_, source, options) =>
  toMdastJson(source, options),
)

app.whenReady().then(async () => {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Cross-Origin-Opener-Policy': ['same-origin'],
        'Cross-Origin-Embedder-Policy': ['require-corp'],
      },
    })
  })

  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      nodeIntegrationInWorker: true,
      sandbox: false,
      // Bench only: Inkdrop production wouldn't disable this. The bench loads
      // ESM packages off node_modules via dynamic import; without this flag
      // Chromium blocks cross-directory file:// imports as a CORS violation.
      // In production Webpack bundles everything so the issue doesn't arise.
      webSecurity: false,
    },
  })

  win.webContents.on('render-process-gone', (_e, details) => {
    process.stderr.write(`\nrenderer crashed: ${JSON.stringify(details)}\n`)
    app.exit(2)
  })

  await win.loadFile(path.join(__dirname, 'electron-renderer.html'))
})
