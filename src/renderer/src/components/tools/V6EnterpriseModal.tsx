import React, { useState } from 'react'
import {
  X,
  ArrowRightLeft,
  Bot,
  Flame,
  LayoutDashboard,
  GitBranch,
  FlaskConical,
  Radio,
  WifiOff,
  MapPin,
  Workflow,
  Play,
  Square
} from 'lucide-react'
import { useWorkbenchStore } from '../../stores/workbench'

type V6Tab =
  | 'xinchuang'
  | 'agent'
  | 'chaos'
  | 'lowcode'
  | 'lineage'
  | 'synth'
  | 'proxy'
  | 'offline'
  | 'gis'
  | 'ecosystem'

const TABS: { id: V6Tab; label: string; range: string; icon: React.ReactNode }[] = [
  { id: 'xinchuang', label: '信创迁移', range: 'V601–V610', icon: <ArrowRightLeft className="w-3.5 h-3.5" /> },
  { id: 'agent', label: '多 Agent 研报', range: 'V611–V620', icon: <Bot className="w-3.5 h-3.5" /> },
  { id: 'chaos', label: '混沌与容灾', range: 'V621–V630', icon: <Flame className="w-3.5 h-3.5" /> },
  { id: 'lowcode', label: '低代码 Admin', range: 'V631–V640', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
  { id: 'lineage', label: '血缘与契约', range: 'V641–V650', icon: <GitBranch className="w-3.5 h-3.5" /> },
  { id: 'synth', label: '合成数据工厂', range: 'V651–V660', icon: <FlaskConical className="w-3.5 h-3.5" /> },
  { id: 'proxy', label: 'SQL 抓包回放', range: 'V661–V670', icon: <Radio className="w-3.5 h-3.5" /> },
  { id: 'offline', label: '离线与 CRDT', range: 'V671–V680', icon: <WifiOff className="w-3.5 h-3.5" /> },
  { id: 'gis', label: 'GIS 空间地图', range: 'V681–V690', icon: <MapPin className="w-3.5 h-3.5" /> },
  { id: 'ecosystem', label: '工作流与生态', range: 'V691–V700', icon: <Workflow className="w-3.5 h-3.5" /> }
]

export const V6EnterpriseModal: React.FC = () => {
  const { modal, setModal } = useWorkbenchStore()
  const [tab, setTab] = useState<V6Tab>('xinchuang')
  const [output, setOutput] = useState<string>('')
  const [busy, setBusy] = useState(false)

  // Pillar 1 state
  const [srcDialect, setSrcDialect] = useState('oracle')
  const [tgtDialect, setTgtDialect] = useState('kingbase')
  const [xcSql, setXcSql] = useState(
    'CREATE TABLE users (\n  id NUMBER(19,0) PRIMARY KEY,\n  name VARCHAR2(128),\n  bio CLOB,\n  created_at DATE DEFAULT SYSDATE\n);'
  )
  const [smInput, setSmInput] = useState('sensitive-id-card-110101199001011234')

  // Pillar 2 state
  const [agentQuestion, setAgentQuestion] = useState('Analyze weekly revenue drop by region')
  const [agentSql, setAgentSql] = useState('SELECT region, SUM(amount) FROM orders WHERE status == \'paid\'')

  // Pillar 3 state
  const [chaosScenario, setChaosScenario] = useState<
    'load_ramp' | 'deadlock_abba' | 'repl_lag' | 'index_invalidation' | 'long_tx' | 'golden_5min'
  >('deadlock_abba')

  // Pillar 5 state
  const [lineageSql, setLineageSql] = useState(
    'CREATE VIEW v_daily_sales AS SELECT o.region AS region_name, SUM(o.amount) AS total_sales FROM raw_orders o;\nINSERT INTO dw_sales_summary (region_name, total_sales) SELECT region_name, total_sales FROM v_daily_sales;'
  )
  const [contractYaml, setContractYaml] = useState(
    'fields:\n  - name: id\n    type: bigint\n    required: true\n  - name: amount\n    type: numeric\n    required: true\n  - name: legacy_col\n    type: varchar\n    required: false'
  )

  // Pillar 6 state
  const [synthTemplate, setSynthTemplate] = useState<'ecommerce' | 'fintech' | 'iot' | 'adversarial'>('ecommerce')

  // Pillar 7 state
  const [proxyListenPort, setProxyListenPort] = useState(13306)
  const [proxyTargetHost, setProxyTargetHost] = useState('127.0.0.1')
  const [proxyTargetPort, setProxyTargetPort] = useState(3306)
  const [proxyRunning, setProxyRunning] = useState(false)

  // Pillar 8 state
  const [crdtType, setCrdtType] = useState<'lww_register' | 'pn_counter' | 'or_set'>('pn_counter')

  // Pillar 9 state
  const [gisFrom, setGisFrom] = useState<'WGS84' | 'GCJ02' | 'BD09'>('WGS84')
  const [gisTo, setGisTo] = useState<'WGS84' | 'GCJ02' | 'BD09' | 'EPSG3857'>('GCJ02')
  const [gisPoints] = useState([
    { lng: 116.397428, lat: 39.90923, ts: 1700000000000 },
    { lng: 116.405285, lat: 39.914989, ts: 1700000180000 },
    { lng: 116.40531, lat: 39.91501, ts: 1700000360000 },
    { lng: 116.418261, lat: 39.921984, ts: 1700000600000 }
  ])

  // Pillar 10 state
  const [ecoKind, setEcoKind] = useState<
    'plugin_scaffold' | 'cli_ci' | 'team_bundle' | 'e2e_sync' | 'deep_link' | 'event_hook'
  >('plugin_scaffold')

  if (modal !== 'v6Enterprise') return null

  const runTask = async (fn: () => Promise<unknown>): Promise<void> => {
    setBusy(true)
    try {
      const res = await fn()
      setOutput(typeof res === 'string' ? res : JSON.stringify(res, null, 2))
    } catch (err) {
      setOutput(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => setModal(null)}
    >
      <div
        className="w-full max-w-5xl h-[640px] max-h-[90vh] rounded-xl border dh-border-strong dh-surface shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-12 shrink-0 flex items-center justify-between px-4 border-b dh-border">
          <div>
            <h2 className="text-sm font-semibold">DataHarbor v6.0 Enterprise Studio (V601–V700)</h2>
            <p className="text-[11px] dh-subtle">
              100 New Enterprise Features · Xinchuang Migration · Multi-Agent · Chaos · Low-Code · Lineage · Proxy · CRDT · GIS · Workflow
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModal(null)}
            className="h-7 w-7 dh-btn dh-muted"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0">
          {/* Left Pillar Rail */}
          <aside className="w-48 shrink-0 border-r dh-border dh-sidebar p-2 space-y-1 overflow-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id)
                  setOutput('')
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-blue-600 text-white font-medium'
                    : 'dh-muted hover:text-current hover:bg-slate-500/10'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  {t.icon}
                  <span className="truncate">{t.label}</span>
                </span>
                <span className={`text-[9.5px] font-mono ${tab === t.id ? 'text-blue-100' : 'dh-subtle'}`}>
                  {t.range}
                </span>
              </button>
            ))}
          </aside>

          {/* Right Workspace */}
          <div className="flex-1 flex flex-col min-w-0 p-4 gap-3 overflow-auto text-xs">
            {tab === 'xinchuang' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select value={srcDialect} onChange={(e) => setSrcDialect(e.target.value)} className="h-8 px-2 dh-input">
                    <option value="oracle">Source: Oracle</option>
                    <option value="mysql">Source: MySQL</option>
                    <option value="mssql">Source: SQL Server</option>
                  </select>
                  <span className="dh-subtle">→</span>
                  <select value={tgtDialect} onChange={(e) => setTgtDialect(e.target.value)} className="h-8 px-2 dh-input">
                    <option value="kingbase">Target: 人大金仓 (KingbaseES)</option>
                    <option value="dameng">Target: 达梦 (DM8)</option>
                    <option value="opengauss">Target: openGauss</option>
                    <option value="oceanbase">Target: OceanBase</option>
                    <option value="tidb">Target: TiDB</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void runTask(() => window.api.v6.xinchuangTranspile(xcSql, srcDialect, tgtDialect))}
                    className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                  >
                    DDL 智能转译 (V601–V610)
                  </button>
                  <button
                    type="button"
                    onClick={() => void runTask(() => window.api.v6.xinchuangScan(xcSql, srcDialect, tgtDialect))}
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    兼容度体检扫描 (V603/V604)
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={xcSql}
                  onChange={(e) => setXcSql(e.target.value)}
                  className="w-full p-2.5 dh-input font-mono text-[11px]"
                />
                <div className="flex items-center gap-2">
                  <input
                    value={smInput}
                    onChange={(e) => setSmInput(e.target.value)}
                    className="flex-1 h-8 px-2.5 dh-input font-mono"
                    placeholder="国密 SM3/SM4 测试原文"
                  />
                  <button
                    type="button"
                    onClick={() => void runTask(() => window.api.v6.xinchuangSmCrypto('SM4', 'encrypt', smInput))}
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    SM4 加密 (V608)
                  </button>
                  <button
                    type="button"
                    onClick={() => void runTask(() => window.api.v6.xinchuangSmCrypto('SM3', 'hash', smInput))}
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    SM3 摘要
                  </button>
                </div>
              </div>
            )}

            {tab === 'agent' && (
              <div className="space-y-3">
                <input
                  value={agentQuestion}
                  onChange={(e) => setAgentQuestion(e.target.value)}
                  className="w-full h-8 px-2.5 dh-input"
                  placeholder="Business question..."
                />
                <textarea
                  rows={3}
                  value={agentSql}
                  onChange={(e) => setAgentSql(e.target.value)}
                  className="w-full p-2.5 dh-input font-mono text-[11px]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() => window.api.v6.agentExplore(agentQuestion, agentSql, 'id,region,amount,status,created_at', 3))
                    }
                    className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                  >
                    反思型 SQL Agent (V611/V618)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.agentAttribution(
                          [
                            { region: 'East', amount: 12000 },
                            { region: 'West', amount: 9000 }
                          ],
                          [
                            { region: 'East', amount: 8200 },
                            { region: 'West', amount: 9400 }
                          ],
                          ['region'],
                          'amount'
                        )
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    归因钻取树 (V612)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.agentReport(
                          'Weekly Revenue Executive Report',
                          'markdown',
                          'Automated multi-agent SQL exploration summary.',
                          [
                            { label: 'GMV', value: '$17,600', delta: '-16.2%' },
                            { label: 'Orders', value: '412', delta: '-8.4%' }
                          ],
                          [agentSql]
                        )
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    生成商业研报 (V613/V615)
                  </button>
                </div>
              </div>
            )}

            {tab === 'chaos' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={chaosScenario}
                    onChange={(e) => setChaosScenario(e.target.value as typeof chaosScenario)}
                    className="h-8 px-2 dh-input"
                  >
                    <option value="deadlock_abba">AB-BA 死锁复现沙箱 (V622)</option>
                    <option value="load_ramp">并发连接池与 QPS 爬坡 (V621)</option>
                    <option value="repl_lag">主从延迟与脏读验证 (V623)</option>
                    <option value="index_invalidation">索引失效实验室 (V627)</option>
                    <option value="long_tx">长事务 Undo 膨胀评估 (V628)</option>
                    <option value="golden_5min">误删表黄金 5 分钟止损 (V626)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() => window.api.v6.chaosRun(chaosScenario, { concurrency: 64, targetTable: 'orders', rowCount: 250000 }))
                    }
                    className="h-8 px-3 rounded bg-rose-600 text-white font-medium cursor-pointer"
                  >
                    运行演练场景
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.chaosPostmortem(
                          'Production Deadlock Spike on orders',
                          'SEV-2',
                          ['14:02 Alert triggered', '14:05 Read-only guard enabled', '14:09 Index deployed & recovered'],
                          ['UPDATE orders SET status = \'paid\' WHERE user_id = 42;']
                        )
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    生成复盘报告 (V630)
                  </button>
                </div>
              </div>
            )}

            {tab === 'lowcode' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.lowcodeSpec('orders', [
                          { name: 'id', dataType: 'BIGINT', isPrimaryKey: true },
                          { name: 'customer_id', dataType: 'BIGINT', fkRef: 'customers.id' },
                          { name: 'contact_email', dataType: 'VARCHAR(120)' },
                          { name: 'total_amount', dataType: 'DECIMAL(10,2)' },
                          { name: 'status', dataType: 'VARCHAR(20)' },
                          { name: 'is_vip', dataType: 'BOOLEAN' }
                        ])
                      )
                    }
                    className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                  >
                    生成低代码 Admin 表单规范 (V631–V638)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.lowcodeActionSql('orders', 'id', 'approve', [1001, 1002], { note: 'Batch approved by Ops' })
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    预览批量审批事务 SQL (V635/V639)
                  </button>
                </div>
              </div>
            )}

            {tab === 'lineage' && (
              <div className="space-y-3">
                <textarea
                  rows={3}
                  value={lineageSql}
                  onChange={(e) => setLineageSql(e.target.value)}
                  className="w-full p-2.5 dh-input font-mono text-[11px]"
                />
                <textarea
                  rows={4}
                  value={contractYaml}
                  onChange={(e) => setContractYaml(e.target.value)}
                  className="w-full p-2.5 dh-input font-mono text-[11px]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void runTask(() => window.api.v6.lineageParse(lineageSql))}
                    className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                  >
                    解析列级血缘 + 冗余聚类 (V641–V650)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.contractValidate(contractYaml, [
                          { name: 'id', dataType: 'BIGINT', nullable: false },
                          { name: 'amount', dataType: 'NUMERIC(12,2)', nullable: true }
                        ])
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    Data Contract 破坏性门禁校验 (V645/V646)
                  </button>
                </div>
              </div>
            )}

            {tab === 'synth' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={synthTemplate}
                    onChange={(e) => setSynthTemplate(e.target.value as typeof synthTemplate)}
                    className="h-8 px-2 dh-input"
                  >
                    <option value="ecommerce">电商订单 + 跨列约束 (V651/V658)</option>
                    <option value="fintech">金融流水 + 一致性脱敏 (V654)</option>
                    <option value="iot">IoT 时序心跳流 (V653)</option>
                    <option value="adversarial">边界值与脏数据对抗集 (V657)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void runTask(() => window.api.v6.synthGenerate(synthTemplate, 12))}
                    className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                  >
                    生成合成数据集
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.synthKsEval([12, 18, 25, 31, 44, 52, 68, 95], [14, 19, 24, 33, 45, 50, 70, 92])
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    KS 分布保真度检验 (V656)
                  </button>
                </div>
              </div>
            )}

            {tab === 'proxy' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={proxyListenPort}
                    onChange={(e) => setProxyListenPort(Number(e.target.value))}
                    className="h-8 px-2 dh-input font-mono"
                    placeholder="Listen Port"
                  />
                  <input
                    value={proxyTargetHost}
                    onChange={(e) => setProxyTargetHost(e.target.value)}
                    className="h-8 px-2 dh-input font-mono"
                    placeholder="Target Host"
                  />
                  <input
                    type="number"
                    value={proxyTargetPort}
                    onChange={(e) => setProxyTargetPort(Number(e.target.value))}
                    className="h-8 px-2 dh-input font-mono"
                    placeholder="Target Port"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {!proxyRunning ? (
                    <button
                      type="button"
                      onClick={() =>
                        void runTask(async () => {
                          const r = await window.api.v6.proxyStart(proxyListenPort, proxyTargetHost, proxyTargetPort, 'mysql')
                          setProxyRunning(r.running)
                          return r
                        })
                      }
                      className="h-8 px-3 rounded bg-emerald-600 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> 启动透明 SQL 代理 (V661)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void runTask(async () => {
                          const r = await window.api.v6.proxyStop()
                          setProxyRunning(false)
                          return r
                        })
                      }
                      className="h-8 px-3 rounded bg-rose-600 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" /> 停止代理
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void runTask(() => window.api.v6.proxyStatus())}
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    刷新抓包队列 (V662)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.proxyAnalyze(
                          [
                            { sql: 'SELECT * FROM users WHERE id = 1', durationMs: 12 },
                            { sql: 'SELECT * FROM users WHERE id = 2', durationMs: 11 },
                            { sql: 'SELECT * FROM users WHERE id = 3', durationMs: 14 },
                            { sql: 'SELECT * FROM users WHERE id = 4', durationMs: 10 },
                            { sql: 'SELECT * FROM users WHERE id = 5', durationMs: 13 },
                            { sql: 'SELECT * FROM orders ORDER BY created_at DESC LIMIT 50', durationMs: 145 }
                          ],
                          2
                        )
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    N+1 侦测 & 影子回放报告 (V663–V669)
                  </button>
                </div>
              </div>
            )}

            {tab === 'offline' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.offlineMerge(
                          'id',
                          [{ id: 1, name: 'Alpha', price: 100 }],
                          [{ id: 1, name: 'Alpha-Local', price: 120 }],
                          [{ id: 1, name: 'Alpha-Remote', price: 100 }]
                        )
                      )
                    }
                    className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                  >
                    三向差异合并 & .dhpatch (V672/V674)
                  </button>
                  <select
                    value={crdtType}
                    onChange={(e) => setCrdtType(e.target.value as typeof crdtType)}
                    className="h-8 px-2 dh-input"
                  >
                    <option value="pn_counter">PN-Counter</option>
                    <option value="lww_register">LWW-Register</option>
                    <option value="or_set">OR-Set</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.crdtSim(
                          crdtType,
                          crdtType === 'pn_counter'
                            ? { p: 15, n: 3 }
                            : crdtType === 'or_set'
                              ? { add: ['A', 'B'], remove: ['C'] }
                              : { value: 'v1', ts: 100 },
                          crdtType === 'pn_counter'
                            ? { p: 12, n: 5 }
                            : crdtType === 'or_set'
                              ? { add: ['B', 'C', 'D'], remove: [] }
                              : { value: 'v2', ts: 105 }
                        )
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    CRDT 多端收敛演练 (V675)
                  </button>
                </div>
              </div>
            )}

            {tab === 'gis' && (
              <div className="space-y-3">
                {/* Interactive SVG Trajectory Preview */}
                <div className="p-2.5 rounded-lg border dh-border dh-elevated flex items-center justify-between gap-4">
                  <svg viewBox="0 0 260 80" className="w-64 h-20 rounded bg-slate-900/60 border dh-border shrink-0">
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2"
                      points="25,65 110,42 118,40 230,18"
                    />
                    <circle cx="25" cy="65" r="4" fill="#22c55e" />
                    <circle cx="114" cy="41" r="6" fill="#f59e0b" fillOpacity="0.5" />
                    <circle cx="230" cy="18" r="4" fill="#ef4444" />
                  </svg>
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    <select value={gisFrom} onChange={(e) => setGisFrom(e.target.value as typeof gisFrom)} className="h-8 px-2 dh-input">
                      <option value="WGS84">WGS-84</option>
                      <option value="GCJ02">GCJ-02 (火星)</option>
                      <option value="BD09">BD-09 (百度)</option>
                    </select>
                    <span>→</span>
                    <select value={gisTo} onChange={(e) => setGisTo(e.target.value as typeof gisTo)} className="h-8 px-2 dh-input">
                      <option value="GCJ02">GCJ-02</option>
                      <option value="BD09">BD-09</option>
                      <option value="WGS84">WGS-84</option>
                      <option value="EPSG3857">EPSG:3857</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void runTask(() => window.api.v6.gisTransform(gisPoints, gisFrom, gisTo))}
                      className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                    >
                      坐标纠偏 + Geohash (V683/V686)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runTask(() => window.api.v6.gisGeofenceSql('postgis', 'vehicles', 'geom', 'polygon', gisPoints, 1000))
                      }
                      className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                    >
                      生成围栏 SQL & GIST 索引 (V682/V690)
                    </button>
                    <button
                      type="button"
                      onClick={() => void runTask(() => window.api.v6.gisTrajectory(gisPoints))}
                      className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                    >
                      轨迹距离 & 停留点分析 (V684/V685)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'ecosystem' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.workflowRun(
                          [
                            { id: 'n1', type: 'trigger', label: 'Cron 08:00 Daily' },
                            { id: 'n2', type: 'sql', label: 'Query Daily Revenue' },
                            { id: 'n3', type: 'condition', label: 'Check Drop > 10%' },
                            { id: 'n4', type: 'webhook', label: 'Notify Feishu Ops', config: { channel: 'feishu' } }
                          ],
                          [
                            { from: 'n1', to: 'n2' },
                            { from: 'n2', to: 'n3' },
                            { from: 'n3', to: 'n4' }
                          ]
                        )
                      )
                    }
                    className="h-8 px-3 rounded bg-blue-600 text-white font-medium cursor-pointer"
                  >
                    运行自动化工作流 DAG (V691/V692)
                  </button>
                  <select
                    value={ecoKind}
                    onChange={(e) => setEcoKind(e.target.value as typeof ecoKind)}
                    className="h-8 px-2 dh-input"
                  >
                    <option value="plugin_scaffold">安全沙箱插件脚手架 (V693/V694)</option>
                    <option value="cli_ci">Headless CLI CI/CD 脚本 (V696)</option>
                    <option value="team_bundle">签名 Team Bundle (V697)</option>
                    <option value="e2e_sync">AES-256-GCM 端到端云同步包 (V698)</option>
                    <option value="deep_link">dataharbor:// 深度链接 (V699)</option>
                    <option value="event_hook">Event Hook 事件总线 (V700)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      void runTask(() =>
                        window.api.v6.ecosystemBuild(ecoKind, { name: 'enterprise-ext', connectionId: 'prod-pg', table: 'orders' })
                      )
                    }
                    className="h-8 px-3 rounded border dh-border-strong dh-elevated cursor-pointer"
                  >
                    生成生态产物
                  </button>
                </div>
              </div>
            )}

            {/* Shared Live Result Console */}
            <div className="flex-1 min-h-[220px] flex flex-col rounded-lg border dh-border dh-elevated overflow-hidden">
              <div className="h-8 px-3 border-b dh-border flex items-center justify-between text-[11px] dh-muted">
                <span>Execution Output {busy ? '(Running...)' : ''}</span>
                {output && (
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(output)}
                    className="text-blue-400 hover:underline cursor-pointer"
                  >
                    Copy Output
                  </button>
                )}
              </div>
              <pre className="flex-1 p-3 overflow-auto font-mono text-[11px] whitespace-pre-wrap">
                {output || 'Click any action button above to run live v6.0 Enterprise engines via IPC.'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
