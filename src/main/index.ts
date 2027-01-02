import { app, BrowserWindow, powerMonitor, shell } from 'electron'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { IPC_CHANNELS } from '@shared/ipc-channels'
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
import { GovernanceService } from './core/governance-service'
import { CloudNativeService } from './core/cloud-native-service'
import { DataHarborMcpServer } from './core/mcp-server'
import { TempWriteWindowManager } from './core/v3-enhancements'
import { ProToolsService } from './core/pro-tools-service'
import { V4LabService } from './core/v4-lab-service'
import { V5FrontierService } from './core/v5-frontier-service'
import { V6EnterpriseService } from './core/v6-enterprise-service'
import { CanvasService } from './core/canvas-service'
import { registerIpcHandlers } from './ipc'

let mainWindow: BrowserWindow | null = null
let store: LocalStore | null = null
let connections: ConnectionManager | null = null
let httpServer: StandaloneHttpServer | null = null
let pipeline: DataPipelineService | null = null
let mcpServer: DataHarborMcpServer | null = null
let cloudNative: CloudNativeService | null = null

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

  // F169: Register dataharbor:// deep-link protocol
  try {
    app.setAsDefaultProtocolClient('dataharbor')
  } catch {
    // non-fatal
  }

  // F198: Portable mode detection
  const portableDir = join(dirname(app.getPath('exe')), 'portable')
  const portableMode = existsSync(portableDir)
  const dataDir = portableMode ? portableDir : app.getPath('userData')
  const dbPath = join(dataDir, 'dataharbor.db')

  store = new LocalStore(dbPath, electronVault)
  const cache = new MetadataCache()
  const tunnels = new TunnelManager()
  connections = new ConnectionManager(store, cache, tunnels)
  const tempWriteWindows = new TempWriteWindowManager()
  const executor = new QueryExecutor(connections, store, tempWriteWindows)
  const exporter = new ExportEngine(connections)
  const schemaDiff = new SchemaDiffService(connections)
  const erBuilder = new ErGraphBuilder(connections)
  const ai = new AiAssistantService(store)
  httpServer = new StandaloneHttpServer(connections, executor, store)
  const metaTools = new MetadataToolsService(connections, store)
  const ops = new OpsService(connections, store)
  pipeline = new DataPipelineService(connections, schemaDiff, store)
  const ecosystem = new EcosystemService(dataDir, store)
  const governance = new GovernanceService(connections, store)
  cloudNative = new CloudNativeService(connections, store)
  mcpServer = new DataHarborMcpServer(connections, executor, store)
  const proTools = new ProToolsService(connections, store)
  const v4Lab = new V4LabService(connections)
  const v5Frontier = new V5FrontierService(connections)
  const v6Enterprise = new V6EnterpriseService()
  const canvas = new CanvasService(store)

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
    governance,
    cloudNative,
    mcpServer,
    tempWriteWindows,
    proTools,
    v4Lab,
    v5Frontier,
    v6Enterprise,
    canvas,
    portableMode,
    getWindow: () => mainWindow
  })

  // F118: Lock DataHarbor when OS screen locks or suspends
  const notifySystemLock = (): void => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.NATIVE_SYSTEM_LOCK_EVENT)
    }
  }
  powerMonitor.on('lock-screen', notifySystemLock)
  powerMonitor.on('suspend', notifySystemLock)

  connections.startHeartbeat(60000)
  pipeline.startScheduler()
  const settings = store.getSettings()
  if (settings.httpServerEnabled) {
    void httpServer.start(settings.httpServerPort).catch(() => undefined)
  }
  if (settings.mcpServerEnabled) {
    void mcpServer.start(settings.mcpServerPort || 17910).catch(() => undefined)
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
  void mcpServer?.stop()
  void cloudNative?.toggleMockApi(false)
  void httpServer?.stop()
  void connections?.disconnectAll()
  store?.close()
})
