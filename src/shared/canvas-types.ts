import type { SqlValue } from './types'

export type CanvasMode = 'screen' | 'report'

export type CanvasThemeId =
  | 'cyber-command'
  | 'neon-pulse'
  | 'gov-gold'
  | 'bloomberg-dark'
  | 'executive-light'
  | 'modern-editorial'

export type CanvasWidgetType =
  | 'title_banner'
  | 'kpi_flip'
  | 'liquid_fill'
  | 'gauge'
  | 'radial_rings'
  | 'clock_countdown'
  | 'line_area'
  | 'bar_gradient'
  | 'bar_horizontal'
  | 'pie_rose'
  | 'funnel'
  | 'radar'
  | 'scatter'
  | 'geo_map'
  | 'scroll_board'
  | 'data_table'
  | 'marquee_ticker'
  | 'filter_pills'
  | 'rich_text'
  | 'decor_border'
  // Pro v2 Widgets (C009, C031-C040, C064-C065, C078)
  | 'combo_dual'
  | 'waterfall'
  | 'sankey'
  | 'word_cloud'
  | 'treemap'
  | 'stacked_bar'
  | 'gantt'
  | 'bullet'
  | 'calendar_heat'
  | 'sign_off'
  | 'qr_badge'
  | 'metric_switcher'
  | 'date_range_filter'

export type CanvasAggregation = 'sum' | 'avg' | 'count' | 'max' | 'min' | 'raw'
export type CanvasQuickCalc = 'none' | 'running_total' | 'pct_total' | 'mom_pct'
export type CanvasDateGranularity = 'raw' | 'year' | 'quarter' | 'month' | 'day'
export type CanvasUnitScale = 'raw' | 'auto' | 'wan' | 'yi'

export interface CanvasCalculatedField {
  name: string
  formula: string // e.g. "gmv / orders" or "(revenue - cost) / revenue"
}

export interface CanvasFilterRule {
  field: string
  op: 'eq' | 'neq' | 'gt' | 'lt' | 'contains' | 'not_null'
  value?: string
}

export interface CanvasConditionalRule {
  field: string
  op: 'gt' | 'lt' | 'eq' | 'contains'
  threshold: string
  color: string
}

export interface CanvasDataset {
  id: string
  name: string
  columns: { name: string; label?: string; kind: 'dimension' | 'metric' | 'date' }[]
  rows: Record<string, SqlValue>[]
  calculatedFields?: CanvasCalculatedField[]
  filterRules?: CanvasFilterRule[]
  sourceSql?: string
  connectionId?: string
  database?: string
  updatedAt: number
}

export interface CanvasDataBinding {
  datasetId: string
  dimensionField?: string
  metricField?: string
  secondaryMetricField?: string
  aggregation: CanvasAggregation
  quickCalc?: CanvasQuickCalc
  dateGranularity?: CanvasDateGranularity
  unitScale?: CanvasUnitScale
  topN?: number
  sortOrder?: 'desc' | 'asc' | 'none'
  prefix?: string
  suffix?: string
  targetValue?: number
  referenceLine?: number
  alertThreshold?: number
  linkTargets?: string[] // C062: optional whitelist of widget IDs to cross-filter
}

export interface CanvasWidgetStyle {
  borderStyle?: 'none' | 'glass' | 'tech-corners' | 'neon-glow' | 'gold-frame' | 'card'
  accentColor?: string
  titleAlign?: 'left' | 'center'
  showTitle?: boolean
  showLegend?: boolean
  showDataLabels?: boolean
  showDataBars?: boolean
  showTotalRow?: boolean
  showSparkline?: boolean
  showAnomalyMarkers?: boolean
  animate?: boolean
  fontSize?: number
  rotation?: number
  textContent?: string
  subtitle?: string
  scrollSpeedSec?: number
  qrUrl?: string
  conditionalRules?: CanvasConditionalRule[]
}

export interface CanvasWidget {
  id: string
  type: CanvasWidgetType
  title: string
  x: number
  y: number
  w: number
  h: number
  zIndex: number
  groupId?: string
  locked?: boolean
  hidden?: boolean
  binding?: CanvasDataBinding
  style: CanvasWidgetStyle
}

export interface CanvasPage {
  id: string
  name: string
  widgets: CanvasWidget[]
}

export interface CanvasAnnotation {
  id: string
  widgetId?: string
  author: string
  text: string
  resolved?: boolean
  createdAt: number
}

export interface CanvasProject {
  id: string
  name: string
  mode: CanvasMode
  themeId: CanvasThemeId
  width: number
  height: number
  refreshIntervalSec: number
  datasets: CanvasDataset[]
  widgets: CanvasWidget[]
  /** C001: Multi-page report/screen support */
  pages?: CanvasPage[]
  /** C002/C003/C004/C041/C047/C050/C087 */
  headerText?: string
  footerText?: string
  watermarkText?: string
  showPageBreaks?: boolean
  bgEffect?: 'none' | 'particles' | 'grid3d' | 'aurora'
  autoRotateSec?: number
  snapStep?: number
  maskPiiOnExport?: boolean
  presenterNotes?: string
  annotations?: CanvasAnnotation[]
  createdAt: number
  updatedAt: number
}
