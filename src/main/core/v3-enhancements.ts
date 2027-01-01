import crypto from 'node:crypto'
import type {
  AuditChainVerifyResult,
  AuditLogEntry,
  DbType,
  ExplainDiffResult,
  RedisNamespaceNode,
  ServerVariableDiff,
  SqlValue,
  TempWriteWindowState
} from '@shared/types'

/** F101: Fold flat Redis keys into hierarchical namespace tree by delimiter */
export function buildRedisNamespaceTree(keys: string[], delimiter = ':'): RedisNamespaceNode[] {
  const root: RedisNamespaceNode = { name: '', fullPrefix: '', keyCount: 0, children: [], keys: [] }

  for (const key of keys) {
    const parts = key.split(delimiter)
    let node = root
    let prefix = ''
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i]
      prefix = prefix ? `${prefix}${delimiter}${seg}` : seg
      let child = node.children.find((c) => c.name === seg)
      if (!child) {
        child = { name: seg, fullPrefix: prefix, keyCount: 0, children: [], keys: [] }
        node.children.push(child)
      }
      child.keyCount++
      node = child
    }
    node.keys.push(key)
    root.keyCount++
  }

  return root.children.length > 0 ? root.children : [{ ...root, name: '(root)', fullPrefix: '' }]
}

/** F113: Timed temporary write unlock for read-only production connections */
export class TempWriteWindowManager {
  private readonly windows = new Map<string, number>()

  unlock(connectionId: string, minutes: number): TempWriteWindowState {
    if (minutes <= 0) {
      this.windows.delete(connectionId)
      return { connectionId, unlockedUntil: null, remainingSeconds: 0 }
    }
    const until = Date.now() + Math.min(minutes, 60) * 60 * 1000
    this.windows.set(connectionId, until)
    return {
      connectionId,
      unlockedUntil: until,
      remainingSeconds: Math.max(0, Math.round((until - Date.now()) / 1000))
    }
  }

  isTemporarilyWritable(connectionId: string): boolean {
    const until = this.windows.get(connectionId)
    if (!until) return false
    if (Date.now() > until) {
      this.windows.delete(connectionId)
      return false
    }
    return true
  }

  getState(connectionId: string): TempWriteWindowState {
    const until = this.windows.get(connectionId)
    if (!until || Date.now() > until) {
      this.windows.delete(connectionId)
      return { connectionId, unlockedUntil: null, remainingSeconds: 0 }
    }
    return {
      connectionId,
      unlockedUntil: until,
      remainingSeconds: Math.max(0, Math.round((until - Date.now()) / 1000))
    }
  }
}

/** F115: Check if a host should bypass proxy based on CIDR / wildcard patterns */
export function matchCidrProxyBypass(host: string, bypassPatterns: string[]): boolean {
  const h = host.trim().toLowerCase()
  for (const pat of bypassPatterns) {
    const p = pat.trim().toLowerCase()
    if (!p) continue
    if (p === h) return true
    if (p.endsWith('.*') && h.startsWith(p.slice(0, -1))) return true
    if (p.startsWith('*.') && h.endsWith(p.slice(1))) return true
    if (p.includes('/')) {
      const [base] = p.split('/')
      const prefix = base.split('.').slice(0, 2).join('.')
      if (h.startsWith(prefix + '.')) return true
    }
  }
  return false
}

/** F119: Tamper-evident SHA-256 hash chain over audit log entries */
export function computeAuditHash(prevHash: string, entry: Pick<AuditLogEntry, 'action' | 'detail' | 'status' | 'createdAt'>): string {
  return crypto
    .createHash('sha256')
    .update(`${prevHash}|${entry.createdAt}|${entry.action}|${entry.status}|${entry.detail}`)
    .digest('hex')
}

export function verifyAuditHashChain(entries: (AuditLogEntry & { hash?: string })[]): AuditChainVerifyResult {
  const ordered = [...entries].sort((a, b) => a.createdAt - b.createdAt)
  let prev = 'GENESIS'
  const brokenIds: string[] = []
  let checkedCount = 0

  for (const item of ordered) {
    if (!item.hash) continue
    checkedCount++
    const expected = computeAuditHash(prev, item)
    if (expected !== item.hash) {
      brokenIds.push(item.id)
    }
    prev = item.hash
  }

  return { valid: brokenIds.length === 0, checkedCount, brokenIds }
}

