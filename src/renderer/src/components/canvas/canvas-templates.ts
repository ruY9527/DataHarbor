import type { CanvasDataset, CanvasProject, CanvasThemeId } from '@shared/canvas-types'
import { buildDatasetFromRows } from './canvas-themes'

const ECOM_DATASET: CanvasDataset = buildDatasetFromRows('电商实时大促数据', [
  { date: '2026-01', region: '华东', channel: '直播电商', category: '智能数码', gmv: 428500, orders: 1420, conversion: 4.8 },
  { date: '2026-02', region: '华南', channel: '小程序', category: '美妆个护', gmv: 362000, orders: 1680, conversion: 5.2 },
  { date: '2026-03', region: '华北', channel: 'App主站', category: '家居生活', gmv: 519200, orders: 1930, conversion: 4.5 },
  { date: '2026-04', region: '西南', channel: '直播电商', category: '服饰鞋包', gmv: 294800, orders: 1310, conversion: 6.1 },
  { date: '2026-05', region: '华东', channel: 'App主站', category: '智能数码', gmv: 642000, orders: 2210, conversion: 5.4 },
  { date: '2026-06', region: '华南', channel: '直播电商', category: '食品生鲜', gmv: 589000, orders: 2890, conversion: 6.8 },
  { date: '2026-07', region: '华中', channel: '小程序', category: '母婴玩具', gmv: 318000, orders: 1180, conversion: 4.3 },
  { date: '2026-08', region: '华北', channel: 'App主站', category: '运动户外', gmv: 472000, orders: 1640, conversion: 5.0 },
  { date: '2026-09', region: '华东', channel: '直播电商', category: '智能数码', gmv: 718000, orders: 2540, conversion: 5.9 },
  { date: '2026-10', region: '西北', channel: '小程序', category: '家居生活', gmv: 246000, orders: 890, conversion: 3.9 },
  { date: '2026-11', region: '华东', channel: '直播电商', category: '智能数码', gmv: 985000, orders: 3680, conversion: 7.4 },
  { date: '2026-12', region: '华南', channel: 'App主站', category: '美妆个护', gmv: 864000, orders: 3120, conversion: 6.5 }
])

const SAAS_DATASET: CanvasDataset = buildDatasetFromRows('SaaS 经营月报数据', [
  { month: '2026-01', tier: 'Enterprise', mrr: 185000, active_users: 4200, churn_rate: 1.2 },
  { month: '2026-02', tier: 'Pro', mrr: 142000, active_users: 8900, churn_rate: 2.1 },
  { month: '2026-03', tier: 'Enterprise', mrr: 218000, active_users: 4850, churn_rate: 1.0 },
  { month: '2026-04', tier: 'Starter', mrr: 68000, active_users: 15200, churn_rate: 3.4 },
  { month: '2026-05', tier: 'Pro', mrr: 164000, active_users: 9800, churn_rate: 1.9 },
  { month: '2026-06', tier: 'Enterprise', mrr: 256000, active_users: 5600, churn_rate: 0.9 }
])

export interface CanvasTemplateItem {
  id: string
  name: string
  category: '大屏' | '报表'
  description: string
  themeId: CanvasThemeId
  build: () => CanvasProject
}

