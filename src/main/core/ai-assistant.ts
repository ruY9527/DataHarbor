import type { AiAssistRequest, AiAssistResponse, AiConfig } from '@shared/types'
import type { ConnectionManager } from './connection-manager'

export interface AiCredentialProvider {
  getAiConfig(): AiConfig
  getAiApiKey(): string | undefined
}

function redactSensitiveTokens(text: string): string {
  return text
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '<REDACTED_IP>')
    .replace(/(password|secret|token|api_key)\s*[:=]\s*['"]?[^\s'",;]+/gi, '$1=<REDACTED>')
}

/**
 * Pure Node.js AI SQL Assistant (F081-F090).
 * Supports OpenAI, Gemini, Claude, DeepSeek, local Ollama, Schema RAG, Privacy Guardrails & Prompt Preview.
 */
export class AiAssistantService {
  private readonly provider: AiCredentialProvider

  constructor(provider: AiCredentialProvider) {
    this.provider = provider
  }

  /** F082: Schema RAG — retrieve Top-K relevant tables + FK neighbors for large schemas */
  async retrieveRelevantSchema(
    connections: ConnectionManager,
    connectionId: string,
    database: string,
    question: string,
    schema?: string,
    topK = 8
  ): Promise<{ matchedTables: string[]; schemaContext: string }> {
    const objects = await connections.listObjects(connectionId, database, schema)
    const tables = objects.filter((o) => o.type === 'table' || o.type === 'view')
    const tokens = question
      .toLowerCase()
      .split(/[^a-z0-9_\u4e00-\u9fa5]+/)
      .filter((t) => t.length >= 2)

    const scored = tables.map((t) => {
      const hay = `${t.name} ${t.comment ?? ''}`.toLowerCase()
      let score = 0
      for (const tok of tokens) {
        if (t.name.toLowerCase() === tok) score += 10
        else if (hay.includes(tok)) score += 3
      }
      return { obj: t, score }
    })
    scored.sort((a, b) => b.score - a.score)
    const picked = scored.slice(0, topK).map((s) => s.obj)
    const matchedTables: string[] = []
    const lines: string[] = []

    for (const obj of picked) {
      matchedTables.push(obj.name)
      try {
        const desc = await connections.describeTable(connectionId, {
          database,
          schema: obj.schema ?? schema,
          table: obj.name
        })
        const cols = desc.columns
          .map((c) => `${c.name} ${c.dataType}${c.isPrimaryKey ? ' PK' : ''}${c.comment ? ` -- ${c.comment}` : ''}`)
          .join(', ')
        const fks = desc.foreignKeys
          .map((f) => `${f.column}->${f.referencedTable}.${f.referencedColumn}`)
          .join('; ')
        lines.push(`TABLE ${obj.name} (${cols})${fks ? ` [FK: ${fks}]` : ''}`)
      } catch {
        lines.push(`TABLE ${obj.name}`)
      }
    }

    return { matchedTables, schemaContext: lines.join('\n') }
  }

  async assist(req: AiAssistRequest): Promise<AiAssistResponse> {
    const config = this.provider.getAiConfig()
    const apiKey = this.provider.getAiApiKey()
    const isLocalOllama = config.provider === 'ollama' || /localhost|127\.0\.0\.1/.test(config.baseUrl)

    const modeInstructions: Record<AiAssistRequest['mode'], string> = {
      generate_sql: 'Generate clean, accurate SQL wrapped in ```sql ... ```.',
      diagnose_error: 'Diagnose the SQL error and return a fixed query in ```sql ... ```.',
      optimize_index: 'Analyze the query and EXPLAIN plan; suggest indexes and rewritten SQL in ```sql ... ```.',
      ask_data: 'Generate a strictly READ-ONLY SELECT query in ```sql ... ``` to answer the business question.',
      generate_comments: 'Generate ALTER TABLE / COMMENT ON statements in ```sql ... ``` for missing table/column comments.',
      review_change: 'Review the DDL/DML for lock-table risks, missing WHERE clauses, and draft a rollback plan in ```sql ... ```.',
      generate_mock_sql: 'Generate realistic test INSERT statements in ```sql ... ``` respecting table constraints.',
      chat: 'Answer the database question concisely and include any SQL inside ```sql ... ```.'
    }

    const systemPrompt = [
      `You are DataHarbor's expert ${req.dbType.toUpperCase()} database assistant.`,
      modeInstructions[req.mode] || modeInstructions.chat,
      config.schemaOnlyGuard ? 'Privacy rule: rely only on schema metadata, never assume sensitive row values.' : ''
    ]
      .filter(Boolean)
      .join(' ')

    const userSections: string[] = [`Mode: ${req.mode}`, `Request: ${req.prompt}`]
    if (req.schemaContext) userSections.push(`Schema Context:\n${req.schemaContext}`)
    if (req.sql) userSections.push(`Current SQL:\n${req.sql}`)
    if (req.explainText) userSections.push(`EXPLAIN Plan:\n${req.explainText}`)
    if (req.errorMessage) userSections.push(`Error Message:\n${req.errorMessage}`)

    const rawUserContent = userSections.join('\n\n')
    const safeUserContent = config.schemaOnlyGuard ? redactSensitiveTokens(rawUserContent) : rawUserContent

    // F089: Prompt audit preview before sending
    if (req.previewOnly) {
      return {
        provider: 'preview',
        content: 'Prompt preview generated (not sent to external model).',
        redactedPromptPreview: `[SYSTEM]\n${systemPrompt}\n\n[USER]\n${safeUserContent}`
      }
    }

    if (!config.enabled || (!apiKey && !isLocalOllama)) {
      return {
        provider: 'unconfigured',
        content:
          'AI SQL Assistant is not configured yet. Open Settings -> AI Assistant to select a provider (OpenAI / Gemini / Claude / DeepSeek / Ollama) and enter credentials (stored encrypted via safeStorage).',
        suggestedSql: undefined
      }
    }

    const historyMessages = (req.conversationHistory ?? []).slice(-10)
    const messages = [
      { role: 'system', content: systemPrompt },
      ...historyMessages,
      { role: 'user', content: safeUserContent }
    ]

    const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        messages
      })
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw new Error(`AI provider (${config.provider}) HTTP ${response.status}: ${text.slice(0, 300)}`)
    }

    const json = (await response.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const content = json.choices?.[0]?.message?.content?.trim() || 'No response received.'
    const sqlMatch = content.match(/```sql\s*([\s\S]*?)```/i)
    const riskLevel: AiAssistResponse['riskLevel'] =
      /\b(DROP|TRUNCATE|LOCK|FULL TABLE REBUILD|CRITICAL)\b/i.test(content)
        ? 'high'
        : /\b(ALTER|DELETE|UPDATE|WARNING)\b/i.test(content)
          ? 'medium'
          : 'low'

    return {
      provider: `${config.provider}:${config.model}`,
      content,
      suggestedSql: sqlMatch ? sqlMatch[1].trim() : undefined,
      redactedPromptPreview: safeUserContent,
      riskLevel
    }
  }

  /** O087: Lightweight AI provider connectivity probe */
  async testConnection(): Promise<{ ok: boolean; latencyMs: number; model: string; provider: string; error?: string }> {
    const config = this.provider.getAiConfig()
    const apiKey = this.provider.getAiApiKey()
    const isLocalOllama = config.provider === 'ollama' || /localhost|127\.0\.0\.1/.test(config.baseUrl)
    if (!apiKey && !isLocalOllama) {
      return { ok: false, latencyMs: 0, model: config.model, provider: config.provider, error: 'Missing API Key.' }
    }
    const start = Date.now()
    try {
      const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: config.model,
          max_tokens: 5,
          messages: [{ role: 'user', content: 'ping' }]
        })
      })
      const latencyMs = Date.now() - start
      if (!resp.ok) {
        const text = await resp.text().catch(() => '')
        return {
          ok: false,
          latencyMs,
          model: config.model,
          provider: config.provider,
          error: `HTTP ${resp.status}: ${text.slice(0, 180)}`
        }
      }
      return { ok: true, latencyMs, model: config.model, provider: config.provider }
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        model: config.model,
        provider: config.provider,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }
}
