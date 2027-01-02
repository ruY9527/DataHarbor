import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Plus,
  Save,
  Download,
  Maximize2,
  Minimize2,
  Sparkles,
  Layers,
  LayoutTemplate,
  Database,
  Trash2,
  Copy,
  Lock,
  Unlock,
  Undo2,
  Redo2,
  Share2,
  Printer,
  Upload,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  BarChart3,
  RefreshCw,
  AlignLeft,
  AlignCenterHorizontal,
  AlignRight,
  AlignStartVertical,
  AlignEndVertical,
  Columns3,
  Filter,
  X
} from 'lucide-react'
import type {
  CanvasAggregation,
  CanvasDataset,
  CanvasFilterRule,
  CanvasProject,
  CanvasThemeId,
  CanvasWidget,
  CanvasWidgetStyle,
  CanvasWidgetType
} from '@shared/canvas-types'
import type { SqlValue } from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { buildDatasetFromRows, CANVAS_THEME_LIST, CANVAS_THEMES } from './canvas-themes'
import { buildAutoDashboardFromDataset, CANVAS_TEMPLATES } from './canvas-templates'
import { buildCrossPivot, computeDatasetEda } from './canvas-data-engine'
import { CanvasWidgetRenderer, type CanvasFilterState } from './CanvasWidgetRenderer'

const WIDGET_GALLERY: { type: CanvasWidgetType; label: string; group: string; w: number; h: number }[] = [
  { type: 'title_banner', label: '科技大屏标题头', group: '装饰', w: 1872, h: 78 },
  { type: 'kpi_flip', label: '数字翻牌 KPI', group: '指标', w: 440, h: 130 },
  { type: 'liquid_fill', label: '动态水球进度', group: '指标', w: 320, h: 280 },
  { type: 'gauge', label: '发光仪表盘', group: '指标', w: 340, h: 280 },
  { type: 'radial_rings', label: '多环进度图', group: '指标', w: 360, h: 260 },
  { type: 'clock_countdown', label: '实时数字时钟', group: '指标', w: 360, h: 120 },
  { type: 'line_area', label: '流光折线面积图', group: '图表', w: 620, h: 340 },
  { type: 'bar_gradient', label: '霓虹渐变柱状图', group: '图表', w: 580, h: 340 },
  { type: 'bar_horizontal', label: 'Top-N 竞赛条形图', group: '图表', w: 520, h: 340 },
  { type: 'pie_rose', label: '环形玫瑰占比图', group: '图表', w: 520, h: 340 },
  { type: 'funnel', label: '业务转化漏斗图', group: '图表', w: 480, h: 320 },
  { type: 'radar', label: '多维雷达图', group: '图表', w: 420, h: 320 },
  { type: 'scatter', label: '四象限气泡图', group: '图表', w: 520, h: 320 },
  { type: 'geo_map', label: '离线飞线矢量地图', group: '图表', w: 560, h: 350 },
  { type: 'scroll_board', label: '自动滚动排行榜', group: '表格', w: 640, h: 350 },
  { type: 'data_table', label: '精美明细报表', group: '表格', w: 640, h: 350 },
  { type: 'marquee_ticker', label: '跑马灯告警条', group: '表格', w: 900, h: 52 },
  { type: 'filter_pills', label: '全局联动筛选器', group: '交互', w: 900, h: 54 },
  { type: 'rich_text', label: '动态变量结论卡', group: '装饰', w: 460, h: 240 },
  { type: 'decor_border', label: '科技折角边框容器', group: '装饰', w: 480, h: 300 },
  { type: 'combo_dual', label: '柱线双Y轴组合图', group: '高阶', w: 580, h: 340 },
  { type: 'waterfall', label: '财务利润瀑布图', group: '高阶', w: 540, h: 340 },
  { type: 'treemap', label: '矩形树图占比', group: '高阶', w: 520, h: 320 },
  { type: 'word_cloud', label: '高亮词云图', group: '高阶', w: 480, h: 300 },
  { type: 'bullet', label: '目标对比子弹图', group: '高阶', w: 500, h: 300 },
  { type: 'gantt', label: '项目排期甘特图', group: '高阶', w: 560, h: 320 },
  { type: 'calendar_heat', label: '日历热力图', group: '高阶', w: 540, h: 260 },
  { type: 'stacked_bar', label: '堆叠对比图', group: '高阶', w: 520, h: 320 },
  { type: 'sign_off', label: '报告签审盖章栏', group: '报告', w: 680, h: 96 },
  { type: 'qr_badge', label: '二维码分享徽章', group: '报告', w: 300, h: 100 },
  { type: 'metric_switcher', label: '指标切换器', group: '交互', w: 460, h: 52 },
  { type: 'date_range_filter', label: '日期区间筛选', group: '交互', w: 480, h: 52 }
]

const SNAP = 12