export function buildAutoDashboardFromDataset(
  dataset: CanvasDataset,
  options?: { title?: string; mode?: 'screen' | 'report'; themeId?: CanvasThemeId }
): CanvasProject {
  const mode = options?.mode ?? 'screen'
  const themeId = options?.themeId ?? (mode === 'report' ? 'executive-light' : 'cyber-command')
  const width = mode === 'report' ? 1200 : 1920
  const height = mode === 'report' ? 1560 : 1080
  const borderStyle = mode === 'report' ? 'card' : themeId === 'gov-gold' ? 'gold-frame' : 'tech-corners'

  const metrics = dataset.columns.filter((c) => c.kind === 'metric').map((c) => c.name)
  const dates = dataset.columns.filter((c) => c.kind === 'date').map((c) => c.name)
  const dims = dataset.columns.filter((c) => c.kind === 'dimension').map((c) => c.name)

  const m1 = metrics[0] || dataset.columns[1]?.name || dataset.columns[0]?.name || 'value'
  const m2 = metrics[1] || m1
  const d1 = dims[0] || dates[0] || dataset.columns[0]?.name || 'category'
  const t1 = dates[0] || dims[1] || d1

  const kpiW = Math.floor((width - 48 - 48) / 4)
  const col3 = Math.floor((width - 48 - 32) / 3)
  const now = Date.now()

  return {
    id: `canvas-${now.toString(36)}`,
    name: options?.title || `${dataset.name} · 可视化大屏`,
    mode,
    themeId,
    width,
    height,
    refreshIntervalSec: 0,
    datasets: [dataset],
    createdAt: now,
    updatedAt: now,
    widgets: [
      {
        id: 'w-banner',
        type: 'title_banner',
        title: options?.title || `${dataset.name} 指挥中心`,
        x: 24,
        y: 16,
        w: width - 48,
        h: 78,
        zIndex: 1,
        style: { borderStyle: 'none', titleAlign: 'center', subtitle: `实时洞察 · 共 ${dataset.rows.length} 条数据记录` }
      },
      {
        id: 'w-kpi-1',
        type: 'kpi_flip',
        title: `${m1} 总计`,
        x: 24,
        y: 108,
        w: kpiW,
        h: 128,
        zIndex: 2,
        binding: { datasetId: dataset.id, metricField: m1, dimensionField: t1, aggregation: 'sum' },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-kpi-2',
        type: 'kpi_flip',
        title: `${m2} 均值`,
        x: 24 + (kpiW + 16),
        y: 108,
        w: kpiW,
        h: 128,
        zIndex: 2,
        binding: { datasetId: dataset.id, metricField: m2, dimensionField: t1, aggregation: 'avg' },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-kpi-3',
        type: 'kpi_flip',
        title: `${m1} 单项峰值`,
        x: 24 + (kpiW + 16) * 2,
        y: 108,
        w: kpiW,
        h: 128,
        zIndex: 2,
        binding: { datasetId: dataset.id, metricField: m1, dimensionField: d1, aggregation: 'max' },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-kpi-4',
        type: 'clock_countdown',
        title: '系统实时时钟',
        x: 24 + (kpiW + 16) * 3,
        y: 108,
        w: kpiW,
        h: 128,
        zIndex: 2,
        style: { borderStyle, showTitle: true }
      },
      {
        id: 'w-filter',
        type: 'filter_pills',
        title: `按 ${d1} 联动筛选`,
        x: 24,
        y: 250,
        w: width - 48,
        h: 52,
        zIndex: 3,
        binding: { datasetId: dataset.id, dimensionField: d1, aggregation: 'count', topN: 10 },
        style: { borderStyle: 'glass', showTitle: false }
      },
      {
        id: 'w-line',
        type: 'line_area',
        title: `${t1} × ${m1} 趋势走势`,
        x: 24,
        y: 316,
        w: col3 + 70,
        h: 350,
        zIndex: 4,
        binding: { datasetId: dataset.id, dimensionField: t1, metricField: m1, aggregation: 'sum', topN: 16 },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-pie',
        type: 'pie_rose',
        title: `${d1} 占比结构`,
        x: 24 + col3 + 86,
        y: 316,
        w: col3 - 35,
        h: 350,
        zIndex: 4,
        binding: { datasetId: dataset.id, dimensionField: d1, metricField: m1, aggregation: 'sum', topN: 8, sortOrder: 'desc' },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-top',
        type: 'bar_horizontal',
        title: `${d1} Top 排行榜`,
        x: 24 + (col3 + 16) * 2 + 35,
        y: 316,
        w: col3 - 35,
        h: 350,
        zIndex: 4,
        binding: { datasetId: dataset.id, dimensionField: d1, metricField: m2, aggregation: 'sum', topN: 7, sortOrder: 'desc' },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-bar',
        type: 'bar_gradient',
        title: `${d1} 柱状对比`,
        x: 24,
        y: 682,
        w: Math.floor((width - 80) * 0.36),
        h: 368,
        zIndex: 5,
        binding: { datasetId: dataset.id, dimensionField: d1, metricField: m1, aggregation: 'sum', topN: 10 },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-gauge',
        type: 'liquid_fill',
        title: '核心目标达成水位',
        x: 24 + Math.floor((width - 80) * 0.36) + 16,
        y: 682,
        w: Math.floor((width - 80) * 0.22),
        h: 368,
        zIndex: 5,
        binding: { datasetId: dataset.id, metricField: m1, aggregation: 'sum' },
        style: { borderStyle, showTitle: true, animate: true }
      },
      {
        id: 'w-table',
        type: mode === 'report' ? 'data_table' : 'scroll_board',
        title: `${dataset.name} 实时滚动明细`,
        x: 24 + Math.floor((width - 80) * 0.58) + 32,
        y: 682,
        w: width - (24 + Math.floor((width - 80) * 0.58) + 32) - 24,
        h: 368,
        zIndex: 5,
        binding: { datasetId: dataset.id, dimensionField: d1, metricField: m1, aggregation: 'raw', topN: 20 },
        style: { borderStyle, showTitle: true, scrollSpeedSec: 16 }
      }
    ]
  }
}

