import React, { useState } from 'react'
import { ShieldCheck, Search, GitBranch, BookOpen, Archive, AlertTriangle, Trash2, Send } from 'lucide-react'
import type {
  BusinessMetricTerm,
  ColdArchiveSuggestion,
  ColumnLineageEdge,
  DataQualityReportItem,
  GdprPlanResult,
  PiiScanFinding,
  SchemaLintFinding,
  SqlSecurityFinding
} from '@shared/types'
import { useWorkbenchStore } from '../../stores/workbench'
import { TableSelect } from '../common/TableSelect'

type GovSection = 'pii' | 'schema_lint' | 'dq' | 'lineage' | 'glossary' | 'archive' | 'security' | 'gdpr' | 'approval'

/**
 * F151-F160: Data Governance, Compliance, PII Classification, Masking Dump & GDPR Tab.
 */
export const GovernanceTab: React.FC = () => {
  const { activeConnectionId, activeDatabase, settings, updateSettings, openSqlTab, pushToast } = useWorkbenchStore()
  const [section, setSection] = useState<GovSection>('pii')
  const [pii, setPii] = useState<PiiScanFinding[]>([])
  const [schemaFindings, setSchemaFindings] = useState<SchemaLintFinding[]>([])
  const [dqRules, setDqRules] = useState<import('@shared/types').DataQualityRule[]>([])
  const [dqName, setDqName] = useState('')
  const [dqTable, setDqTable] = useState('')
  const [dqCol, setDqCol] = useState('')
  const [dqType, setDqType] = useState<import('@shared/types').DataQualityRule['ruleType']>('row_count_min')
  const [dqThreshold, setDqThreshold] = useState(1)
  const [dqReport, setDqReport] = useState<DataQualityReportItem[]>([])
  const [lineage, setLineage] = useState<ColumnLineageEdge[]>([])
  const [glossary, setGlossary] = useState<BusinessMetricTerm[]>([])
  const [archives, setArchives] = useState<ColdArchiveSuggestion[]>([])
  const [secSql, setSecSql] = useState('GRANT ALL ON *.* TO app_user;')
  const [secFindings, setSecFindings] = useState<SqlSecurityFinding[]>([])
  const [gdprCol, setGdprCol] = useState('email')
  const [gdprVal, setGdprVal] = useState('user@example.com')
  const [gdprPlan, setGdprPlan] = useState<GdprPlanResult | null>(null)
  const [webhookUrl, setWebhookUrl] = useState('')
  const [ticketTitle, setTicketTitle] = useState('Schema Change Approval')
  const [ticketSql, setTicketSql] = useState('ALTER TABLE users ADD COLUMN nickname VARCHAR(64);')
  const [termName, setTermName] = useState('')
  const [termExpr, setTermExpr] = useState('')

  const requireDb = (): boolean => {
    if (!activeConnectionId || !activeDatabase) {
      pushToast({ level: 'warn', text: 'Connect to a database first.' })
      return false
    }
    return true
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 dh-editor text-xs">
      <div className="px-3 py-2 border-b dh-border dh-surface flex items-center gap-1.5 flex-wrap">
        {[
          { id: 'pii' as const, label: 'PII & Masking (F152/F153)', icon: <Search className="w-3.5 h-3.5" /> },
          { id: 'schema_lint' as const, label: 'Schema Bot (F158)', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          { id: 'dq' as const, label: 'Data Quality (F151)', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          { id: 'lineage' as const, label: 'Lineage (F154)', icon: <GitBranch className="w-3.5 h-3.5" /> },
          { id: 'glossary' as const, label: 'Glossary (F155)', icon: <BookOpen className="w-3.5 h-3.5" /> },
          { id: 'archive' as const, label: 'Cold Archive (F156)', icon: <Archive className="w-3.5 h-3.5" /> },
          { id: 'security' as const, label: 'SQL Audit (F159)', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
          { id: 'gdpr' as const, label: 'GDPR Erasure (F160)', icon: <Trash2 className="w-3.5 h-3.5" /> },
          { id: 'approval' as const, label: 'Approval Webhook (F157)', icon: <Send className="w-3.5 h-3.5" /> }
        ].map((item) => (
          <button
            key={item.id}
            onClick={async () => {
              setSection(item.id)
              if (item.id === 'glossary') setGlossary(await window.api.governance.listGlossary())
              if (item.id === 'dq') setDqRules(await window.api.governance.listDqRules())
            }}
            className={`px-2.5 py-1 rounded font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              section === item.id ? 'bg-blue-600 text-white' : 'dh-muted hover:bg-slate-500/12'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-3">
        {section === 'pii' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  const res = await window.api.governance.scanPii(activeConnectionId!, activeDatabase)
                  setPii(res)
                  pushToast({ level: 'info', text: `Detected ${res.length} sensitive PII columns.` })
                }}
                className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
              >
                Scan PII Columns (L1–L4)
              </button>
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  try {
                    const res = await window.api.governance.runMaskingDump(activeConnectionId!, activeDatabase, '')
                    pushToast({ level: 'success', text: `Masked dump written (${res.bytesWritten}B) to ${res.filePath}` })
                  } catch (err) {
                    pushToast({ level: 'warn', text: err instanceof Error ? err.message : String(err) })
                  }
                }}
                className="px-3 py-1.5 rounded bg-emerald-600 text-white cursor-pointer"
              >
                Export Masked Production Dump (F153)
              </button>
              {/* O091: One-click import PII findings into ResultGrid masking rules */}
              {pii.length > 0 && (
                <button
                  onClick={async () => {
                    const existing = settings.maskingRules ?? []
                    const existingPatterns = new Set(existing.map((r) => r.columnPattern.toLowerCase()))
                    const added = pii
                      .filter((f) => !existingPatterns.has(f.column.toLowerCase()))
                      .map((f, idx) => ({
                        id: `pii-${Date.now()}-${idx}`,
                        name: `PII: ${f.column}`,
                        columnPattern: f.column,
                        strategy: (f.category === 'email' ? 'email' : f.category === 'phone' ? 'phone' : 'partial') as
                          | 'email'
                          | 'phone'
                          | 'partial',
                        enabled: true
                      }))
                    await updateSettings({ maskingRules: [...existing, ...added] })
                    pushToast({ level: 'success', text: `Applied ${added.length} PII columns as active ResultGrid masking rules (O091).` })
                  }}
                  className="px-3 py-1.5 rounded bg-amber-600 text-white cursor-pointer"
                >
                  Apply as Masking Rules ({pii.length})
                </button>
              )}
            </div>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b dh-border dh-muted">
                  <th className="py-1 px-2">Table</th>
                  <th className="py-1 px-2">Column</th>
                  <th className="py-1 px-2">Category</th>
                  <th className="py-1 px-2">Level</th>
                  <th className="py-1 px-2">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {pii.map((f, i) => (
                  <tr key={i} className="border-b dh-border">
                    <td className="py-1 px-2 font-mono">{f.table}</td>
                    <td className="py-1 px-2 font-mono">{f.column}</td>
                    <td className="py-1 px-2">{f.category}</td>
                    <td className="py-1 px-2 font-semibold text-amber-400">{f.level}</td>
                    <td className="py-1 px-2">{Math.round(f.confidence * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'schema_lint' && (
          <div className="space-y-3">
            <button
              onClick={async () => {
                if (!requireDb()) return
                setSchemaFindings(await window.api.governance.lintSchemaDesign(activeConnectionId!, activeDatabase))
              }}
              className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
            >
              Run Schema Design Review Bot
            </button>
            {schemaFindings.map((f, i) => (
              <div key={i} className="p-2.5 rounded border dh-border dh-surface">
                <span className="uppercase font-semibold text-amber-400 mr-2">[{f.severity}]</span>
                <strong>{f.table}{f.column ? `.${f.column}` : ''}</strong> — {f.message}
              </div>
            ))}
          </div>
        )}

        {section === 'dq' && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg border dh-border dh-surface space-y-2">
              <div className="font-semibold">Create Data Quality Assertion Rule</div>
              <div className="flex gap-2 flex-wrap">
                <input value={dqName} onChange={(e) => setDqName(e.target.value)} placeholder="Rule name" className="px-2 py-1 rounded border dh-border dh-editor w-40" />
                <TableSelect value={dqTable} onChange={setDqTable} placeholder="Table" className="px-2 py-1 rounded border dh-border dh-editor w-36 text-xs" />
                <input value={dqCol} onChange={(e) => setDqCol(e.target.value)} placeholder="Column (optional)" className="px-2 py-1 rounded border dh-border dh-editor w-32" />
                <select value={dqType} onChange={(e) => setDqType(e.target.value as import('@shared/types').DataQualityRule['ruleType'])} className="px-2 py-1 rounded border dh-border dh-editor">
                  <option value="row_count_min">Min Row Count</option>
                  <option value="not_null_rate">Not-Null Rate (%)</option>
                  <option value="unique">Max Duplicates</option>
                </select>
                <input type="number" value={dqThreshold} onChange={(e) => setDqThreshold(Number(e.target.value))} className="px-2 py-1 rounded border dh-border dh-editor w-20" />
                <button
                  onClick={async () => {
                    if (!requireDb() || !dqName.trim() || !dqTable.trim()) return
                    const saved = await window.api.governance.saveDqRule({
                      name: dqName.trim(),
                      connectionId: activeConnectionId!,
                      database: activeDatabase,
                      table: dqTable.trim(),
                      column: dqCol.trim() || undefined,
                      ruleType: dqType,
                      threshold: dqThreshold,
                      enabled: true
                    })
                    setDqRules((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)])
                    setDqName('')
                    pushToast({ level: 'success', text: `Saved DQ rule "${saved.name}".` })
                  }}
                  className="px-3 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                >
                  Add Rule
                </button>
              </div>
              {/* O092: Single DQ rule toggle & delete */}
              {dqRules.length > 0 && (
                <div className="space-y-1 pt-2 border-t dh-border">
                  {dqRules.map((rule) => (
                    <div key={rule.id} className="flex items-center justify-between text-[11px] py-0.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={async (e) => {
                            const updated = await window.api.governance.saveDqRule({ ...rule, enabled: e.target.checked })
                            setDqRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
                          }}
                        />
                        <span className={rule.enabled ? '' : 'line-through dh-subtle'}>
                          <strong>{rule.name}</strong> ({rule.table}{rule.column ? `.${rule.column}` : ''} · {rule.ruleType} ≥ {rule.threshold})
                        </span>
                      </label>
                      <button
                        onClick={async () => {
                          await window.api.governance.deleteDqRule(rule.id)
                          setDqRules((prev) => prev.filter((r) => r.id !== rule.id))
                        }}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button
              onClick={async () => {
                if (!activeConnectionId) return
                const res = await window.api.governance.runDqChecks(activeConnectionId)
                setDqReport(res)
                pushToast({ level: 'info', text: `Evaluated ${res.length} DQ rules.` })
              }}
              className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
            >
              Run All Data Quality Assertions
            </button>
            {dqReport.length === 0 ? (
              <div className="dh-muted">Create a rule above and click Run to evaluate assertions.</div>
            ) : (
              dqReport.map((r) => (
                <div key={r.ruleId} className="p-2.5 rounded border dh-border dh-surface flex justify-between">
                  <span>
                    <strong>{r.ruleName}</strong> — {r.detail}
                  </span>
                  <span className={r.passed ? 'text-emerald-400' : 'text-rose-400'}>
                    {r.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {section === 'lineage' && (
          <div className="space-y-3">
            <button
              onClick={async () => {
                if (!requireDb()) return
                setLineage(await window.api.governance.columnLineage(activeConnectionId!, activeDatabase))
              }}
              className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
            >
              Trace Column & View Lineage
            </button>
            {lineage.map((e, i) => (
              <div key={i} className="p-2 rounded border dh-border dh-surface font-mono">
                {e.sourceTable}.{e.sourceColumn} ──[{e.via}]──▶ {e.targetObject}.{e.targetColumn}
              </div>
            ))}
          </div>
        )}

        {section === 'glossary' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                placeholder="Metric Name (e.g. GMV)"
                className="px-2.5 py-1.5 rounded border dh-border dh-surface w-48"
              />
              <input
                value={termExpr}
                onChange={(e) => setTermExpr(e.target.value)}
                placeholder="Standard SQL Expression (e.g. SUM(order_amount))"
                className="flex-1 px-2.5 py-1.5 rounded border dh-border dh-surface font-mono"
              />
              <button
                onClick={async () => {
                  if (!termName.trim()) return
                  const saved = await window.api.governance.saveGlossary({
                    name: termName.trim(),
                    domain: 'Core',
                    definition: termName.trim(),
                    sqlExpression: termExpr.trim()
                  })
                  setGlossary((prev) => [saved, ...prev])
                  setTermName('')
                  setTermExpr('')
                }}
                className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
              >
                Save Term
              </button>
            </div>
            {glossary.map((g) => (
              <div key={g.id} className="p-2.5 rounded border dh-border dh-surface flex items-center justify-between gap-2">
                <div>
                  <strong>{g.name}</strong> <code className="ml-2 font-mono dh-muted">{g.sqlExpression}</code>
                </div>
                <button
                  onClick={() => openSqlTab(activeConnectionId, activeDatabase, `SELECT ${g.sqlExpression} AS ${g.name.replace(/\W+/g, '_')};`, `${g.name}.sql`)}
                  className="px-2 py-0.5 rounded bg-blue-600 text-white shrink-0 cursor-pointer"
                >
                  Insert SQL (O093)
                </button>
              </div>
            ))}
          </div>
        )}

        {section === 'archive' && (
          <div className="space-y-3">
            <button
              onClick={async () => {
                if (!requireDb()) return
                setArchives(await window.api.governance.coldArchiveSuggestions(activeConnectionId!, activeDatabase))
              }}
              className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
            >
              Analyze Cold Data (&gt; 365 Days)
            </button>
            {archives.map((a) => (
              <div key={a.table} className="p-3 rounded border dh-border dh-surface space-y-1">
                <div>
                  <strong>{a.table}</strong> ({a.dateColumn}) — ~{a.estimatedOldRows} cold rows
                </div>
                <pre className="p-2 rounded bg-black/25 font-mono text-[11px]">{a.archiveSql}</pre>
              </div>
            ))}
          </div>
        )}

        {section === 'security' && (
          <div className="space-y-3 max-w-2xl">
            <textarea
              value={secSql}
              onChange={(e) => setSecSql(e.target.value)}
              rows={4}
              className="w-full p-2.5 rounded border dh-border dh-surface font-mono"
            />
            <button
              onClick={async () => setSecFindings(await window.api.governance.auditSqlSecurity(secSql))}
              className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
            >
              Run SQL Security Audit
            </button>
            {secFindings.map((f, i) => (
              <div key={i} className="p-2 rounded border border-rose-500/40 dh-surface">
                <strong className="text-rose-400">[{f.severity}] {f.rule}</strong> (Line {f.line}): {f.message}
              </div>
            ))}
          </div>
        )}

        {section === 'gdpr' && (
          <div className="space-y-3 max-w-2xl">
            <div className="flex gap-2">
              <input value={gdprCol} onChange={(e) => setGdprCol(e.target.value)} className="px-2.5 py-1.5 rounded border dh-border dh-surface w-40" placeholder="Column (e.g. email)" />
              <input value={gdprVal} onChange={(e) => setGdprVal(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded border dh-border dh-surface" placeholder="User Identifier Value" />
              <button
                onClick={async () => {
                  if (!requireDb()) return
                  setGdprPlan(await window.api.governance.generateGdprPlan(activeConnectionId!, activeDatabase, gdprCol, gdprVal))
                }}
                className="px-3 py-1.5 rounded bg-rose-600 text-white cursor-pointer"
              >
                Generate GDPR Script
              </button>
            </div>
            {gdprPlan && (
              <pre className="p-3 rounded border dh-border dh-surface font-mono text-[11px]">
                {gdprPlan.statements.join('\n')}
              </pre>
            )}
          </div>
        )}

        {section === 'approval' && (
          <div className="space-y-2 max-w-2xl">
            <input value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder="Webhook URL (DingTalk / Feishu / Slack)" className="w-full px-2.5 py-1.5 rounded border dh-border dh-surface" />
            <input value={ticketTitle} onChange={(e) => setTicketTitle(e.target.value)} placeholder="Change Request Title" className="w-full px-2.5 py-1.5 rounded border dh-border dh-surface" />
            <textarea value={ticketSql} onChange={(e) => setTicketSql(e.target.value)} rows={4} className="w-full p-2.5 rounded border dh-border dh-surface font-mono" />
            <button
              onClick={async () => {
                try {
                  const msg = await window.api.governance.sendApprovalWebhook(webhookUrl, ticketTitle, ticketSql)
                  pushToast({ level: 'success', text: msg })
                } catch (err) {
                  pushToast({ level: 'error', text: err instanceof Error ? err.message : String(err) })
                }
              }}
              className="px-3 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
            >
              Send Approval Ticket
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