/** F131: Field-level import cleaning & transformation */
export function transformImportValue(
  value: SqlValue,
  rule?: 'trim' | 'upper' | 'lower' | 'empty_to_null'
): SqlValue {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') return value
  if (rule === 'trim') return value.trim()
  if (rule === 'upper') return value.trim().toUpperCase()
  if (rule === 'lower') return value.trim().toLowerCase()
  if (rule === 'empty_to_null') return value.trim() === '' ? null : value
  return value
}

/** F140: Generate SQL statements to align server variable drift */
export function generateServerVarAlignSql(diffs: ServerVariableDiff[], dialect: DbType): string {
  const lines: string[] = [`-- DataHarbor Server Variable Alignment Script (${dialect})`]
  for (const d of diffs) {
    if (d.sourceValue === null) continue
    const safeVal = `'${d.sourceValue.replace(/'/g, "''")}'`
    if (dialect === 'postgres') {
      lines.push(`ALTER SYSTEM SET ${d.name} = ${safeVal};`)
    } else if (dialect === 'mysql' || dialect === 'mariadb' || dialect === 'tidb') {
      lines.push(`SET PERSIST ${d.name} = ${safeVal};`)
    } else {
      lines.push(`-- ${d.name}: ${d.targetValue ?? '(unset)'} -> ${d.sourceValue}`)
    }
  }
  return lines.join('\n')
}

/** F194: Side-by-side EXPLAIN plan diff */
export function diffExplainPlans(leftText: string, rightText: string): ExplainDiffResult {
  const leftLines = leftText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const rightLines = rightText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const differences: string[] = []
  const max = Math.max(leftLines.length, rightLines.length)
  for (let i = 0; i < max; i++) {
    if (leftLines[i] !== rightLines[i]) {
      differences.push(`Line ${i + 1}:\n  - BEFORE: ${leftLines[i] ?? '(none)'}\n  + AFTER:  ${rightLines[i] ?? '(none)'}`)
    }
  }
  return {
    leftSummary: `${leftLines.length} lines`,
    rightSummary: `${rightLines.length} lines`,
    differences
  }
}

/** F182: Standalone watermarked offline interactive HTML report snapshot */
export function buildOfflineHtmlSnapshot(
  title: string,
  columns: string[],
  rows: Record<string, SqlValue>[]
): string {
  const esc = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const th = columns.map((c) => `<th>${esc(c)}</th>`).join('')
  const tbody = rows
    .slice(0, 5000)
    .map(
      (r) =>
        `<tr>${columns.map((c) => `<td>${esc(r[c] === null || r[c] === undefined ? 'NULL' : String(r[c]))}</td>`).join('')}</tr>`
    )
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(title)} — DataHarbor Snapshot</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; color: #0f172a; background: #f8fafc; }
  .wm { position: fixed; bottom: 12px; right: 16px; opacity: 0.35; font-size: 12px; pointer-events: none; }
  input { padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; width: 320px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; background: #fff; font-size: 13px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; position: sticky; top: 0; }
</style>
</head>
<body>
  <h2>${esc(title)}</h2>
  <p style="color:#64748b;font-size:12px;">Read-Only Snapshot · ${rows.length} rows · Generated ${new Date().toISOString()}</p>
  <input id="q" placeholder="Filter rows..." oninput="filterRows(this.value)" />
  <table id="t"><thead><tr>${th}</tr></thead><tbody>${tbody}</tbody></table>
  <div class="wm">DataHarbor Read-Only Snapshot</div>
  <script>
    function filterRows(q){
      q = q.toLowerCase();
      document.querySelectorAll('#t tbody tr').forEach(tr => {
        tr.style.display = tr.innerText.toLowerCase().includes(q) ? '' : 'none';
      });
    }
  </script>
</body>
</html>`
}