export const CANVAS_TEMPLATES: CanvasTemplateItem[] = [
  {
    id: 'tpl-ecom-cyber',
    name: '电商大促实时作战大屏',
    category: '大屏',
    description: '1920×1080 深空赛博蓝 · KPI 翻牌 + 联动筛选 + 趋势 + 玫瑰图 + 飞线地图 + 滚动榜',
    themeId: 'cyber-command',
    build: () => {
      const p = buildAutoDashboardFromDataset(ECOM_DATASET, {
        title: '2026 电商大促实时指挥中心',
        mode: 'screen',
        themeId: 'cyber-command'
      })
      const gauge = p.widgets.find((w) => w.id === 'w-gauge')
      if (gauge) {
        gauge.type = 'geo_map'
        gauge.title = '全国区域订单态势地图'
      }
      return p
    }
  },
  {
    id: 'tpl-neon-growth',
    name: '暗夜霓虹用户增长作战屏',
    category: '大屏',
    description: '1920×1080 暗夜霓虹紫 · 转化漏斗 + 雷达图 + 霓虹柱图',
    themeId: 'neon-pulse',
    build: () => {
      const p = buildAutoDashboardFromDataset(ECOM_DATASET, {
        title: '全渠道增长转化作战大屏',
        mode: 'screen',
        themeId: 'neon-pulse'
      })
      const pie = p.widgets.find((w) => w.id === 'w-pie')
      if (pie) {
        pie.type = 'funnel'
        pie.title = '渠道转化漏斗'
      }
      return p
    }
  },
  {
    id: 'tpl-gov-gold',
    name: '政企蓝金经营态势总览',
    category: '大屏',
    description: '1920×1080 政务蓝金 · 沉稳大气、适合领导视察与大屏汇报',
    themeId: 'gov-gold',
    build: () =>
      buildAutoDashboardFromDataset(ECOM_DATASET, {
        title: '集团数字经营态势感知总览',
        mode: 'screen',
        themeId: 'gov-gold'
      })
  },
  {
    id: 'tpl-saas-report',
    name: '高管经营分析月报（A4 商务白）',
    category: '报表',
    description: '极简商务白 · 适合导出 PDF / 高清长图直接发管理层',
    themeId: 'executive-light',
    build: () =>
      buildAutoDashboardFromDataset(SAAS_DATASET, {
        title: 'SaaS 业务季度经营复盘报告',
        mode: 'report',
        themeId: 'executive-light'
      })
  },
  {
    id: 'tpl-editorial-weekly',
    name: '莫兰迪现代杂志风数据周报',
    category: '报表',
    description: '清新莫兰迪 · 舒适留白 + 富文本结论卡 + 明细报表',
    themeId: 'modern-editorial',
    build: () => {
      const p = buildAutoDashboardFromDataset(SAAS_DATASET, {
        title: '每周核心增长与留存洞察',
        mode: 'report',
        themeId: 'modern-editorial'
      })
      const gauge = p.widgets.find((w) => w.id === 'w-gauge')
      if (gauge) {
        gauge.type = 'rich_text'
        gauge.title = '管理层核心结论'
        gauge.style.textContent =
          '本期总营收 MRR 达 {{sum(mrr)}} 元，活跃用户均值 {{avg(active_users)}}，核心大客户留存表现稳健。建议下周重点倾斜 Enterprise 渠道投放。'
      }
      return p
    }
  },
  {
    id: 'tpl-bloomberg-fin',
    name: '金融风控实时终端监控屏',
    category: '大屏',
    description: '金融终端黑 · 高对比度橙绿配色 + 仪表盘 + 跑马灯',
    themeId: 'bloomberg-dark',
    build: () => {
      const p = buildAutoDashboardFromDataset(ECOM_DATASET, {
        title: '实时交易风控与流动性监控终端',
        mode: 'screen',
        themeId: 'bloomberg-dark'
      })
      const gauge = p.widgets.find((w) => w.id === 'w-gauge')
      if (gauge) {
        gauge.type = 'gauge'
        gauge.title = '风控健康度仪表盘'
      }
      return p
    }
  },
  {
    id: 'tpl-smart-campus',
    name: '智慧园区 IoT 能耗与安防大屏',
    category: '大屏',
    description: '深空赛博蓝 · 设备在线率水球 + 日历热力 + 实时告警滚动',
    themeId: 'cyber-command',
    build: () => {
      const ds = buildDatasetFromRows('智慧园区能耗监测', [
        { zone: 'A栋研发中心', power_kwh: 1420, alerts: 2, temp: 23.4 },
        { zone: 'B栋数据机房', power_kwh: 3860, alerts: 5, temp: 19.8 },
        { zone: 'C栋综合楼', power_kwh: 980, alerts: 1, temp: 24.1 },
        { zone: '地下新能源车库', power_kwh: 2150, alerts: 3, temp: 21.0 },
        { zone: '屋顶光伏阵列', power_kwh: 1680, alerts: 0, temp: 28.5 }
      ])
      const p = buildAutoDashboardFromDataset(ds, { title: '智慧园区 IoT 碳排与安防指挥中心', mode: 'screen', themeId: 'cyber-command' })
      const bar = p.widgets.find((w) => w.id === 'w-bar')
      if (bar) bar.type = 'calendar_heat'
      return p
    }
  },
  {
    id: 'tpl-manufacturing-oee',
    name: '智能制造产线 OEE 效率大屏',
    category: '大屏',
    description: '政务蓝金 · 产线目标子弹图 + 甘特排期 + 异常良率追踪',
    themeId: 'gov-gold',
    build: () => {
      const ds = buildDatasetFromRows('产线OEE数据', [
        { line: 'SMT-01线', output: 18500, yield_pct: 99.2, oee: 88.5 },
        { line: 'SMT-02线', output: 16200, yield_pct: 98.4, oee: 84.1 },
        { line: '总装-A线', output: 12400, yield_pct: 99.6, oee: 91.3 },
        { line: '测试-B线', output: 11800, yield_pct: 97.8, oee: 79.6 }
      ])
      const p = buildAutoDashboardFromDataset(ds, { title: '智能工厂产线 OEE 实时监测大屏', mode: 'screen', themeId: 'gov-gold' })
      const pie = p.widgets.find((w) => w.id === 'w-pie')
      if (pie) pie.type = 'bullet'
      const top = p.widgets.find((w) => w.id === 'w-top')
      if (top) top.type = 'gantt'
      return p
    }
  },
  {
    id: 'tpl-finance-waterfall',
    name: '财务利润拆解瀑布月报（A4）',
    category: '报表',
    description: '极简商务白 · 财务瀑布图 + 矩形树图 + 签审栏 + 水印',
    themeId: 'executive-light',
    build: () => {
      const ds = buildDatasetFromRows('季度损益拆解', [
        { item: '主营营收', amount: 8500000 },
        { item: '增值服务', amount: 1800000 },
        { item: '云基础设施成本', amount: -2100000 },
        { item: '研发费用', amount: -2900000 },
        { item: '市场投放', amount: -1450000 },
        { item: '净利润', amount: 3850000 }
      ])
      const p = buildAutoDashboardFromDataset(ds, { title: '2026 Q1 财务营收与利润拆解报告', mode: 'report', themeId: 'executive-light' })
      p.watermarkText = '内部财务机密 · 禁止外传'
      const line = p.widgets.find((w) => w.id === 'w-line')
      if (line) {
        line.type = 'waterfall'
        line.title = '利润结构瀑布桥图'
      }
      const pie = p.widgets.find((w) => w.id === 'w-pie')
      if (pie) pie.type = 'treemap'
      return p
    }
  },
  {
    id: 'tpl-devops-dora',
    name: '研发效能 DORA 指标监控屏',
    category: '大屏',
    description: '金融终端黑 · 部署频次双轴图 + 词云 + 变更失败率仪表盘',
    themeId: 'bloomberg-dark',
    build: () => {
      const ds = buildDatasetFromRows('研发效能DORA', [
        { squad: '核心交易组', deploys: 48, mttr_min: 14, lead_hours: 6.2 },
        { squad: '数据平台组', deploys: 36, mttr_min: 22, lead_hours: 9.5 },
        { squad: '移动端组', deploys: 29, mttr_min: 18, lead_hours: 11.0 },
        { squad: 'AI算法组', deploys: 54, mttr_min: 11, lead_hours: 4.8 }
      ])
      const p = buildAutoDashboardFromDataset(ds, { title: '研发效能 DORA 四大核心指标看板', mode: 'screen', themeId: 'bloomberg-dark' })
      const line = p.widgets.find((w) => w.id === 'w-line')
      if (line) line.type = 'combo_dual'
      const bar = p.widgets.find((w) => w.id === 'w-bar')
      if (bar) bar.type = 'word_cloud'
      return p
    }
  }
]
