import type { AppLocale } from '@shared/types'

const DICT: Record<AppLocale, Record<string, string>> = {
  'zh-CN': {
    connection: '新建连接',
    newQuery: '新建查询',
    newTable: '新建表',
    opsMonitor: '运维监控',
    analytics: '图表分析',
    featureHub: '百宝箱',
    schemaDiff: '结构对比',
    erDiagram: 'ER 关系图',
    aiAssistant: 'AI 助手',
    settings: '设置',
    lockedTitle: 'DataHarbor 已锁定',
    unlock: '解锁工作台'
  },
  'en-US': {
    connection: 'Connection',
    newQuery: 'New Query',
    newTable: 'New Table',
    opsMonitor: 'Ops Monitor',
    analytics: 'Analytics',
    featureHub: 'Feature Hub',
    schemaDiff: 'Schema Diff',
    erDiagram: 'ER Diagram',
    aiAssistant: 'AI Assistant',
    settings: 'Settings',
    lockedTitle: 'DataHarbor Locked',
    unlock: 'Unlock Workbench'
  },
  'ja-JP': {
    connection: '新規接続',
    newQuery: '新規クエリ',
    newTable: '新規テーブル',
    opsMonitor: '運用監視',
    analytics: '分析・グラフ',
    featureHub: 'ツールハブ',
    schemaDiff: 'スキーマ比較',
    erDiagram: 'ER 図',
    aiAssistant: 'AI アシスタント',
    settings: '設定',
    lockedTitle: 'DataHarbor ロック中',
    unlock: 'ロック解除'
  }
}

export function t(locale: AppLocale | undefined, key: string): string {
  const loc = locale && DICT[locale] ? locale : 'en-US'
  return DICT[loc][key] ?? DICT['en-US'][key] ?? key
}