export const CanvasStudioTab: React.FC = () => {
  const {
    pendingCanvasDataset,
    clearPendingCanvasDataset,
    pushToast,
    activeConnectionId,
    activeDatabase,
    activeSchema,
    objectsByKey
  } = useWorkbenchStore()

  const [project, setProject] = useState<CanvasProject>(() => CANVAS_TEMPLATES[0].build())
  const [savedProjects, setSavedProjects] = useState<CanvasProject[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [leftTab, setLeftTab] = useState<'widgets' | 'templates' | 'layers'>('widgets')
  const [zoom, setZoom] = useState<number>(0.55)
  const [presenting, setPresenting] = useState(false)
  const [activeFilter, setActiveFilter] = useState<CanvasFilterState | null>(null)
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [historyPast, setHistoryPast] = useState<CanvasProject[]>([])
  const [historyFuture, setHistoryFuture] = useState<CanvasProject[]>([])
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({})
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [copiedStyle, setCopiedStyle] = useState<CanvasWidgetStyle | null>(null)
  const [aiSummary, setAiSummary] = useState<string | null>(null)
  const [newCalcName, setNewCalcName] = useState('')
  const [newCalcFormula, setNewCalcFormula] = useState('')
  const [activePageIdx, setActivePageIdx] = useState(0)
  // Live DB Pull & Auto-Refresh
  const [liveTable, setLiveTable] = useState('')
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(0)
  const [pullingDb, setPullingDb] = useState(false)
  // Visual Filter Rules Builder (C023)
  const [filterField, setFilterField] = useState('')
  const [filterOp, setFilterOp] = useState<CanvasFilterRule['op']>('eq')
  const [filterVal, setFilterVal] = useState('')
  // Interactive EDA & 2D Cross-Pivot Modal + Underlying Data Inspector
  const [edaModalOpen, setEdaModalOpen] = useState(false)
  const [pivotRow, setPivotRow] = useState('')
  const [pivotCol, setPivotCol] = useState('')
  const [pivotVal, setPivotVal] = useState('')
  const [pivotAgg, setPivotAgg] = useState<'sum' | 'avg' | 'count'>('sum')
  const [inspectedData, setInspectedData] = useState<{ title: string; rows: Record<string, SqlValue>[] } | null>(null)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{
    mode: 'move' | 'resize'
    widgetId: string
    startClientX: number
    startClientY: number
    origX: number
    origY: number
    origW: number
    origH: number
  } | null>(null)

  const theme = CANVAS_THEMES[project.themeId] ?? CANVAS_THEMES['cyber-command']
  const selectedWidget = useMemo(
    () => project.widgets.find((w) => w.id === selectedId) ?? null,
    [project.widgets, selectedId]
  )

  // Load saved projects from SQLite on mount
  useEffect(() => {
    void window.api.canvas.list().then(setSavedProjects).catch(() => undefined)
  }, [])

  // Auto-generate dashboard when launched from a SQL ResultGrid
  useEffect(() => {
    if (!pendingCanvasDataset) return
    const generated = buildAutoDashboardFromDataset(pendingCanvasDataset, {
      title: `${pendingCanvasDataset.name} · 实时数字大屏`,
      mode: 'screen',
      themeId: 'cyber-command'
    })
    setProject(generated)
    setSelectedId(generated.widgets[1]?.id ?? null)
    setActiveFilter(null)
    clearPendingCanvasDataset()
    pushToast({ level: 'success', text: `已将 "${pendingCanvasDataset.name}" (${pendingCanvasDataset.rows.length} 行) 一键生成大屏！` })
  }, [pendingCanvasDataset, clearPendingCanvasDataset, pushToast])

  // Auto-fit zoom on container resize
  const fitCanvasToViewport = (): void => {
    const el = viewportRef.current
    if (!el) return
    const pad = 40
    const s = Math.min((el.clientWidth - pad) / project.width, (el.clientHeight - pad) / project.height)
    setZoom(Math.max(0.25, Math.min(1.2, Number(s.toFixed(2)))))
  }

  useEffect(() => {
    const t = setTimeout(fitCanvasToViewport, 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.width, project.height])

  const commitChange = (updater: (prev: CanvasProject) => CanvasProject): void => {
    setProject((prev) => {
      setHistoryPast((h) => [...h.slice(-24), prev])
      setHistoryFuture([])
      return updater(prev)
    })
  }

  const undo = (): void => {
    if (historyPast.length === 0) return
    const prev = historyPast[historyPast.length - 1]
    setHistoryFuture((f) => [project, ...f])
    setHistoryPast((h) => h.slice(0, -1))
    setProject(prev)
  }

  const redo = (): void => {
    if (historyFuture.length === 0) return
    const next = historyFuture[0]
    setHistoryPast((h) => [...h, project])
    setHistoryFuture((f) => f.slice(1))
    setProject(next)
  }

  const updateWidget = (id: string, patch: Partial<CanvasWidget>): void => {
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w))
    }))
  }

  const updateWidgetStyle = (id: string, stylePatch: Partial<CanvasWidgetStyle>): void => {
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, style: { ...w.style, ...stylePatch } } : w))
    }))
  }

  const addWidget = (item: (typeof WIDGET_GALLERY)[number]): void => {
    const ds = project.datasets[0]
    const metric = ds?.columns.find((c) => c.kind === 'metric')?.name ?? ds?.columns[1]?.name
    const dim = ds?.columns.find((c) => c.kind === 'dimension')?.name ?? ds?.columns[0]?.name
    const maxZ = project.widgets.reduce((m, w) => Math.max(m, w.zIndex), 0)
    const id = `w-${Date.now().toString(36)}`
    const nextWidget: CanvasWidget = {
      id,
      type: item.type,
      title: item.label,
      x: 60 + (project.widgets.length % 5) * 24,
      y: 120 + (project.widgets.length % 5) * 24,
      w: Math.min(item.w, project.width - 80),
      h: item.h,
      zIndex: maxZ + 1,
      binding: ds
        ? {
            datasetId: ds.id,
            dimensionField: dim,
            metricField: metric,
            aggregation: item.type === 'scroll_board' || item.type === 'data_table' ? 'raw' : 'sum',
            topN: 10,
            sortOrder: 'desc'
          }
        : undefined,
      style: {
        borderStyle: project.mode === 'report' ? 'card' : 'tech-corners',
        showTitle: item.type !== 'filter_pills' && item.type !== 'marquee_ticker',
        animate: true
      }
    }
    commitChange((prev) => ({ ...prev, widgets: [...prev.widgets, nextWidget] }))
    setSelectedId(id)
  }

  const duplicateWidget = (id: string): void => {
    const src = project.widgets.find((w) => w.id === id)
    if (!src) return
    const copy: CanvasWidget = {
      ...src,
      id: `w-${Date.now().toString(36)}`,
      x: src.x + 24,
      y: src.y + 24,
      zIndex: src.zIndex + 1,
      locked: false
    }
    commitChange((prev) => ({ ...prev, widgets: [...prev.widgets, copy] }))
    setSelectedId(copy.id)
  }

  const deleteWidget = (id: string): void => {
    commitChange((prev) => ({ ...prev, widgets: prev.widgets.filter((w) => w.id !== id) }))
    if (selectedId === id) setSelectedId(null)
  }

  // Pointer drag & resize with magnetic snap guides
  const startDrag = (e: React.PointerEvent, widget: CanvasWidget, mode: 'move' | 'resize'): void => {
    if (presenting || widget.locked) return
    e.stopPropagation()
    setSelectedId(widget.id)
    setHistoryPast((h) => [...h.slice(-24), project])
    setHistoryFuture([])
    dragRef.current = {
      mode,
      widgetId: widget.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: widget.x,
      origY: widget.y,
      origW: widget.w,
      origH: widget.h
    }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent): void => {
    const d = dragRef.current
    if (!d) return
    const dx = (e.clientX - d.startClientX) / zoom
    const dy = (e.clientY - d.startClientY) / zoom
    if (d.mode === 'move') {
      let nx = Math.max(0, Math.round((d.origX + dx) / SNAP) * SNAP)
      let ny = Math.max(0, Math.round((d.origY + dy) / SNAP) * SNAP)
      let snapX: number | undefined
      let snapY: number | undefined
      for (const other of project.widgets) {
        if (other.id === d.widgetId || other.hidden) continue
        if (Math.abs(nx - other.x) <= 8) {
          nx = other.x
          snapX = other.x
        }
        if (Math.abs(ny - other.y) <= 8) {
          ny = other.y
          snapY = other.y
        }
      }
      setGuides({ x: snapX, y: snapY })
      updateWidget(d.widgetId, { x: nx, y: ny })
    } else {
      const nw = Math.max(120, Math.round((d.origW + dx) / SNAP) * SNAP)
      const nh = Math.max(48, Math.round((d.origH + dy) / SNAP) * SNAP)
      updateWidget(d.widgetId, { w: nw, h: nh })
    }
  }

  const onPointerUp = (): void => {
    dragRef.current = null
    setGuides({})
  }

  // Keyboard shortcuts (Delete / Arrow nudge / Undo / Redo / Escape)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && presenting) {
        setPresenting(false)
        return
      }
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (selectedWidget && !selectedWidget.locked && !presenting) {
        const step = e.shiftKey ? 12 : 2
        if (e.key === 'Delete' || e.key === 'Backspace') {
          deleteWidget(selectedWidget.id)
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault()
          updateWidget(selectedWidget.id, { x: Math.max(0, selectedWidget.x - step) })
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          updateWidget(selectedWidget.id, { x: selectedWidget.x + step })
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          updateWidget(selectedWidget.id, { y: Math.max(0, selectedWidget.y - step) })
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          updateWidget(selectedWidget.id, { y: selectedWidget.y + step })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWidget, presenting, historyPast, historyFuture, project])

  // Upload local CSV / JSON file directly as a Dataset (Zero-DB usage for business users!)
  const handleLocalFileUpload = (file: File): void => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '')
        let rows: Record<string, string | number | boolean | null>[] = []
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(text)
          rows = Array.isArray(parsed) ? parsed : [parsed]
        } else {
          const lines = text.split(/\r?\n/).filter((l) => l.trim())
          if (lines.length >= 2) {
            const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''))
            rows = lines.slice(1, 500).map((line) => {
              const vals = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''))
              const obj: Record<string, string | number | boolean | null> = {}
              headers.forEach((h, i) => {
                const raw = vals[i] ?? ''
                obj[h] = /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw
              })
              return obj
            })
          }
        }
        if (rows.length === 0) throw new Error('文件为空或格式无法解析')
        const ds = buildDatasetFromRows(file.name.replace(/\.(csv|json)$/i, ''), rows)
        const nextProj = buildAutoDashboardFromDataset(ds, {
          title: `${ds.name} · 自动可视化大屏`,
          mode: project.mode,
          themeId: project.themeId
        })
        commitChange(() => nextProj)
        pushToast({ level: 'success', text: `已导入 "${file.name}" (${rows.length} 行) 并自动生成大屏！` })
      } catch (err) {
        pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
      }
    }
    reader.readAsText(file, 'utf8')
  }

  const handleAiGenerate = async (): Promise<void> => {
    if (!aiPrompt.trim() || !project.datasets[0]) return
    setAiLoading(true)
    try {
      const next = await window.api.canvas.aiGenerate(aiPrompt, project.datasets[0], project.themeId)
      commitChange(() => next)
      setSelectedId(null)
      pushToast({ level: 'success', text: 'AI 已为你自动排布整张大屏！' })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setAiLoading(false)
    }
  }

  const handleSave = async (): Promise<void> => {
    try {
      const saved = await window.api.canvas.save(project)
      setProject(saved)
      const list = await window.api.canvas.list()
      setSavedProjects(list)
      pushToast({ level: 'success', text: `大屏工程 "${saved.name}" 已保存到本地库！` })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const handleExportHtml = async (): Promise<void> => {
    try {
      const res = await window.api.canvas.exportHtml(project)
      if (res) {
        pushToast({
          level: 'success',
          text: `已导出离线单文件交互大屏 (${(res.sizeBytes / 1024).toFixed(1)} KB)，双击浏览器即可断网全屏演示！`
        })
      }
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const handleLanShare = async (): Promise<void> => {
    try {
      const res = await window.api.canvas.lanShare(project)
      setShareUrl(res.lanUrl || res.url)
      navigator.clipboard?.writeText(res.lanUrl || res.url)
      pushToast({ level: 'success', text: `局域网投屏链接已复制：${res.lanUrl || res.url}` })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const handleExportPdf = async (): Promise<void> => {
    try {
      const res = await window.api.canvas.exportPdf(project)
      if (res) {
        pushToast({
          level: 'success',
          text: `已导出印刷级矢量 PDF (${(res.sizeBytes / 1024).toFixed(1)} KB)：${res.filePath}`
        })
      }
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const handleAiBeautify = async (): Promise<void> => {
    try {
      const res = await window.api.canvas.aiBeautify(project)
      commitChange(() => res.project)
      setAiSummary(res.executiveSummary)
      pushToast({ level: 'success', text: 'AI 已自动对齐全部组件并生成高管执行摘要！' })
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    }
  }

  const handleAddCalculatedField = (): void => {
    if (!newCalcName.trim() || !newCalcFormula.trim() || !activeDs) return
    commitChange((prev) => ({
      ...prev,
      datasets: prev.datasets.map((ds) =>
        ds.id === activeDs.id
          ? {
              ...ds,
              columns: ds.columns.some((c) => c.name === newCalcName.trim())
                ? ds.columns
                : [...ds.columns, { name: newCalcName.trim(), kind: 'metric' }],
              calculatedFields: [
                ...(ds.calculatedFields ?? []),
                { name: newCalcName.trim(), formula: newCalcFormula.trim() }
              ]
            }
          : ds
      )
    }))
    pushToast({ level: 'success', text: `已新增零代码计算字段 "${newCalcName.trim()}" = ${newCalcFormula.trim()}` })
    setNewCalcName('')
    setNewCalcFormula('')
  }

  const activeDs = project.datasets.find((d) => d.id === selectedWidget?.binding?.datasetId) ?? project.datasets[0]

  const dbTables = useMemo(() => {
    if (!activeConnectionId || !activeDatabase) return []
    const key = `${activeConnectionId}:${activeDatabase}:${activeSchema ?? ''}`
    const fallbackKey = `${activeConnectionId}:${activeDatabase}`
    const objs = objectsByKey[key] ?? objectsByKey[fallbackKey] ?? []
    return objs.filter((o) => o.type === 'table' || o.type === 'view').map((o) => o.name)
  }, [activeConnectionId, activeDatabase, activeSchema, objectsByKey])

  const pullLiveTableData = async (tableName: string, regenerate = false): Promise<void> => {
    if (!activeConnectionId || !activeDatabase || !tableName.trim()) {
      pushToast({ level: 'warn', text: '请先在左侧连接数据库并选择一张数据表' })
      return
    }
    setPullingDb(true)
    try {
      const res = await window.api.query.fetchPage(activeConnectionId, {
        queryId: `canvas-live-${Date.now()}`,
        target: { database: activeDatabase, schema: activeSchema, table: tableName.trim() },
        page: 1,
        pageSize: 1000
      })
      if (!res.rows || res.rows.length === 0) {
        pushToast({ level: 'warn', text: `表 "${tableName}" 返回 0 行数据` })
        return
      }
      const freshDs = buildDatasetFromRows(tableName.trim(), res.rows)
      freshDs.connectionId = activeConnectionId
      freshDs.database = activeDatabase
      if (regenerate) {
        const nextProj = buildAutoDashboardFromDataset(freshDs, {
          title: `${tableName.trim()} · 实时数据库大屏`,
          mode: project.mode,
          themeId: project.themeId
        })
        commitChange(() => nextProj)
        setSelectedId(null)
        setSelectedIds([])
        pushToast({ level: 'success', text: `已从 "${tableName}" 拉取 ${res.rows.length} 行并自动生成实时大屏！` })
      } else {
        setProject((prev) => {
          const prevPrimary = prev.datasets[0]
          const mergedDs: CanvasDataset = {
            ...freshDs,
            id: prevPrimary?.id ?? freshDs.id,
            calculatedFields: prevPrimary?.calculatedFields,
            filterRules: prevPrimary?.filterRules
          }
          return {
            ...prev,
            updatedAt: Date.now(),
            datasets: prev.datasets.length > 0 ? [mergedDs, ...prev.datasets.slice(1)] : [mergedDs]
          }
        })
        pushToast({ level: 'success', text: `已刷新实时表 "${tableName}" (${res.rows.length} 行)` })
      }
    } catch (err) {
      pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setPullingDb(false)
    }
  }

  useEffect(() => {
    if (autoRefreshSec <= 0 || !liveTable.trim() || !activeConnectionId || !activeDatabase) return
    const timer = setInterval(() => {
      void pullLiveTableData(liveTable, false)
    }, autoRefreshSec * 1000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefreshSec, liveTable, activeConnectionId, activeDatabase, activeSchema])

  const alignSelected = (mode: 'left' | 'center' | 'right' | 'top' | 'bottom' | 'distributeH'): void => {
    const targets = project.widgets.filter((w) => selectedIds.includes(w.id) && !w.locked)
    if (targets.length < 2) return
    const minX = Math.min(...targets.map((w) => w.x))
    const maxRight = Math.max(...targets.map((w) => w.x + w.w))
    const midX = (minX + maxRight) / 2
    const minY = Math.min(...targets.map((w) => w.y))
    const maxBottom = Math.max(...targets.map((w) => w.y + w.h))
    const sortedX = [...targets].sort((a, b) => a.x - b.x)
    const spanX = sortedX[sortedX.length - 1].x - sortedX[0].x
    const stepX = sortedX.length > 1 ? spanX / (sortedX.length - 1) : 0

    commitChange((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      widgets: prev.widgets.map((w) => {
        if (!selectedIds.includes(w.id) || w.locked) return w
        if (mode === 'left') return { ...w, x: minX }
        if (mode === 'right') return { ...w, x: Math.max(0, maxRight - w.w) }
        if (mode === 'center') return { ...w, x: Math.max(0, Math.round(midX - w.w / 2)) }
        if (mode === 'top') return { ...w, y: minY }
        if (mode === 'bottom') return { ...w, y: Math.max(0, maxBottom - w.h) }
        if (mode === 'distributeH') {
          const idx = sortedX.findIndex((s) => s.id === w.id)
          return { ...w, x: Math.round(sortedX[0].x + idx * stepX) }
        }
        return w
      })
    }))
  }

  const handleAddFilterRule = (): void => {
    if (!activeDs || !filterField) return
    if (filterOp !== 'not_null' && !filterVal.trim()) return
    const rule: CanvasFilterRule = {
      field: filterField,
      op: filterOp,
      value: filterOp === 'not_null' ? undefined : filterVal.trim()
    }
    commitChange((prev) => ({
      ...prev,
      datasets: prev.datasets.map((ds) =>
        ds.id === activeDs.id ? { ...ds, filterRules: [...(ds.filterRules ?? []), rule] } : ds
      )
    }))
    setFilterVal('')
    pushToast({ level: 'success', text: `已添加数据集过滤规则：${rule.field} ${rule.op} ${rule.value ?? ''}` })
  }

  const handleRemoveFilterRule = (idx: number): void => {
    if (!activeDs) return
    commitChange((prev) => ({
      ...prev,
      datasets: prev.datasets.map((ds) =>
        ds.id === activeDs.id
          ? { ...ds, filterRules: (ds.filterRules ?? []).filter((_, i) => i !== idx) }
          : ds
      )
    }))
  }

  const downloadCsv = (title: string, rows: Record<string, SqlValue>[]): void => {
    if (rows.length === 0) return
    const cols = Object.keys(rows[0])
    const esc = (v: unknown): string => {
      const s = v === null || v === undefined ? '' : String(v)
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const csv = '\uFEFF' + [cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${title.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}.csv`
    a.click()
    URL.revokeObjectURL(url)
    pushToast({ level: 'success', text: `已导出 "${a.download}" (${rows.length} 行)` })
  }

  const edaReport = useMemo(() => (edaModalOpen && activeDs ? computeDatasetEda(activeDs) : null), [edaModalOpen, activeDs])
  const pivotTable = useMemo(() => {
    if (!edaModalOpen || !activeDs) return null
    const dims = activeDs.columns.filter((c) => c.kind !== 'metric').map((c) => c.name)
    const metrics = activeDs.columns.filter((c) => c.kind === 'metric').map((c) => c.name)
    const rField = pivotRow || dims[0] || activeDs.columns[0]?.name
    const cField = pivotCol || dims[1] || dims[0] || activeDs.columns[1]?.name
    const vField = pivotVal || metrics[0] || activeDs.columns[1]?.name
    if (!rField || !cField || !vField) return null
    return {
      rField,
      cField,
      vField,
      data: buildCrossPivot(activeDs.rows, rField, cField, vField, pivotAgg)
    }
  }, [edaModalOpen, activeDs, pivotRow, pivotCol, pivotVal, pivotAgg])

  return (
    <div className="w-full h-full flex flex-col overflow-hidden text-xs dh-surface">
      {/* Studio Top Toolbar */}
      <div className="h-11 shrink-0 px-3 border-b dh-border dh-sidebar flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <input
            value={project.name}
            onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))}
            className="h-7 w-44 px-2 dh-input font-semibold text-xs"
            title="大屏 / 报表名称"
          />
          <div className="inline-flex rounded-md border dh-border overflow-hidden">
            <button
              type="button"
              onClick={() =>
                commitChange((p) => ({ ...p, mode: 'screen', width: 1920, height: 1080 }))
              }
              className={`h-7 px-2.5 cursor-pointer ${project.mode === 'screen' ? 'bg-blue-600 text-white font-medium' : 'dh-muted'}`}
            >
              1920×1080 大屏
            </button>
            <button
              type="button"
              onClick={() =>
                commitChange((p) => ({ ...p, mode: 'report', width: 1200, height: 1560 }))
              }
              className={`h-7 px-2.5 cursor-pointer ${project.mode === 'report' ? 'bg-blue-600 text-white font-medium' : 'dh-muted'}`}
            >
              A4 / 长报表
            </button>
          </div>

          <select
            value={project.themeId}
            onChange={(e) => commitChange((p) => ({ ...p, themeId: e.target.value as CanvasThemeId }))}
            className="h-7 px-2 dh-input cursor-pointer"
            title="一键换肤主题"
          >
            {CANVAS_THEME_LIST.map((t) => (
              <option key={t.id} value={t.id}>
                🎨 {t.name} ({t.badge})
              </option>
            ))}
          </select>

          <button onClick={undo} disabled={historyPast.length === 0} className="h-7 w-7 dh-btn dh-muted disabled:opacity-30" title="撤销 Ctrl+Z">
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={redo} disabled={historyFuture.length === 0} className="h-7 w-7 dh-btn dh-muted disabled:opacity-30" title="重做 Ctrl+Shift+Z">
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* AI One-Sentence Screen Generator */}
        <div className="flex items-center gap-1.5 flex-1 max-w-md min-w-[200px]">
          <input
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAiGenerate()
            }}
            placeholder="AI 一句话搭大屏（如：生成带地图和水球图的科技大屏）..."
            className="flex-1 h-7 px-2.5 dh-input text-[11px]"
          />
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleAiGenerate()}
            className="h-7 px-2.5 rounded bg-violet-600 hover:bg-violet-500 text-white font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> {aiLoading ? '生成中' : 'AI 排布'}
          </button>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setEdaModalOpen(true)}
            className="h-7 px-2 rounded border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 inline-flex items-center gap-1 cursor-pointer"
            title="数据集统计体检 (EDA：均值/中位数/P90/标准差/相关性) & 二维交叉透视表"
          >
            <BarChart3 className="w-3.5 h-3.5" /> 体检&透视
          </button>
          <button
            type="button"
            onClick={() => void handleAiBeautify()}
            className="h-7 px-2 rounded border border-violet-500/40 bg-violet-500/15 text-violet-300 hover:bg-violet-500/25 inline-flex items-center gap-1 cursor-pointer"
            title="AI 一键美学重排 + 自动生成高管执行摘要 (C008/C092)"
          >
            ✨ 美化&摘要
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="h-7 px-2.5 rounded border dh-border-strong dh-elevated inline-flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" /> 保存
          </button>
          <button
            type="button"
            onClick={() => void handleExportHtml()}
            className="h-7 px-2.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
            title="导出单文件离线交互 HTML，断网双击浏览器即可演示"
          >
            <Download className="w-3.5 h-3.5" /> 离线 HTML
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="h-7 px-2 rounded border dh-border-strong dh-elevated inline-flex items-center gap-1 cursor-pointer"
            title="导出原生矢量多页 PDF 汇报文档 (C083)"
          >
            <Printer className="w-3.5 h-3.5 text-amber-400" /> PDF
          </button>
          <button
            type="button"
            onClick={() => void handleLanShare()}
            className="h-7 px-2 rounded border dh-border-strong dh-elevated inline-flex items-center gap-1 cursor-pointer"
            title="生成局域网真实 IP 临时大屏投屏 URL (C085)"
          >
            <Share2 className="w-3.5 h-3.5 text-cyan-400" /> 投屏
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await window.api.canvas.exportFile(project)
              if (res) pushToast({ level: 'success', text: `已导出工程文件：${res.filePath}` })
            }}
            className="h-7 px-2 rounded border dh-border-strong dh-elevated cursor-pointer"
            title="导出 .dhcanvas 源文件发给同事协同编辑 (C089)"
          >
            .dhcanvas
          </button>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
            title="全屏演示模式 (Esc 退出)"
          >
            <Maximize2 className="w-3.5 h-3.5" /> 演示
          </button>
        </div>
      </div>

      {shareUrl && (
        <div className="px-3 py-1.5 bg-cyan-500/15 border-b border-cyan-500/30 flex items-center justify-between text-[11px]">
          <span>
            📡 局域网临时投屏已开启（同 Wi-Fi 电视/手机浏览器可直接打开）：<code className="font-mono text-cyan-300 ml-1">{shareUrl}</code>
          </span>
          <button onClick={() => setShareUrl(null)} className="dh-muted hover:text-current cursor-pointer">
            关闭提示
          </button>
        </div>
      )}

      {aiSummary && (
        <div className="px-3 py-2 bg-violet-500/12 border-b border-violet-500/30 flex items-start justify-between gap-3 text-[11px]">
          <span className="leading-relaxed">{aiSummary}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                const id = `w-${Date.now().toString(36)}`
                commitChange((p) => ({
                  ...p,
                  widgets: [
                    ...p.widgets,
                    {
                      id,
                      type: 'rich_text',
                      title: 'AI 高管执行摘要',
                      x: 36,
                      y: 36,
                      w: 520,
                      h: 180,
                      zIndex: 99,
                      style: { borderStyle: 'neon-glow', showTitle: true, textContent: aiSummary }
                    }
                  ]
                }))
                setSelectedId(id)
                setAiSummary(null)
              }}
              className="px-2 py-0.5 rounded bg-violet-600 text-white cursor-pointer"
            >
              插入画布
            </button>
            <button onClick={() => setAiSummary(null)} className="dh-muted hover:text-current cursor-pointer">
              ×
            </button>
          </div>
        </div>
      )}

      {/* Main 3-Pane Designer */}
      <div className="flex-1 flex min-h-0">
        {/* Left Sidebar: Widgets / Templates / Layers */}
        <aside className="w-56 shrink-0 border-r dh-border dh-sidebar flex flex-col">
          <div className="grid grid-cols-3 border-b dh-border text-[11px]">
            <button
              onClick={() => setLeftTab('widgets')}
              className={`py-2 flex items-center justify-center gap-1 cursor-pointer ${leftTab === 'widgets' ? 'border-b-2 border-blue-500 font-semibold' : 'dh-muted'}`}
            >
              <Plus className="w-3 h-3" /> 组件
            </button>
            <button
              onClick={() => setLeftTab('templates')}
              className={`py-2 flex items-center justify-center gap-1 cursor-pointer ${leftTab === 'templates' ? 'border-b-2 border-blue-500 font-semibold' : 'dh-muted'}`}
            >
              <LayoutTemplate className="w-3 h-3" /> 模板
            </button>
            <button
              onClick={() => setLeftTab('layers')}
              className={`py-2 flex items-center justify-center gap-1 cursor-pointer ${leftTab === 'layers' ? 'border-b-2 border-blue-500 font-semibold' : 'dh-muted'}`}
            >
              <Layers className="w-3 h-3" /> 图层
            </button>
          </div>

          <div className="flex-1 overflow-auto p-2.5 space-y-2">
            {leftTab === 'widgets' && (
              <>
                <label className="w-full h-8 px-2 rounded-lg border border-dashed dh-border-strong hover:border-blue-500 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] text-blue-400">
                  <Upload className="w-3.5 h-3.5" /> 导入本地 CSV / JSON 数据
                  <input
                    type="file"
                    accept=".csv,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) handleLocalFileUpload(f)
                    }}
                  />
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {WIDGET_GALLERY.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => addWidget(item)}
                      className="p-2 rounded-lg border dh-border dh-elevated hover:border-blue-500/70 hover:bg-blue-500/10 text-left transition-all cursor-pointer"
                    >
                      <div className="text-[9.5px] uppercase dh-subtle">{item.group}</div>
                      <div className="text-[11px] font-medium truncate mt-0.5">{item.label}</div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {leftTab === 'templates' && (
              <div className="space-y-2">
                <div className="text-[10px] uppercase dh-subtle font-semibold">行业炫酷模板（一键套用）</div>
                {CANVAS_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      commitChange(() => tpl.build())
                      setSelectedId(null)
                      setActiveFilter(null)
                    }}
                    className="w-full p-2.5 rounded-lg border dh-border dh-elevated hover:border-blue-500 text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[11.5px]">{tpl.name}</span>
                      <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400">
                        {tpl.category}
                      </span>
                    </div>
                    <div className="text-[10px] dh-subtle line-clamp-2">{tpl.description}</div>
                  </button>
                ))}
                {savedProjects.length > 0 && (
                  <>
                    <div className="text-[10px] uppercase dh-subtle font-semibold pt-2">我保存的大屏工程</div>
                    {savedProjects.map((sp) => (
                      <div key={sp.id} className="flex items-center justify-between gap-1 p-2 rounded border dh-border dh-elevated">
                        <button
                          type="button"
                          onClick={() => {
                            setProject(sp)
                            setSelectedId(null)
                          }}
                          className="truncate text-left flex-1 font-medium cursor-pointer hover:text-blue-400"
                        >
                          {sp.name}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await window.api.canvas.delete(sp.id)
                            setSavedProjects((list) => list.filter((x) => x.id !== sp.id))
                          }}
                          className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {leftTab === 'layers' && (
              <div className="space-y-1">
                {[...project.widgets]
                  .sort((a, b) => b.zIndex - a.zIndex)
                  .map((w) => (
                    <div
                      key={w.id}
                      onClick={() => setSelectedId(w.id)}
                      className={`px-2 py-1.5 rounded flex items-center justify-between gap-1 cursor-pointer ${
                        selectedId === w.id ? 'bg-blue-600/20 border border-blue-500/50' : 'hover:bg-slate-500/10'
                      }`}
                    >
                      <span className="truncate text-[11px] flex-1">{w.title}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          updateWidget(w.id, { hidden: !w.hidden })
                        }}
                        className="p-0.5 dh-muted hover:text-current cursor-pointer"
                        title="显隐"
                      >
                        {w.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          updateWidget(w.id, { locked: !w.locked })
                        }}
                        className="p-0.5 dh-muted hover:text-current cursor-pointer"
                        title="锁定"
                      >
                        {w.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3" />}
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </aside>

        {/* Center Interactive Zoomable Freeform Canvas */}
        <main
          ref={viewportRef}
          onClick={() => {
            setSelectedId(null)
            setSelectedIds([])
          }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className="flex-1 relative overflow-auto flex items-center justify-center p-6"
          style={{ background: '#0b101b' }}
        >
          {/* Multi-Select Alignment Toolbar */}
          {selectedIds.length >= 2 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="fixed top-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 px-2.5 py-1 rounded-full border dh-border-strong dh-surface shadow-xl text-[11px]"
            >
              <span className="text-sky-400 font-semibold pr-1.5 border-r dh-border">已选 {selectedIds.length} 项</span>
              <button onClick={() => alignSelected('left')} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer" title="左对齐">
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => alignSelected('center')} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer" title="水平居中">
                <AlignCenterHorizontal className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => alignSelected('right')} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer" title="右对齐">
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => alignSelected('top')} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer" title="顶对齐">
                <AlignStartVertical className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => alignSelected('bottom')} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer" title="底对齐">
                <AlignEndVertical className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => alignSelected('distributeH')} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer" title="水平等距分布">
                <Columns3 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div
            style={{
              width: project.width * zoom,
              height: project.height * zoom,
              position: 'relative',
              flexShrink: 0
            }}
          >
            <div
              style={{
                width: project.width,
                height: project.height,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
                backgroundColor: theme.bg,
                backgroundImage: theme.bgImage,
                backgroundSize: '100% 100%, 100% 100%, 36px 36px, 36px 36px',
                boxShadow: '0 24px 70px rgba(0,0,0,0.65)',
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 12
              }}
            >
              {/* C002: Report Header & Footer */}
              {project.headerText && (
                <div
                  className="absolute top-2 left-6 right-6 z-[850] flex items-center justify-between text-xs pb-1 border-b pointer-events-none"
                  style={{ color: theme.muted, borderColor: theme.border }}
                >
                  <span>{project.headerText}</span>
                  <span>{project.name}</span>
                </div>
              )}
              {project.footerText && (
                <div
                  className="absolute bottom-2 left-6 right-6 z-[850] flex items-center justify-between text-xs pt-1 border-t pointer-events-none"
                  style={{ color: theme.muted, borderColor: theme.border }}
                >
                  <span>{project.footerText}</span>
                  <span>Page {activePageIdx + 1}</span>
                </div>
              )}

              {/* C003: Live Watermark Overlay */}
              {project.watermarkText && (
                <div
                  className="absolute inset-0 pointer-events-none z-[900] flex items-center justify-center opacity-10 select-none text-5xl font-extrabold tracking-widest -rotate-12"
                  style={{ color: theme.text }}
                >
                  {project.watermarkText}
                </div>
              )}

              {/* Smart Magnetic Alignment Guides */}
              {guides.x !== undefined && (
                <div
                  style={{ left: guides.x, top: 0, bottom: 0, width: 1 }}
                  className="absolute bg-fuchsia-400 z-[999] pointer-events-none"
                />
              )}
              {guides.y !== undefined && (
                <div
                  style={{ top: guides.y, left: 0, right: 0, height: 1 }}
                  className="absolute bg-fuchsia-400 z-[999] pointer-events-none"
                />
              )}

              {project.widgets.map((w) => {
                if (w.hidden) return null
                const isSelected = selectedId === w.id || selectedIds.includes(w.id)
                return (
                  <div
                    key={w.id}
                    onPointerDown={(e) => startDrag(e, w, 'move')}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (e.shiftKey) {
                        setSelectedIds((prev) =>
                          prev.includes(w.id) ? prev.filter((id) => id !== w.id) : [...prev, w.id]
                        )
                        setSelectedId(w.id)
                      } else {
                        setSelectedId(w.id)
                        setSelectedIds([w.id])
                      }
                    }}
                    style={{
                      position: 'absolute',
                      left: w.x,
                      top: w.y,
                      width: w.w,
                      height: w.h,
                      zIndex: w.zIndex,
                      cursor: w.locked ? 'default' : 'move',
                      outline: isSelected ? '2px solid #38bdf8' : 'none',
                      outlineOffset: 2
                    }}
                  >
                    <CanvasWidgetRenderer
                      widget={w}
                      datasets={project.datasets}
                      theme={theme}
                      activeFilter={activeFilter}
                      onCrossFilter={setActiveFilter}
                      onInspectData={(widget, rows) => setInspectedData({ title: widget.title, rows })}
                    />
                    {isSelected && !w.locked && (
                      <>
                        <div className="absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-sky-500 text-slate-950 font-mono text-[10px] font-bold pointer-events-none">
                          {w.x},{w.y} · {w.w}×{w.h}
                        </div>
                        <div
                          onPointerDown={(e) => startDrag(e, w, 'resize')}
                          className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-full bg-sky-400 border-2 border-slate-950 cursor-nwse-resize z-50"
                          title="拖拽缩放尺寸"
                        />
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Floating Multi-Page Strip, Zoom & Filter Reset Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed bottom-9 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full border dh-border-strong dh-surface shadow-xl text-[11px]"
          >
            <div className="inline-flex items-center gap-1 pr-2 border-r dh-border">
              {(project.pages && project.pages.length > 0 ? project.pages : [{ id: 'p1', name: '第 1 页', widgets: project.widgets }]).map((pg, idx) => (
                <button
                  key={pg.id}
                  onClick={() => {
                    if (project.pages && project.pages[idx]) {
                      setActivePageIdx(idx)
                      setProject((p) => ({ ...p, widgets: p.pages![idx].widgets }))
                    }
                  }}
                  className={`px-2 py-0.5 rounded-full cursor-pointer ${activePageIdx === idx ? 'bg-blue-600 text-white font-medium' : 'dh-muted hover:text-current'}`}
                >
                  {pg.name}
                </button>
              ))}
              <button
                onClick={() => {
                  const existingPages = project.pages && project.pages.length > 0
                    ? project.pages.map((pg, i) => (i === activePageIdx ? { ...pg, widgets: project.widgets } : pg))
                    : [{ id: 'p1', name: '第 1 页', widgets: project.widgets }]
                  const nextPg = { id: `p-${Date.now().toString(36)}`, name: `第 ${existingPages.length + 1} 页`, widgets: [] }
                  setProject((p) => ({ ...p, pages: [...existingPages, nextPg], widgets: [] }))
                  setActivePageIdx(existingPages.length)
                }}
                className="px-1.5 py-0.5 rounded-full border dh-border dh-muted hover:text-current cursor-pointer"
                title="新增报告页 (C001)"
              >
                +页
              </button>
            </div>
            {activeFilter && (
              <button
                onClick={() => setActiveFilter(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-600 text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> 重置筛选 ({activeFilter.value})
              </button>
            )}
            <button onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))} className="px-1.5 cursor-pointer">
              −
            </button>
            <span className="font-mono w-10 text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))} className="px-1.5 cursor-pointer">
              +
            </button>
            <button onClick={fitCanvasToViewport} className="px-2 py-0.5 rounded border dh-border dh-muted hover:text-current cursor-pointer">
              自适应
            </button>
          </div>
        </main>

        {/* Right Inspector: Zero-Code Field Pill Binding & Visual Style */}
        <aside className="w-64 shrink-0 border-l dh-border dh-sidebar overflow-auto p-3 space-y-3">
          {!selectedWidget ? (
            <div className="space-y-3">
              <div className="font-semibold text-xs flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-400" /> 画布数据源 ({project.datasets.length})
              </div>
              {project.datasets.map((ds) => (
                <div key={ds.id} className="p-2.5 rounded-lg border dh-border dh-elevated space-y-1.5">
                  <div className="font-medium truncate">{ds.name}</div>
                  <div className="text-[10px] dh-subtle">{ds.rows.length} 行 · {ds.columns.length} 列</div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {ds.columns.map((c) => (
                      <span
                        key={c.name}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          c.kind === 'metric'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : c.kind === 'date'
                              ? 'bg-violet-500/15 text-violet-400'
                              : 'bg-sky-500/15 text-sky-400'
                        }`}
                      >
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {/* Live DB Table Pull & Auto-Refresh */}
              <div className="p-2.5 rounded-lg border dh-border dh-elevated space-y-2">
                <div className="font-semibold text-[11px] text-cyan-400 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <RefreshCw className={`w-3 h-3 ${pullingDb ? 'animate-spin' : ''}`} /> 实时数据库绑定
                  </span>
                  {autoRefreshSec > 0 && <span className="text-[10px] text-emerald-400">每{autoRefreshSec}s</span>}
                </div>
                {activeConnectionId && activeDatabase ? (
                  <>
                    {dbTables.length > 0 ? (
                      <select
                        value={liveTable}
                        onChange={(e) => setLiveTable(e.target.value)}
                        className="w-full h-7 px-1.5 dh-input text-[11px]"
                      >
                        <option value="">选择当前库的数据表 ({dbTables.length})...</option>
                        {dbTables.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={liveTable}
                        onChange={(e) => setLiveTable(e.target.value)}
                        placeholder={`输入 ${activeDatabase} 中的表名...`}
                        className="w-full h-7 px-2 dh-input text-[11px]"
                      />
                    )}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={pullingDb || !liveTable.trim()}
                        onClick={() => void pullLiveTableData(liveTable, false)}
                        className="h-7 rounded border dh-border-strong hover:bg-cyan-500/15 text-cyan-300 disabled:opacity-40 cursor-pointer"
                      >
                        刷新数据
                      </button>
                      <button
                        type="button"
                        disabled={pullingDb || !liveTable.trim()}
                        onClick={() => void pullLiveTableData(liveTable, true)}
                        className="h-7 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium disabled:opacity-40 cursor-pointer"
                      >
                        一键生成大屏
                      </button>
                    </div>
                    <label className="flex items-center justify-between text-[11px] dh-muted">
                      <span>大屏定时自动刷新</span>
                      <select
                        value={autoRefreshSec}
                        onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
                        className="h-6 px-1.5 dh-input text-[10px]"
                      >
                        <option value={0}>关闭</option>
                        <option value={10}>每 10 秒</option>
                        <option value={30}>每 30 秒</option>
                        <option value={60}>每 60 秒</option>
                      </select>
                    </label>
                  </>
                ) : (
                  <div className="text-[10.5px] dh-subtle">
                    连接任意数据库并选中库后，可在此直接拉取真实表并开启定时大屏刷新。
                  </div>
                )}
              </div>

              {/* Visual Dataset Filter Rules Builder (C023) */}
              {activeDs && (
                <div className="p-2.5 rounded-lg border dh-border dh-elevated space-y-2">
                  <div className="font-semibold text-[11px] text-sky-400 inline-flex items-center gap-1">
                    <Filter className="w-3 h-3" /> 可视化数据过滤器 (C023)
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <select
                      value={filterField}
                      onChange={(e) => setFilterField(e.target.value)}
                      className="h-7 px-1 dh-input text-[11px]"
                    >
                      <option value="">选择字段...</option>
                      {activeDs.columns.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filterOp}
                      onChange={(e) => setFilterOp(e.target.value as CanvasFilterRule['op'])}
                      className="h-7 px-1 dh-input text-[11px]"
                    >
                      <option value="eq">等于 (=)</option>
                      <option value="neq">不等于 (!=)</option>
                      <option value="gt">大于 (&gt;)</option>
                      <option value="lt">小于 (&lt;)</option>
                      <option value="contains">包含</option>
                      <option value="not_null">非空</option>
                    </select>
                  </div>
                  {filterOp !== 'not_null' && (
                    <input
                      value={filterVal}
                      onChange={(e) => setFilterVal(e.target.value)}
                      placeholder="过滤值..."
                      className="w-full h-7 px-2 dh-input text-[11px]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={handleAddFilterRule}
                    className="w-full h-7 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium cursor-pointer"
                  >
                    + 添加过滤条件
                  </button>
                  {(activeDs.filterRules ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {(activeDs.filterRules ?? []).map((r, i) => (
                        <span
                          key={`${r.field}-${i}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-mono"
                        >
                          {r.field} {r.op} {r.value ?? ''}
                          <button onClick={() => handleRemoveFilterRule(i)} className="hover:text-rose-400 cursor-pointer">
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Report / Global Settings & Zero-Code Calculated Fields */}
              <div className="p-2.5 rounded-lg border dh-border dh-elevated space-y-2">
                <div className="font-semibold text-[11px] text-amber-400">页眉页脚与报告安全 (C002/C003/C087)</div>
                <input
                  value={project.headerText ?? ''}
                  onChange={(e) => setProject((p) => ({ ...p, headerText: e.target.value }))}
                  placeholder="报告页眉（如：2027 Q1 经营分析周报）"
                  className="w-full h-7 px-2 dh-input text-[11px]"
                />
                <input
                  value={project.footerText ?? ''}
                  onChange={(e) => setProject((p) => ({ ...p, footerText: e.target.value }))}
                  placeholder="报告页脚（如：数据来源：DataHarbor BI）"
                  className="w-full h-7 px-2 dh-input text-[11px]"
                />
                <input
                  value={project.watermarkText ?? ''}
                  onChange={(e) => setProject((p) => ({ ...p, watermarkText: e.target.value }))}
                  placeholder="防泄密斜纹水印（如：内部机密）"
                  className="w-full h-7 px-2 dh-input text-[11px]"
                />
                <label className="inline-flex items-center gap-1.5 text-[11px] dh-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(project.maskPiiOnExport)}
                    onChange={(e) => setProject((p) => ({ ...p, maskPiiOnExport: e.target.checked }))}
                  />
                  导出/投屏时自动脱敏敏感列
                </label>
              </div>

              <div className="p-2.5 rounded-lg border dh-border dh-elevated space-y-2">
                <div className="font-semibold text-[11px] text-emerald-400">零代码计算字段 (C021)</div>
                <input
                  value={newCalcName}
                  onChange={(e) => setNewCalcName(e.target.value)}
                  placeholder="新字段名（如：客单价）"
                  className="w-full h-7 px-2 dh-input text-[11px]"
                />
                <input
                  value={newCalcFormula}
                  onChange={(e) => setNewCalcFormula(e.target.value)}
                  placeholder="公式（如：gmv / orders）"
                  className="w-full h-7 px-2 dh-input font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleAddCalculatedField}
                  className="w-full h-7 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
                >
                  + 添加计算字段
                </button>
              </div>

              <div className="text-[11px] dh-subtle leading-relaxed">
                💡 点击画布上任意组件即可调整位置、绑定字段胶囊、切换配色边框；或直接点击图表元素体验全屏联动筛选。
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold truncate">组件属性</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => updateWidget(selectedWidget.id, { zIndex: selectedWidget.zIndex + 1 })} className="p-1 rounded hover:bg-slate-500/15 cursor-pointer" title="上移一层">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => updateWidget(selectedWidget.id, { zIndex: Math.max(1, selectedWidget.zIndex - 1) })} className="p-1 rounded hover:bg-slate-500/15 cursor-pointer" title="下移一层">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => duplicateWidget(selectedWidget.id)} className="p-1 rounded hover:bg-slate-500/15 cursor-pointer" title="复制组件">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      if (copiedStyle) {
                        updateWidgetStyle(selectedWidget.id, copiedStyle)
                        pushToast({ level: 'success', text: '已应用格式刷样式！' })
                      } else {
                        setCopiedStyle(selectedWidget.style)
                        pushToast({ level: 'info', text: '已复制当前组件样式，选中目标组件再点格式刷即可粘贴' })
                      }
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${copiedStyle ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-slate-500/15 dh-muted'}`}
                    title="格式刷 (C018)"
                  >
                    {copiedStyle ? '粘贴样式' : '格式刷'}
                  </button>
                  <button onClick={() => deleteWidget(selectedWidget.id)} className="p-1 rounded hover:bg-rose-500/15 text-rose-400 cursor-pointer" title="删除组件">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="dh-muted">标题</span>
                <input
                  value={selectedWidget.title}
                  onChange={(e) => updateWidget(selectedWidget.id, { title: e.target.value })}
                  className="w-full h-7 px-2 dh-input"
                />
              </label>

              {/* Zero-Code Data Binding Pills */}
              {activeDs && selectedWidget.type !== 'title_banner' && selectedWidget.type !== 'decor_border' && selectedWidget.type !== 'clock_countdown' && (
                <div className="p-2.5 rounded-lg border dh-border dh-elevated space-y-2">
                  <div className="font-semibold text-[11px] text-blue-400">零代码数据绑定</div>
                  <label className="block space-y-1">
                    <span className="dh-subtle">维度字段 (X 轴 / 分组)</span>
                    <select
                      value={selectedWidget.binding?.dimensionField ?? ''}
                      onChange={(e) =>
                        updateWidget(selectedWidget.id, {
                          binding: {
                            datasetId: activeDs.id,
                            aggregation: selectedWidget.binding?.aggregation ?? 'sum',
                            ...selectedWidget.binding,
                            dimensionField: e.target.value || undefined
                          }
                        })
                      }
                      className="w-full h-7 px-1.5 dh-input"
                    >
                      <option value="">（无维度）</option>
                      {activeDs.columns.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} ({c.kind})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="dh-subtle">指标字段 (Y 轴 / 数值)</span>
                    <select
                      value={selectedWidget.binding?.metricField ?? ''}
                      onChange={(e) =>
                        updateWidget(selectedWidget.id, {
                          binding: {
                            datasetId: activeDs.id,
                            aggregation: selectedWidget.binding?.aggregation ?? 'sum',
                            ...selectedWidget.binding,
                            metricField: e.target.value || undefined
                          }
                        })
                      }
                      className="w-full h-7 px-1.5 dh-input"
                    >
                      <option value="">（计数）</option>
                      {activeDs.columns.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} ({c.kind})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="block space-y-1">
                      <span className="dh-subtle">聚合方式</span>
                      <select
                        value={selectedWidget.binding?.aggregation ?? 'sum'}
                        onChange={(e) =>
                          updateWidget(selectedWidget.id, {
                            binding: {
                              datasetId: activeDs.id,
                              ...selectedWidget.binding,
                              aggregation: e.target.value as CanvasAggregation
                            }
                          })
                        }
                        className="w-full h-7 px-1.5 dh-input"
                      >
                        <option value="sum">求和 SUM</option>
                        <option value="avg">均值 AVG</option>
                        <option value="count">计数 COUNT</option>
                        <option value="max">最大 MAX</option>
                        <option value="min">最小 MIN</option>
                        <option value="raw">明细 RAW</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="dh-subtle">显示 Top N</span>
                      <input
                        type="number"
                        value={selectedWidget.binding?.topN ?? 10}
                        onChange={(e) =>
                          updateWidget(selectedWidget.id, {
                            binding: {
                              datasetId: activeDs.id,
                              aggregation: selectedWidget.binding?.aggregation ?? 'sum',
                              ...selectedWidget.binding,
                              topN: Number(e.target.value) || 10
                            }
                          })
                        }
                        className="w-full h-7 px-2 dh-input font-mono"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="block space-y-1">
                      <span className="dh-subtle">快速表计算 (C022)</span>
                      <select
                        value={selectedWidget.binding?.quickCalc ?? 'none'}
                        onChange={(e) =>
                          updateWidget(selectedWidget.id, {
                            binding: {
                              datasetId: activeDs.id,
                              aggregation: selectedWidget.binding?.aggregation ?? 'sum',
                              ...selectedWidget.binding,
                              quickCalc: e.target.value as 'none' | 'running_total' | 'pct_total' | 'mom_pct'
                            }
                          })
                        }
                        className="w-full h-7 px-1.5 dh-input"
                      >
                        <option value="none">原始值</option>
                        <option value="running_total">累计求和</option>
                        <option value="pct_total">占比 (%)</option>
                        <option value="mom_pct">环比增长 (%)</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="dh-subtle">数值单位 (C058)</span>
                      <select
                        value={selectedWidget.binding?.unitScale ?? 'raw'}
                        onChange={(e) =>
                          updateWidget(selectedWidget.id, {
                            binding: {
                              datasetId: activeDs.id,
                              aggregation: selectedWidget.binding?.aggregation ?? 'sum',
                              ...selectedWidget.binding,
                              unitScale: e.target.value as 'raw' | 'auto' | 'wan' | 'yi'
                            }
                          })
                        }
                        className="w-full h-7 px-1.5 dh-input"
                      >
                        <option value="raw">原值</option>
                        <option value="auto">智能 万/亿</option>
                        <option value="wan">强制 万元</option>
                        <option value="yi">强制 亿元</option>
                      </select>
                    </label>
                  </div>
                  {selectedWidget.type === 'line_area' && (
                    <label className="block space-y-1">
                      <span className="dh-subtle">目标参考线 (留空隐藏，含 2σ 异常点 &amp; 3期预测)</span>
                      <input
                        type="number"
                        value={selectedWidget.binding?.referenceLine ?? ''}
                        onChange={(e) =>
                          updateWidget(selectedWidget.id, {
                            binding: {
                              datasetId: activeDs.id,
                              aggregation: selectedWidget.binding?.aggregation ?? 'sum',
                              ...selectedWidget.binding,
                              referenceLine: e.target.value === '' ? undefined : Number(e.target.value)
                            }
                          })
                        }
                        placeholder="如：50000"
                        className="w-full h-7 px-2 dh-input font-mono"
                      />
                    </label>
                  )}
                  {(selectedWidget.type === 'data_table' || selectedWidget.type === 'scroll_board') && (
                    <div className="flex items-center gap-3 pt-1 text-[11px]">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedWidget.style.showDataBars !== false}
                          onChange={(e) => updateWidgetStyle(selectedWidget.id, { showDataBars: e.target.checked })}
                        />
                        数据条
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedWidget.style.showTotalRow)}
                          onChange={(e) => updateWidgetStyle(selectedWidget.id, { showTotalRow: e.target.checked })}
                        />
                        合计行
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Visual Style */}
              <div className="p-2.5 rounded-lg border dh-border dh-elevated space-y-2">
                <div className="font-semibold text-[11px]">外观与装饰</div>
                <label className="block space-y-1">
                  <span className="dh-subtle">卡片边框风格</span>
                  <select
                    value={selectedWidget.style.borderStyle ?? 'tech-corners'}
                    onChange={(e) =>
                      updateWidgetStyle(selectedWidget.id, {
                        borderStyle: e.target.value as CanvasWidgetStyle['borderStyle']
                      })
                    }
                    className="w-full h-7 px-1.5 dh-input"
                  >
                    <option value="tech-corners">科技折角发光框</option>
                    <option value="neon-glow">霓虹流光边框</option>
                    <option value="gold-frame">政务鎏金边框</option>
                    <option value="glass">毛玻璃半透明</option>
                    <option value="card">极简商务卡片</option>
                    <option value="none">无边框透明</option>
                  </select>
                </label>
                <div className="flex items-center justify-between">
                  <span className="dh-subtle">主题强调色</span>
                  <input
                    type="color"
                    value={selectedWidget.style.accentColor || theme.accent}
                    onChange={(e) => updateWidgetStyle(selectedWidget.id, { accentColor: e.target.value })}
                    className="w-8 h-6 rounded cursor-pointer bg-transparent"
                  />
                </div>
                {selectedWidget.type === 'rich_text' && (
                  <label className="block space-y-1">
                    <span className="dh-subtle">正文（支持 {'{{sum(字段)}}'} 动态变量）</span>
                    <textarea
                      rows={4}
                      value={selectedWidget.style.textContent ?? ''}
                      onChange={(e) => updateWidgetStyle(selectedWidget.id, { textContent: e.target.value })}
                      className="w-full p-2 dh-input text-[11px]"
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* F11 Fullscreen Presentation Overlay */}
      {presenting && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden"
          style={{
            backgroundColor: theme.bg,
            backgroundImage: theme.bgImage,
            backgroundSize: '100% 100%, 100% 100%, 36px 36px, 36px 36px'
          }}
        >
          <div
            style={{
              width: project.width,
              height: project.height,
              transform: `scale(${Math.min(window.innerWidth / project.width, window.innerHeight / project.height)})`,
              transformOrigin: 'center center',
              position: 'relative',
              flexShrink: 0
            }}
          >
            {project.headerText && (
              <div
                className="absolute top-2 left-6 right-6 z-[850] flex items-center justify-between text-xs pb-1 border-b pointer-events-none"
                style={{ color: theme.muted, borderColor: theme.border }}
              >
                <span>{project.headerText}</span>
                <span>{project.name}</span>
              </div>
            )}
            {project.footerText && (
              <div
                className="absolute bottom-2 left-6 right-6 z-[850] flex items-center justify-between text-xs pt-1 border-t pointer-events-none"
                style={{ color: theme.muted, borderColor: theme.border }}
              >
                <span>{project.footerText}</span>
                <span>Page {activePageIdx + 1}</span>
              </div>
            )}
            {project.widgets.map((w) =>
              w.hidden ? null : (
                <div
                  key={w.id}
                  style={{ position: 'absolute', left: w.x, top: w.y, width: w.w, height: w.h, zIndex: w.zIndex }}
                >
                  <CanvasWidgetRenderer
                    widget={w}
                    datasets={project.datasets}
                    theme={theme}
                    activeFilter={activeFilter}
                    onCrossFilter={setActiveFilter}
                    onInspectData={(widget, rows) => setInspectedData({ title: widget.title, rows })}
                  />
                </div>
              )
            )}
          </div>
          <button
            onClick={() => setPresenting(false)}
            className="fixed top-4 right-4 z-[130] px-3 py-1.5 rounded-lg bg-black/60 text-white border border-white/20 hover:bg-black/80 inline-flex items-center gap-1.5 text-xs cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" /> 退出演示 (Esc)
          </button>
        </div>
      )}

      {/* Interactive EDA Statistical Summary & 2D Cross-Pivot Modal */}
      {edaModalOpen && activeDs && edaReport && (
        <div
          onClick={() => setEdaModalOpen(false)}
          className="fixed inset-0 z-[140] bg-black/65 flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[86vh] rounded-xl border dh-border-strong dh-surface shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b dh-border flex items-center justify-between">
              <div>
                <div className="font-semibold text-sm flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-400" />
                  数据体检 (EDA) &amp; 二维交叉透视分析 — {activeDs.name}
                </div>
                <div className="text-[11px] dh-subtle mt-0.5">
                  共 {activeDs.rows.length} 行 · {edaReport.columns.length} 列（自动计算均值 / 中位数 / P90 / 标准差 / Pearson 相关系数）
                </div>
              </div>
              <button onClick={() => setEdaModalOpen(false)} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-4">
              {/* Column EDA Table */}
              <div>
                <div className="font-semibold text-xs mb-2 text-emerald-400">1. 字段统计分布体检</div>
                <div className="overflow-auto rounded-lg border dh-border">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="dh-elevated text-left border-b dh-border">
                        <th className="px-2.5 py-1.5">字段</th>
                        <th className="px-2.5 py-1.5">类型</th>
                        <th className="px-2.5 py-1.5">缺失率</th>
                        <th className="px-2.5 py-1.5">去重数</th>
                        <th className="px-2.5 py-1.5">均值</th>
                        <th className="px-2.5 py-1.5">中位数</th>
                        <th className="px-2.5 py-1.5">P90</th>
                        <th className="px-2.5 py-1.5">标准差</th>
                        <th className="px-2.5 py-1.5">范围 / 高频值</th>
                      </tr>
                    </thead>
                    <tbody>
                      {edaReport.columns.map((c) => (
                        <tr key={c.name} className="border-b dh-border hover:bg-slate-500/10">
                          <td className="px-2.5 py-1.5 font-mono font-medium">{c.name}</td>
                          <td className="px-2.5 py-1.5 dh-muted">{c.kind}</td>
                          <td className="px-2.5 py-1.5 font-mono">{c.nullRatePct}%</td>
                          <td className="px-2.5 py-1.5 font-mono">{c.distinctCount}</td>
                          <td className="px-2.5 py-1.5 font-mono">{c.mean ?? '—'}</td>
                          <td className="px-2.5 py-1.5 font-mono">{c.median ?? '—'}</td>
                          <td className="px-2.5 py-1.5 font-mono">{c.p90 ?? '—'}</td>
                          <td className="px-2.5 py-1.5 font-mono">{c.stdDev ?? '—'}</td>
                          <td className="px-2.5 py-1.5 font-mono truncate max-w-[180px]">
                            {c.min !== undefined ? `${c.min} ~ ${c.max}` : c.topValue ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Pearson Correlations */}
              {edaReport.correlations.length > 0 && (
                <div>
                  <div className="font-semibold text-xs mb-2 text-cyan-400">2. 指标相关性矩阵 (Pearson r)</div>
                  <div className="flex flex-wrap gap-2">
                    {edaReport.correlations.slice(0, 8).map((pair) => (
                      <div
                        key={`${pair.colA}-${pair.colB}`}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono ${
                          Math.abs(pair.pearsonR) >= 0.7
                            ? pair.pearsonR > 0
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                            : 'dh-border dh-elevated dh-muted'
                        }`}
                      >
                        {pair.colA} ↔ {pair.colB}: <b>r = {pair.pearsonR}</b>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 2D Cross-Pivot Builder */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <span className="font-semibold text-xs text-violet-400">3. 二维交叉透视表 (Cross-Tab Pivot)</span>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <select
                      value={pivotRow || pivotTable?.rField || ''}
                      onChange={(e) => setPivotRow(e.target.value)}
                      className="h-7 px-1.5 dh-input"
                      title="行维度"
                    >
                      {activeDs.columns.map((c) => (
                        <option key={c.name} value={c.name}>
                          行：{c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={pivotCol || pivotTable?.cField || ''}
                      onChange={(e) => setPivotCol(e.target.value)}
                      className="h-7 px-1.5 dh-input"
                      title="列维度"
                    >
                      {activeDs.columns.map((c) => (
                        <option key={c.name} value={c.name}>
                          列：{c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={pivotVal || pivotTable?.vField || ''}
                      onChange={(e) => setPivotVal(e.target.value)}
                      className="h-7 px-1.5 dh-input"
                      title="指标字段"
                    >
                      {activeDs.columns.map((c) => (
                        <option key={c.name} value={c.name}>
                          值：{c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={pivotAgg}
                      onChange={(e) => setPivotAgg(e.target.value as 'sum' | 'avg' | 'count')}
                      className="h-7 px-1.5 dh-input"
                    >
                      <option value="sum">SUM</option>
                      <option value="avg">AVG</option>
                      <option value="count">COUNT</option>
                    </select>
                    {pivotTable && (
                      <button
                        type="button"
                        onClick={() => {
                          const exportRows = pivotTable.data.rowKeys.map((rk) => {
                            const row: Record<string, SqlValue> = { [pivotTable.rField]: rk }
                            pivotTable.data.colKeys.forEach((ck) => {
                              row[ck] = pivotTable.data.cells[rk]?.[ck] ?? 0
                            })
                            row['行合计'] = pivotTable.data.rowTotals[rk] ?? 0
                            return row
                          })
                          downloadCsv(`${activeDs.name}_透视表`, exportRows)
                        }}
                        className="h-7 px-2.5 rounded bg-violet-600 hover:bg-violet-500 text-white cursor-pointer"
                      >
                        导出 CSV
                      </button>
                    )}
                  </div>
                </div>
                {pivotTable && (
                  <div className="overflow-auto rounded-lg border dh-border max-h-64">
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="dh-elevated border-b dh-border">
                          <th className="px-2.5 py-1.5 text-left sticky left-0 dh-elevated">
                            {pivotTable.rField} \ {pivotTable.cField}
                          </th>
                          {pivotTable.data.colKeys.map((ck) => (
                            <th key={ck} className="px-2.5 py-1.5 text-right font-mono">
                              {ck}
                            </th>
                          ))}
                          <th className="px-2.5 py-1.5 text-right font-semibold text-amber-400">行合计</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pivotTable.data.rowKeys.map((rk) => (
                          <tr key={rk} className="border-b dh-border hover:bg-slate-500/10">
                            <td className="px-2.5 py-1.5 font-medium">{rk}</td>
                            {pivotTable.data.colKeys.map((ck) => (
                              <td key={ck} className="px-2.5 py-1.5 text-right font-mono">
                                {(pivotTable.data.cells[rk]?.[ck] ?? 0).toLocaleString()}
                              </td>
                            ))}
                            <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-amber-300">
                              {(pivotTable.data.rowTotals[rk] ?? 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                        <tr className="dh-elevated font-semibold">
                          <td className="px-2.5 py-1.5 text-amber-400">列合计</td>
                          {pivotTable.data.colKeys.map((ck) => (
                            <td key={ck} className="px-2.5 py-1.5 text-right font-mono text-amber-300">
                              {(pivotTable.data.colTotals[ck] ?? 0).toLocaleString()}
                            </td>
                          ))}
                          <td className="px-2.5 py-1.5 text-right font-mono text-emerald-400">
                            {pivotTable.data.grandTotal.toLocaleString()}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Underlying Widget Data Inspector Modal + 1-Click CSV Export */}
      {inspectedData && (
        <div
          onClick={() => setInspectedData(null)}
          className="fixed inset-0 z-[145] bg-black/65 flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[80vh] rounded-xl border dh-border-strong dh-surface shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b dh-border flex items-center justify-between">
              <div className="font-semibold text-sm">
                📋 底层明细数据 — {inspectedData.title} ({inspectedData.rows.length} 行)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadCsv(inspectedData.title, inspectedData.rows)}
                  className="h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> 导出 CSV
                </button>
                <button onClick={() => setInspectedData(null)} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-3">
              {inspectedData.rows.length === 0 ? (
                <div className="text-center py-8 dh-subtle">当前筛选条件下无明细数据</div>
              ) : (
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="dh-elevated border-b dh-border text-left">
                      {Object.keys(inspectedData.rows[0]).map((col) => (
                        <th key={col} className="px-2.5 py-1.5 font-mono">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {inspectedData.rows.slice(0, 200).map((row, idx) => (
                      <tr key={idx} className="border-b dh-border hover:bg-slate-500/10">
                        {Object.keys(inspectedData.rows[0]).map((col) => (
                          <td key={col} className="px-2.5 py-1 font-mono truncate max-w-[200px]">
                            {row[col] === null || row[col] === undefined ? '' : String(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
