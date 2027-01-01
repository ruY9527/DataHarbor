import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { LocalStore } from './storage/local-store'
import { electronVault } from './storage/vault'
import { MetadataCache } from './core/metadata-cache'
import { TunnelManager } from './core/tunnel-manager'
import { ConnectionManager } from './core/connection-manager'
import { QueryExecutor } from './core/query-executor'
import { ExportEngine } from './core/export-engine'
import { SchemaDiffService } from './core/schema-diff'
import { ErGraphBuilder } from './core/er-builder'
import { AiAssistantService } from './core/ai-assistant'
import { StandaloneHttpServer } from './core/http-server'
import { MetadataToolsService } from './core/metadata-tools'
import { OpsService } from './core/ops-service'
import { DataPipelineService } from './core/data-pipeline'
import { EcosystemService } from './core/ecosystem-service'
import { registerIpcHandlers } from './ipc'

let mainWindow: BrowserWindow | null = null
let store: LocalStore | null = null
let connections: ConnectionManager | null = null
let httpServer: StandaloneHttpServer | null = null
let pipeline: DataPipelineService | null = null

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: true,
    title: 'DataHarbor',
    backgroundColor: '#0c0e12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  win.webContents.on('did-finish-load', () => {
    win.focus()
    win.webContents.focus()
  })

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error('Renderer failed to load:', { errorCode, errorDescription, validatedURL })
    win.show()
  })

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('Renderer process gone:', details)
  })

  win.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

process.on('uncaughtException', (err) => {
  console.error('DataHarbor uncaughtException:', err)
})

process.on('unhandledRejection', (reason) => {
  console.error('DataHarbor unhandledRejection:', reason)
})

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.dataharbor.app')

  app.on('browser-window-created', (_event, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const dbPath = join(app.getPath('userData'), 'dataharbor.db')
  store = new LocalStore(dbPath, electronVault)
  const cache = new MetadataCache()
  const tunnels = new TunnelManager()
  connections = new ConnectionManager(store, cache, tunnels)
  const executor = new QueryExecutor(connections, store)
  const exporter = new ExportEngine(connections)
  const schemaDiff = new SchemaDiffService(connections)
  const erBuilder = new ErGraphBuilder(connections)
  const ai = new AiAssistantService(store)
  httpServer = new StandaloneHttpServer(connections, executor, store)
  const metaTools = new MetadataToolsService(connections, store)
  const ops = new OpsService(connections, store)
  pipeline = new DataPipelineService(connections, schemaDiff, store)
  const ecosystem = new EcosystemService(app.getPath('userData'), store)

  registerIpcHandlers({
    store,
    cache,
    connections,
    executor,
    exporter,
    schemaDiff,
    erBuilder,
    ai,
    httpServer,
    metaTools,
    ops,
    pipeline,
    ecosystem,
    getWindow: () => mainWindow
  })

  connections.startHeartbeat(60000)
  pipeline.startScheduler()
  const settings = store.getSettings()
  if (settings.httpServerEnabled) {
    void httpServer.start(settings.httpServerPort).catch(() => undefined)
  }

  mainWindow = createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  pipeline?.stopScheduler()
  void httpServer?.stop()
  void connections?.disconnectAll()
  store?.close()
})
