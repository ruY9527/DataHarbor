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

export type CanvasAggregation = 'sum' | 'avg' | 'count' | 'max' | 'min' | 'raw'

export interface CanvasDataset {
  id: string
  name: string
  columns: { name: string; kind: 'dimension' | 'metric' | 'date' }[]
  rows: Record<string, SqlValue>[]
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
  topN?: number
  sortOrder?: 'desc' | 'asc' | 'none'
  prefix?: string
  suffix?: string
  targetValue?: number
}

export interface CanvasWidgetStyle {
  borderStyle?: 'none' | 'glass' | 'tech-corners' | 'neon-glow' | 'gold-frame' | 'card'
  accentColor?: string
  titleAlign?: 'left' | 'center'
  showTitle?: boolean
  showLegend?: boolean
  animate?: boolean
  fontSize?: number
  textContent?: string
  subtitle?: string
  scrollSpeedSec?: number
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
  locked?: boolean
  hidden?: boolean
  binding?: CanvasDataBinding
  style: CanvasWidgetStyle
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
  createdAt: number
  updatedAt: number
}
