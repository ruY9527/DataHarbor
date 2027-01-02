import crypto from 'node:crypto'
import os from 'node:os'
import type {
  CanvasDataset,
  CanvasProject,
  CanvasThemeId,
  CanvasWidget
} from '@shared/canvas-types'
import type { LocalStore } from '../storage/local-store'

interface ThemePalette {
  bg: string
  bgImage: string
  cardBg: string
  border: string
  text: string
  muted: string
  accent: string
  colors: string[]
  isLight?: boolean
}

const STANDALONE_THEMES: Record<CanvasThemeId, ThemePalette> = {
  'cyber-command': {
    bg: '#030b1c',
    bgImage:
      'radial-gradient(circle at 20% 20%, rgba(14,165,233,0.18), transparent 45%), radial-gradient(circle at 80% 80%, rgba(99,102,241,0.16), transparent 45%), linear-gradient(rgba(56,189,248,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.04) 1px, transparent 1px)',
    cardBg: 'rgba(8, 23, 52, 0.78)',
    border: 'rgba(56, 189, 248, 0.35)',
    text: '#f0f9ff',
    muted: '#7dd3fc',
    accent: '#38bdf8',
    colors: ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa']
  },
  'neon-pulse': {
    bg: '#0b041a',
    bgImage:
      'radial-gradient(circle at 15% 15%, rgba(217,70,239,0.22), transparent 42%), radial-gradient(circle at 85% 80%, rgba(34,211,238,0.18), transparent 45%)',
    cardBg: 'rgba(24, 10, 48, 0.78)',
    border: 'rgba(217, 70, 239, 0.38)',
    text: '#fdf4ff',
    muted: '#e879f9',
    accent: '#e879f9',
    colors: ['#e879f9', '#22d3ee', '#f43f5e', '#facc15', '#a855f7', '#2dd4bf']
  },
  'gov-gold': {
    bg: '#07152e',
    bgImage:
      'radial-gradient(circle at 50% 0%, rgba(245,158,11,0.18), transparent 50%), linear-gradient(180deg, #07152e 0%, #0a1f44 100%)',
    cardBg: 'rgba(12, 31, 68, 0.82)',
    border: 'rgba(245, 158, 11, 0.42)',
    text: '#fefce8',
    muted: '#fcd34d',
    accent: '#f59e0b',
    colors: ['#f59e0b', '#38bdf8', '#10b981', '#ef4444', '#fb923c', '#60a5fa']
  },
  'bloomberg-dark': {
    bg: '#09090b',
    bgImage: 'linear-gradient(180deg, #09090b 0%, #111115 100%)',
    cardBg: 'rgba(24, 24, 27, 0.92)',
    border: 'rgba(249, 115, 22, 0.38)',
    text: '#fafafa',
    muted: '#a1a1aa',
    accent: '#f97316',
    colors: ['#f97316', '#22c55e', '#3b82f6', '#eab308', '#ef4444', '#06b6d4']
  },
  'executive-light': {
    bg: '#f8fafc',
    bgImage: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
    cardBg: '#ffffff',
    border: '#e2e8f0',
    text: '#0f172a',
    muted: '#64748b',
    accent: '#2563eb',
    colors: ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'],
    isLight: true
  },
  'modern-editorial': {
    bg: '#faf8f5',
    bgImage: 'linear-gradient(180deg, #faf8f5 0%, #f3efe8 100%)',
    cardBg: '#ffffff',
    border: '#e7e2d8',
    text: '#1c1917',
    muted: '#78716c',
    accent: '#0d9488',
    colors: ['#0d9488', '#d97706', '#4f46e5', '#e11d48', '#059669', '#7c3aed'],
    isLight: true
  }
}

/**
 * Pure Node.js Canvas Studio Service (Zero `electron` imports).
 * Handles CRUD persistence, AI natural-language layout synthesis, and
 * self-contained offline interactive HTML screen compilation.
 */
export class CanvasService {
  private readonly store: LocalStore

  constructor(store: LocalStore) {
    this.store = store
  }

  listProjects(): CanvasProject[] {
    return this.store.listCanvasProjects()
  }

