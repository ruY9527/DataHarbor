import type { CanvasDataset, CanvasThemeId } from '@shared/canvas-types'
import type { SqlValue } from '@shared/types'

export interface CanvasThemeSpec {
  id: CanvasThemeId
  name: string
  badge: string
  bg: string
  bgImage: string
  cardBg: string
  border: string
  text: string
  muted: string
  accent: string
  accentSecondary: string
  colors: string[]
  isLight: boolean
}

export const CANVAS_THEMES: Record<CanvasThemeId, CanvasThemeSpec> = {
  'cyber-command': {
    id: 'cyber-command',
    name: '深空赛博蓝',
    badge: '大屏首选',
    bg: '#030b1c',
    bgImage:
      'radial-gradient(circle at 20% 20%, rgba(14,165,233,0.18), transparent 45%), radial-gradient(circle at 80% 80%, rgba(99,102,241,0.16), transparent 45%), linear-gradient(rgba(56,189,248,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.045) 1px, transparent 1px)',
    cardBg: 'rgba(8, 23, 52, 0.80)',
    border: 'rgba(56, 189, 248, 0.35)',
    text: '#f0f9ff',
    muted: '#7dd3fc',
    accent: '#38bdf8',
    accentSecondary: '#818cf8',
    colors: ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#22d3ee', '#fb7185'],
    isLight: false
  },
  'neon-pulse': {
    id: 'neon-pulse',
    name: '暗夜霓虹紫',
    badge: '大促作战',
    bg: '#0b041a',
    bgImage:
      'radial-gradient(circle at 15% 15%, rgba(217,70,239,0.22), transparent 42%), radial-gradient(circle at 85% 80%, rgba(34,211,238,0.18), transparent 45%)',
    cardBg: 'rgba(24, 10, 48, 0.80)',
    border: 'rgba(217, 70, 239, 0.40)',
    text: '#fdf4ff',
    muted: '#e879f9',
    accent: '#e879f9',
    accentSecondary: '#22d3ee',
    colors: ['#e879f9', '#22d3ee', '#f43f5e', '#facc15', '#a855f7', '#2dd4bf', '#fb923c', '#38bdf8'],
    isLight: false
  },
  'gov-gold': {
    id: 'gov-gold',
    name: '政务蓝金',
    badge: '政企汇报',
    bg: '#07152e',
    bgImage:
      'radial-gradient(circle at 50% 0%, rgba(245,158,11,0.18), transparent 52%), linear-gradient(180deg, #07152e 0%, #0a1f44 100%)',
    cardBg: 'rgba(12, 31, 68, 0.84)',
    border: 'rgba(245, 158, 11, 0.42)',
    text: '#fefce8',
    muted: '#fcd34d',
    accent: '#f59e0b',
    accentSecondary: '#38bdf8',
    colors: ['#f59e0b', '#38bdf8', '#10b981', '#ef4444', '#fb923c', '#60a5fa', '#eab308', '#34d399'],
    isLight: false
  },
  'bloomberg-dark': {
    id: 'bloomberg-dark',
    name: '金融终端黑',
    badge: '交易风控',
    bg: '#09090b',
    bgImage: 'linear-gradient(180deg, #09090b 0%, #111115 100%)',
    cardBg: 'rgba(24, 24, 27, 0.92)',
    border: 'rgba(249, 115, 22, 0.38)',
    text: '#fafafa',
    muted: '#a1a1aa',
    accent: '#f97316',
    accentSecondary: '#22c55e',
    colors: ['#f97316', '#22c55e', '#3b82f6', '#eab308', '#ef4444', '#06b6d4', '#a855f7', '#14b8a6'],
    isLight: false
  },
  'executive-light': {
    id: 'executive-light',
    name: '极简商务白',
    badge: 'PPT / PDF',
    bg: '#f8fafc',
    bgImage: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
    cardBg: '#ffffff',
    border: '#e2e8f0',
    text: '#0f172a',
    muted: '#64748b',
    accent: '#2563eb',
    accentSecondary: '#0ea5e9',
    colors: ['#2563eb', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'],
    isLight: true
  },
  'modern-editorial': {
    id: 'modern-editorial',
    name: '清新莫兰迪',
    badge: '杂志周报',
    bg: '#faf8f5',
    bgImage: 'linear-gradient(180deg, #faf8f5 0%, #f3efe8 100%)',
    cardBg: '#ffffff',
    border: '#e7e2d8',
    text: '#1c1917',
    muted: '#78716c',
    accent: '#0d9488',
    accentSecondary: '#d97706',
    colors: ['#0d9488', '#d97706', '#4f46e5', '#e11d48', '#059669', '#7c3aed', '#0284c7', '#ca8a04'],
    isLight: true
  }
}

export const CANVAS_THEME_LIST: CanvasThemeSpec[] = Object.values(CANVAS_THEMES)

/** Auto-classify dataset columns into dimension / metric / date for zero-code drag pills */
export function buildDatasetFromRows(
  name: string,
  rows: Record<string, SqlValue>[],
  meta?: { sourceSql?: string; connectionId?: string; database?: string }
): CanvasDataset {
  const sample = rows.slice(0, 40)
  const colNames = rows.length > 0 ? Object.keys(rows[0]) : []
  const columns = colNames.map((colName) => {
    const vals = sample.map((r) => r[colName]).filter((v) => v !== null && v !== undefined && v !== '')
    const numCount = vals.filter((v) => typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()))).length
    const dateCount = vals.filter((v) => typeof v === 'string' && /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?/.test(v.trim())).length
    const isIdCol = /(^id$|_id$|^code$|^no$)/i.test(colName)
    let kind: 'dimension' | 'metric' | 'date' = 'dimension'
    if (vals.length > 0 && dateCount / vals.length >= 0.7) kind = 'date'
    else if (vals.length > 0 && numCount / vals.length >= 0.8 && !isIdCol) kind = 'metric'
    return { name: colName, kind }
  })
  return {
    id: `ds-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    columns,
    rows,
    sourceSql: meta?.sourceSql,
    connectionId: meta?.connectionId,
    database: meta?.database,
    updatedAt: Date.now()
  }
}