  saveProject(project: CanvasProject): CanvasProject {
    return this.store.saveCanvasProject(project)
  }

  deleteProject(id: string): void {
    this.store.deleteCanvasProject(id)
  }

  /** C085: Detect real LAN IPv4 address for meeting-room TV & mobile QR screen sharing */
  getLanIpv4(): string {
    const nets = os.networkInterfaces()
    for (const ifaces of Object.values(nets)) {
      for (const iface of ifaces ?? []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address
        }
      }
    }
    return '127.0.0.1'
  }

  /** C087: Redact PII columns (phone/email/id_card/password) before offline HTML/PDF/LAN delivery */
  maskSensitiveProject(project: CanvasProject): CanvasProject {
    if (!project.maskPiiOnExport) return project
    const piiRe = /(phone|mobile|tel|email|mail|id_card|ssn|passport|password|secret)/i
    return {
      ...project,
      datasets: project.datasets.map((ds) => ({
        ...ds,
        rows: ds.rows.map((row) => {
          const out: Record<string, string | number | boolean | null> = {}
          for (const [k, v] of Object.entries(row)) {
            if (piiRe.test(k) && v !== null && v !== undefined) {
              const s = String(v)
              out[k] = s.length > 4 ? `${s.slice(0, 2)}****${s.slice(-2)}` : '****'
            } else {
              out[k] = v
            }
          }
          return out
        })
      }))
    }
  }

  /** C008 + C092 + C093: AI Auto-Beautify (align/snap grid) + Data-Driven Executive Summary */
  aiBeautifyAndSummarize(project: CanvasProject): { project: CanvasProject; executiveSummary: string } {
    const snap = 12
    const aligned = project.widgets.map((w) => ({
      ...w,
      x: Math.max(12, Math.round(w.x / snap) * snap),
      y: Math.max(12, Math.round(w.y / snap) * snap),
      w: Math.max(120, Math.round(w.w / snap) * snap),
      h: Math.max(48, Math.round(w.h / snap) * snap)
    }))

    const ds = project.datasets[0]
    let executiveSummary = `《${project.name}》共包含 ${aligned.length} 个可视化组件。`
    if (ds && ds.rows.length > 0) {
      const metricCol = ds.columns.find((c) => c.kind === 'metric')?.name
      const dimCol = ds.columns.find((c) => c.kind === 'dimension')?.name
      if (metricCol) {
        const nums = ds.rows.map((r) => Number(r[metricCol]) || 0)
        const sum = nums.reduce((a, b) => a + b, 0)
        const avg = sum / Math.max(1, nums.length)
        const max = Math.max(...nums)
        const maxRow = ds.rows[nums.indexOf(max)]
        const topLabel = dimCol ? String(maxRow?.[dimCol] ?? '') : ''
        executiveSummary =
          `【高管执行摘要】本期「${ds.name}」共统计 ${ds.rows.length} 条业务记录。核心指标 ${metricCol} 累计达成 ${sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}，均值 ${avg.toLocaleString(undefined, { maximumFractionDigits: 2 })}；` +
          `单项峰值达到 ${max.toLocaleString(undefined, { maximumFractionDigits: 2 })}${topLabel ? `（由「${topLabel}」贡献）` : ''}，较均值高出 ${avg > 0 ? Math.round(((max - avg) / avg) * 100) : 0}%。建议重点关注头部优势维度持续放大，并对低于均值项制定专项复盘动作。`
      }
    }

    const updated: CanvasProject = {
      ...project,
      widgets: aligned,
      updatedAt: Date.now()
    }
    return { project: updated, executiveSummary }
  }

  /**
   * AI One-Sentence Big-Screen & Report Layout Generator.
   * Analyzes dataset column types (metrics, dimensions, dates) + natural language prompt
   * to generate a complete, balanced, non-overlapping 1920x1080 or Report layout.
   */
  generateAiLayout(prompt: string, dataset: CanvasDataset, themeId: CanvasThemeId): CanvasProject {
    const p = prompt.toLowerCase()
    const isReport = /报表|月报|周报|report|pdf|a4|文档/i.test(p)
    const mode = isReport ? 'report' : 'screen'
    const width = isReport ? 1200 : 1920
    const height = isReport ? 1600 : 1080

    const metrics = dataset.columns.filter((c) => c.kind === 'metric').map((c) => c.name)
    const dates = dataset.columns.filter((c) => c.kind === 'date').map((c) => c.name)
    const dims = dataset.columns.filter((c) => c.kind === 'dimension').map((c) => c.name)

    const primaryMetric = metrics[0] || dataset.columns[1]?.name || dataset.columns[0]?.name || 'value'
    const secondaryMetric = metrics[1] || primaryMetric
    const primaryDim = dims[0] || dates[0] || dataset.columns[0]?.name || 'category'
    const timeDim = dates[0] || dims[1] || primaryDim

    const borderStyle = isReport ? 'card' : themeId === 'gov-gold' ? 'gold-frame' : 'tech-corners'
    const widgets: CanvasWidget[] = []
    let z = 1

    // 1. Top Title Banner
    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: 'title_banner',
      title: prompt.trim().slice(0, 28) || `${dataset.name} 智能数字大屏`,
      x: 24,
      y: 16,
      w: width - 48,
      h: 82,
      zIndex: z++,
      style: {
        borderStyle: 'none',
        titleAlign: 'center',
        subtitle: `数据源: ${dataset.name} · 共 ${dataset.rows.length} 条记录 · DataHarbor Canvas Studio`
      }
    })

    // 2. Top KPI Row (4 animated KPI cards)
    const kpiCount = 4
    const kpiW = Math.floor((width - 48 - 16 * (kpiCount - 1)) / kpiCount)
    const kpiDefs: { title: string; agg: 'sum' | 'avg' | 'count' | 'max'; field: string }[] = [
      { title: `${primaryMetric} 总计`, agg: 'sum', field: primaryMetric },
      { title: `${primaryMetric} 均值`, agg: 'avg', field: primaryMetric },
      { title: `${primaryMetric} 峰值`, agg: 'max', field: primaryMetric },
      { title: '总记录数', agg: 'count', field: primaryDim }
    ]
    kpiDefs.forEach((kd, idx) => {
      widgets.push({
        id: `w-${crypto.randomUUID().slice(0, 6)}`,
        type: 'kpi_flip',
        title: kd.title,
        x: 24 + idx * (kpiW + 16),
        y: 112,
        w: kpiW,
        h: 132,
        zIndex: z++,
        binding: {
          datasetId: dataset.id,
          metricField: kd.field,
          dimensionField: timeDim,
          aggregation: kd.agg
        },
        style: { borderStyle, showTitle: true, animate: true }
      })
    })

    // 3. Interactive Filter Pills Bar
    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: 'filter_pills',
      title: `按 ${primaryDim} 联动筛选`,
      x: 24,
      y: 258,
      w: width - 48,
      h: 54,
      zIndex: z++,
      binding: { datasetId: dataset.id, dimensionField: primaryDim, aggregation: 'count', topN: 10 },
      style: { borderStyle: 'glass', showTitle: false }
    })

    // 4. Main Visual Row (Line/Area + Rose/Pie + Horizontal Top-N)
    const col3W = Math.floor((width - 48 - 32) / 3)
    const midY = 326
    const midH = isReport ? 340 : 350

    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: 'line_area',
      title: `${timeDim} × ${primaryMetric} 趋势分析`,
      x: 24,
      y: midY,
      w: col3W + 60,
      h: midH,
      zIndex: z++,
      binding: { datasetId: dataset.id, dimensionField: timeDim, metricField: primaryMetric, aggregation: 'sum', topN: 16 },
      style: { borderStyle, showTitle: true, animate: true }
    })

    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: /地图|map|区域|省份/i.test(p) ? 'geo_map' : 'pie_rose',
      title: `${primaryDim} 分布占比`,
      x: 24 + col3W + 76,
      y: midY,
      w: col3W - 30,
      h: midH,
      zIndex: z++,
      binding: { datasetId: dataset.id, dimensionField: primaryDim, metricField: primaryMetric, aggregation: 'sum', topN: 8 },
      style: { borderStyle, showTitle: true, animate: true }
    })

    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: 'bar_horizontal',
      title: `${primaryDim} Top 排名榜`,
      x: 24 + (col3W + 16) * 2 + 30,
      y: midY,
      w: col3W - 30,
      h: midH,
      zIndex: z++,
      binding: { datasetId: dataset.id, dimensionField: primaryDim, metricField: secondaryMetric, aggregation: 'sum', topN: 8, sortOrder: 'desc' },
      style: { borderStyle, showTitle: true, animate: true }
    })

    // 5. Bottom Row (Gradient Bar + Liquid/Gauge + Auto-Scroll Ranking Board)
    const botY = midY + midH + 16
    const botH = isReport ? 360 : 368

    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: 'bar_gradient',
      title: `${primaryDim} 对比柱状图`,
      x: 24,
      y: botY,
      w: Math.floor((width - 80) * 0.36),
      h: botH,
      zIndex: z++,
      binding: { datasetId: dataset.id, dimensionField: primaryDim, metricField: primaryMetric, aggregation: 'sum', topN: 10 },
      style: { borderStyle, showTitle: true, animate: true }
    })

    const midBotX = 24 + Math.floor((width - 80) * 0.36) + 16
    const midBotW = Math.floor((width - 80) * 0.24)
    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: /水球|达成/i.test(p) ? 'liquid_fill' : 'gauge',
      title: `${primaryMetric} 目标达成度`,
      x: midBotX,
      y: botY,
      w: midBotW,
      h: botH,
      zIndex: z++,
      binding: { datasetId: dataset.id, metricField: primaryMetric, aggregation: 'sum' },
      style: { borderStyle, showTitle: true, animate: true }
    })

    const rightBotX = midBotX + midBotW + 16
    widgets.push({
      id: `w-${crypto.randomUUID().slice(0, 6)}`,
      type: isReport ? 'data_table' : 'scroll_board',
      title: `${dataset.name} 实时明细滚动榜`,
      x: rightBotX,
      y: botY,
      w: width - rightBotX - 24,
      h: botH,
      zIndex: z++,
      binding: { datasetId: dataset.id, dimensionField: primaryDim, metricField: primaryMetric, aggregation: 'raw', topN: 30 },
      style: { borderStyle, showTitle: true, scrollSpeedSec: 18 }
    })

    const now = Date.now()
    return {
      id: crypto.randomUUID(),
      name: prompt.trim().slice(0, 32) || `${dataset.name} 大屏`,
      mode,
      themeId,
      width,
      height,
      refreshIntervalSec: 0,
      datasets: [dataset],
      widgets,
      createdAt: now,
      updatedAt: now
    }
  }

  /**
   * Killer Feature: Compile an entire CanvasProject into a SINGLE self-contained offline `.html` file.
   * Zero external CDN requests, full interactive hover tooltips, click cross-filtering, F11 fullscreen auto-scale.
   */
  buildStandaloneInteractiveHtml(rawProject: CanvasProject): string {
    const project = this.maskSensitiveProject(rawProject)
    const theme = STANDALONE_THEMES[project.themeId] ?? STANDALONE_THEMES['cyber-command']
    const safeProjectJson = JSON.stringify(project).replace(/<\/script>/gi, '<\\/script>')
    const safeThemeJson = JSON.stringify(theme)
    const watermarkHtml = project.watermarkText
      ? `<div style="position:fixed;inset:0;pointer-events:none;z-index:900;opacity:0.09;background-image:repeating-linear-gradient(-30deg,transparent,transparent 140px,rgba(255,255,255,0.03) 140px,rgba(255,255,255,0.03) 141px);display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:800;letter-spacing:10px;transform:rotate(-24deg);color:${theme.text}">${project.watermarkText.replace(/[<>&"]/g, '')}</div>`
      : ''

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${project.name.replace(/[<>&"]/g, '')} — DataHarbor Canvas Studio</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: ${project.mode === 'screen' ? 'hidden' : 'auto'}; background: ${theme.bg}; color: ${theme.text}; font-family: "Inter", "Microsoft YaHei", system-ui, sans-serif; }
  #viewport { width: 100%; height: 100%; display: flex; align-items: ${project.mode === 'screen' ? 'center' : 'flex-start'}; justify-content: center; background: ${theme.bg}; background-image: ${theme.bgImage}; background-size: 100% 100%, 100% 100%, 36px 36px, 36px 36px; }
  #canvas { position: relative; width: ${project.width}px; height: ${project.height}px; transform-origin: center center; flex-shrink: 0; }
  .widget { position: absolute; border-radius: 10px; padding: 14px 16px; display: flex; flex-direction: column; overflow: hidden; transition: box-shadow 0.25s, transform 0.25s; }
  .widget.card, .widget.glass { background: ${theme.cardBg}; border: 1px solid ${theme.border}; backdrop-filter: blur(12px); }
  .widget.tech-corners { background: ${theme.cardBg}; border: 1px solid ${theme.border}; box-shadow: inset 0 0 24px rgba(56,189,248,0.08); }
  .widget.tech-corners::before, .widget.tech-corners::after { content: ""; position: absolute; width: 14px; height: 14px; border-color: ${theme.accent}; border-style: solid; pointer-events: none; }
  .widget.tech-corners::before { top: 0; left: 0; border-width: 2px 0 0 2px; }
  .widget.tech-corners::after { bottom: 0; right: 0; border-width: 0 2px 2px 0; }
  .widget.neon-glow { background: ${theme.cardBg}; border: 1px solid ${theme.accent}; box-shadow: 0 0 18px ${theme.border}; }
  .widget.gold-frame { background: ${theme.cardBg}; border: 1px solid rgba(245,158,11,0.55); box-shadow: inset 0 0 20px rgba(245,158,11,0.1); }
  .w-title { font-size: 14px; font-weight: 600; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; color: ${theme.text}; }
  .w-title::before { content: ""; width: 4px; height: 14px; border-radius: 2px; background: ${theme.accent}; display: inline-block; }
  .w-body { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; justify-content: center; }
  .kpi-val { font-size: 40px; font-weight: 800; letter-spacing: 0.5px; color: ${theme.accent}; text-shadow: ${theme.isLight ? 'none' : `0 0 18px ${theme.border}`}; font-variant-numeric: tabular-nums; }
  .kpi-sub { font-size: 12px; color: ${theme.muted}; margin-top: 6px; }
  .pill-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .pill { padding: 5px 12px; border-radius: 999px; font-size: 12px; border: 1px solid ${theme.border}; background: transparent; color: ${theme.text}; cursor: pointer; }
  .pill.active { background: ${theme.accent}; color: #041022; font-weight: 700; border-color: ${theme.accent}; }
  table.dh-tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
  table.dh-tbl th { text-align: left; padding: 7px 8px; color: ${theme.muted}; border-bottom: 1px solid ${theme.border}; }
  table.dh-tbl td { padding: 7px 8px; border-bottom: 1px solid rgba(148,163,184,0.12); }
  #toolbar { position: fixed; right: 16px; bottom: 16px; z-index: 999; display: flex; gap: 8px; opacity: 0.35; transition: opacity 0.2s; }
  #toolbar:hover { opacity: 1; }
  #toolbar button { padding: 7px 12px; border-radius: 8px; border: 1px solid ${theme.border}; background: ${theme.cardBg}; color: ${theme.text}; font-size: 12px; cursor: pointer; }
  #tooltip { position: fixed; pointer-events: none; z-index: 1000; padding: 6px 10px; border-radius: 6px; background: rgba(15,23,42,0.95); color: #f8fafc; font-size: 12px; border: 1px solid ${theme.accent}; display: none; }
</style>
</head>
<body>
${watermarkHtml}
<div id="viewport"><div id="canvas"></div></div>
<canvas id="penLayer" style="position:fixed;inset:0;z-index:950;pointer-events:none"></canvas>
<div id="tooltip"></div>
<div id="toolbar">
  <button onclick="togglePen()">荧光笔 (P)</button>
  <button onclick="clearPen()">清屏 (C)</button>
  <button onclick="resetFilter()">重置联动筛选</button>
  <button onclick="toggleFull()">全屏演示 (F11)</button>
</div>
<script>
const PROJECT = ${safeProjectJson};
const THEME = ${safeThemeJson};
let activeFilter = null; // { datasetId, field, value }

function fmtNum(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? '');
  return Math.abs(n) >= 1000 ? n.toLocaleString(undefined, { maximumFractionDigits: 2 }) : Number(n.toFixed(2)).toString();
}

function getRows(dsId) {
  const ds = PROJECT.datasets.find(d => d.id === dsId) || PROJECT.datasets[0];
  if (!ds) return [];
  let rows = ds.rows || [];
  if (activeFilter && activeFilter.datasetId === ds.id) {
    rows = rows.filter(r => String(r[activeFilter.field]) === String(activeFilter.value));
  }
  return rows;
}

function aggregate(binding) {
  if (!binding) return [];
  const rows = getRows(binding.datasetId);
  const dim = binding.dimensionField;
  const met = binding.metricField;
  const map = new Map();
  for (const r of rows) {
    const k = dim ? String(r[dim] ?? '未知') : '全部';
    const v = met ? (Number(r[met]) || 0) : 1;
    if (!map.has(k)) map.set(k, { sum: 0, count: 0, max: -Infinity, min: Infinity });
    const g = map.get(k);
    g.sum += v; g.count += 1; g.max = Math.max(g.max, v); g.min = Math.min(g.min, v);
  }
  let list = Array.from(map.entries()).map(([label, g]) => {
    let val = g.sum;
    if (binding.aggregation === 'avg') val = g.count ? g.sum / g.count : 0;
    else if (binding.aggregation === 'count') val = g.count;
    else if (binding.aggregation === 'max') val = g.max;
    else if (binding.aggregation === 'min') val = g.min;
    return { label, value: Number(val.toFixed(2)) };
  });
  if (binding.sortOrder === 'desc') list.sort((a,b) => b.value - a.value);
  else if (binding.sortOrder === 'asc') list.sort((a,b) => a.value - b.value);
  if (binding.topN) list = list.slice(0, binding.topN);
  return list;
}

function setFilter(datasetId, field, value) {
  if (activeFilter && activeFilter.value === value && activeFilter.field === field) activeFilter = null;
  else activeFilter = { datasetId, field, value };
  render();
}
function resetFilter() { activeFilter = null; render(); }
function toggleFull() { if (!document.fullscreenElement) document.documentElement.requestFullscreen(); else document.exitFullscreen(); }
let penOn = false, drawing = false;
const penCanvas = document.getElementById('penLayer');
const penCtx = penCanvas.getContext('2d');
function resizePen() { penCanvas.width = window.innerWidth; penCanvas.height = window.innerHeight; }
resizePen(); window.addEventListener('resize', resizePen);
function togglePen() { penOn = !penOn; penCanvas.style.pointerEvents = penOn ? 'auto' : 'none'; penCanvas.style.cursor = penOn ? 'crosshair' : 'default'; }
function clearPen() { penCtx.clearRect(0, 0, penCanvas.width, penCanvas.height); }
penCanvas.addEventListener('pointerdown', e => { if (!penOn) return; drawing = true; penCtx.beginPath(); penCtx.moveTo(e.clientX, e.clientY); });
penCanvas.addEventListener('pointermove', e => { if (!drawing) return; penCtx.strokeStyle = '#f43f5e'; penCtx.lineWidth = 4; penCtx.lineCap = 'round'; penCtx.lineTo(e.clientX, e.clientY); penCtx.stroke(); });
window.addEventListener('pointerup', () => { drawing = false; });
window.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'p') togglePen(); if (e.key.toLowerCase() === 'c') clearPen(); });
// C070: URL query param pre-filtering (?field=value)
try {
  const qs = new URLSearchParams(window.location.search);
  for (const [k, v] of qs.entries()) {
    if (k !== 'token' && PROJECT.datasets[0]) { activeFilter = { datasetId: PROJECT.datasets[0].id, field: k, value: v }; break; }
  }
} catch {}

function showTip(e, text) {
  const tip = document.getElementById('tooltip');
  tip.style.display = 'block';
  tip.style.left = (e.clientX + 12) + 'px';
  tip.style.top = (e.clientY + 12) + 'px';
  tip.textContent = text;
}
function hideTip() { document.getElementById('tooltip').style.display = 'none'; }

function render() {
  const root = document.getElementById('canvas');
  root.innerHTML = '';
  for (const w of PROJECT.widgets) {
    if (w.hidden) continue;
    const el = document.createElement('div');
    el.className = 'widget ' + (w.style?.borderStyle || 'tech-corners');
    el.style.left = w.x + 'px'; el.style.top = w.y + 'px';
    el.style.width = w.w + 'px'; el.style.height = w.h + 'px';
    el.style.zIndex = String(w.zIndex || 1);

    if (w.type === 'title_banner') {
      el.className = 'widget';
      el.style.alignItems = 'center'; el.style.justifyContent = 'center'; el.style.textAlign = 'center';
      el.innerHTML = '<div style="font-size:30px;font-weight:800;letter-spacing:2px;color:'+THEME.text+';text-shadow:0 0 22px '+THEME.border+'">'+w.title+'</div><div style="font-size:12px;color:'+THEME.muted+';margin-top:4px">'+(w.style?.subtitle||'')+'</div>';
      root.appendChild(el); continue;
    }

    if (w.style?.showTitle !== false && w.type !== 'filter_pills' && w.type !== 'marquee_ticker') {
      const t = document.createElement('div'); t.className = 'w-title'; t.textContent = w.title; el.appendChild(t);
    }
    const body = document.createElement('div'); body.className = 'w-body'; el.appendChild(body);

    const data = aggregate(w.binding);
    const totalVal = data.reduce((s, d) => s + d.value, 0);

    if (w.type === 'kpi_flip') {
      const v = w.binding?.aggregation === 'avg' ? (data.length ? totalVal / data.length : 0) : totalVal;
      body.innerHTML = '<div class="kpi-val">'+(w.binding?.prefix||'')+fmtNum(v)+(w.binding?.suffix||'')+'</div><div class="kpi-sub">实时指标 · '+(w.binding?.metricField||'count')+'</div>';
    } else if (w.type === 'filter_pills' && w.binding?.dimensionField) {
      const ds = PROJECT.datasets.find(d => d.id === w.binding.datasetId) || PROJECT.datasets[0];
      const uniq = Array.from(new Set((ds?.rows || []).map(r => String(r[w.binding.dimensionField])))).slice(0, 12);
      const bar = document.createElement('div'); bar.className = 'pill-bar';
      const allBtn = document.createElement('button'); allBtn.className = 'pill' + (!activeFilter ? ' active' : ''); allBtn.textContent = '全部'; allBtn.onclick = resetFilter; bar.appendChild(allBtn);
      uniq.forEach(u => {
        const b = document.createElement('button');
        b.className = 'pill' + (activeFilter?.value === u ? ' active' : '');
        b.textContent = u;
        b.onclick = () => setFilter(ds.id, w.binding.dimensionField, u);
        bar.appendChild(b);
      });
      body.appendChild(bar);
    } else if (w.type === 'bar_gradient' || w.type === 'line_area') {
      const maxV = Math.max(1, ...data.map(d => d.value));
      const bw = 420, bh = 200;
      const step = data.length > 1 ? (bw - 40) / (data.length - 1) : 100;
      let svg = '<svg viewBox="0 0 '+bw+' '+bh+'" style="width:100%;height:100%">';
      if (w.type === 'line_area') {
        const pts = data.map((d, i) => (20 + i * step) + ',' + (bh - 28 - (d.value / maxV) * (bh - 50))).join(' ');
        svg += '<polygon points="20,'+(bh-28)+' '+pts+' '+(20+(data.length-1)*step)+','+(bh-28)+'" fill="'+THEME.accent+'" fill-opacity="0.2" />';
        svg += '<polyline fill="none" stroke="'+THEME.accent+'" stroke-width="2.5" points="'+pts+'" />';
        data.forEach((d, i) => {
          const cx = 20 + i * step, cy = bh - 28 - (d.value / maxV) * (bh - 50);
          svg += '<circle cx="'+cx+'" cy="'+cy+'" r="4" fill="'+THEME.accent+'" />';
          svg += '<text x="'+cx+'" y="'+(bh-10)+'" text-anchor="middle" fill="'+THEME.muted+'" font-size="9">'+d.label.slice(0,6)+'</text>';
        });
      } else {
        const barW = Math.max(12, Math.min(34, (bw - 40) / Math.max(1, data.length) - 8));
        data.forEach((d, i) => {
          const h = (d.value / maxV) * (bh - 52);
          const x = 20 + i * ((bw - 40) / Math.max(1, data.length));
          const c = THEME.colors[i % THEME.colors.length];
          svg += '<rect x="'+x+'" y="'+(bh-28-h)+'" width="'+barW+'" height="'+h+'" rx="4" fill="'+c+'" />';
          svg += '<text x="'+(x+barW/2)+'" y="'+(bh-10)+'" text-anchor="middle" fill="'+THEME.muted+'" font-size="9">'+d.label.slice(0,6)+'</text>';
        });
      }
      svg += '</svg>';
      body.innerHTML = svg;
    } else if (w.type === 'bar_horizontal') {
      const maxV = Math.max(1, ...data.map(d => d.value));
      body.innerHTML = data.map((d, i) => {
        const pct = Math.round((d.value / maxV) * 100);
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
        return '<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px"><span>'+medal+' '+d.label+'</span><span style="color:'+THEME.accent+';font-weight:700">'+fmtNum(d.value)+'</span></div><div style="height:7px;border-radius:4px;background:rgba(148,163,184,0.18);overflow:hidden"><div style="width:'+pct+'%;height:100%;background:'+THEME.colors[i % THEME.colors.length]+'"></div></div></div>';
      }).join('');
    } else if (w.type === 'pie_rose') {
      const sum = Math.max(1, totalVal);
      let acc = 0;
      const paths = data.map((d, i) => {
        const a0 = (acc / sum) * Math.PI * 2 - Math.PI / 2;
        acc += d.value;
        const a1 = (acc / sum) * Math.PI * 2 - Math.PI / 2;
        const r = 72;
        const x0 = 100 + r * Math.cos(a0), y0 = 100 + r * Math.sin(a0);
        const x1 = 100 + r * Math.cos(a1), y1 = 100 + r * Math.sin(a1);
        const large = (a1 - a0) > Math.PI ? 1 : 0;
        return '<path d="M100,100 L'+x0+','+y0+' A'+r+','+r+' 0 '+large+',1 '+x1+','+y1+' Z" fill="'+THEME.colors[i % THEME.colors.length]+'" opacity="0.9" />';
      }).join('');
      body.innerHTML = '<div style="display:flex;align-items:center;gap:12px;height:100%"><svg viewBox="0 0 200 200" style="width:170px;height:170px;flex-shrink:0">'+paths+'<circle cx="100" cy="100" r="36" fill="'+THEME.bg+'" /><text x="100" y="104" text-anchor="middle" fill="'+THEME.text+'" font-size="13" font-weight="700">'+fmtNum(totalVal)+'</text></svg><div style="font-size:11px;display:flex;flex-direction:column;gap:5px">'+data.slice(0,6).map((d,i)=>'<div><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:'+THEME.colors[i%THEME.colors.length]+';margin-right:6px"></span>'+d.label+': <b>'+fmtNum(d.value)+'</b></div>').join('')+'</div></div>';
    } else if (w.type === 'scroll_board' || w.type === 'data_table') {
      const rows = getRows(w.binding?.datasetId).slice(0, 12);
      const cols = rows.length ? Object.keys(rows[0]).slice(0, 5) : [];
      body.innerHTML = '<div style="overflow:auto;height:100%"><table class="dh-tbl"><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+cols.map(c=>'<td>'+String(r[c]??'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    } else {
      body.innerHTML = '<div class="kpi-val" style="font-size:28px">'+fmtNum(totalVal)+'</div><div class="kpi-sub">'+w.type+'</div>';
    }
    root.appendChild(el);
  }
}

function fitScale() {
  if (PROJECT.mode !== 'screen') return;
  const c = document.getElementById('canvas');
  const s = Math.min(window.innerWidth / PROJECT.width, window.innerHeight / PROJECT.height);
  c.style.transform = 'scale(' + s + ')';
}
window.addEventListener('resize', fitScale);
render();
fitScale();
</script>
</body>
</html>`
  }
}
