import type { AiAssistRequest, AiAssistResponse, AiConfig } from '@shared/types'

export interface AiCredentialProvider {
  getAiConfig(): AiConfig
  getAiApiKey(): string | undefined
}

/**
 * Pure Node.js optional AI SQL assistant.
 * Uses OpenAI-compatible Chat Completions endpoint via native fetch.
 * Never logs API keys.
 */
export class AiAssistantService {
  private readonly provider: AiCredentialProvider

  constructor(provider: AiCredentialProvider) {
    this.provider = provider
  }

  async assist(req: AiAssistRequest): Promise<AiAssistResponse> {
    const config = this.provider.getAiConfig()
    const apiKey = this.provider.getAiApiKey()

    if (!config.enabled || !apiKey) {
      return {
        provider: 'unconfigured',
        content:
          'AI SQL Assistant is not configured yet. Open Settings -> AI Assistant to enable it and enter an OpenAI-compatible Base URL, Model, and API Key (stored encrypted via OS safeStorage).',
        suggestedSql: undefined
      }
    }

    const systemPrompt = [
      `You are DataHarbor's expert ${req.dbType.toUpperCase()} database assistant.`,
      'Return concise, accurate explanations and safe, parameterized-friendly SQL.',
      'Wrap any recommended SQL inside a ```sql ... ``` fenced block.'
    ].join(' ')

    const userSections: string[] = [`Mode: ${req.mode}`, `Request: ${req.prompt}`]
    if (req.schemaContext) userSections.push(`Schema Context:\n${req.schemaContext}`)
    if (req.sql) userSections.push(`Current SQL:\n${req.sql}`)
    if (req.errorMessage) userSections.push(`Error Message:\n${req.errorMessage}`)

    const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userSections.join('\n\n') }
        ]
      })
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw new Error(`AI provider HTTP ${response.status}: ${text.slice(0, 300)}`)
    }

    const json = (await response.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const content = json.choices?.[0]?.message?.content?.trim() || 'No response received.'
    const sqlMatch = content.match(/```sql\s*([\s\S]*?)```/i)
    return {
      provider: `${config.model}`,
      content,
      suggestedSql: sqlMatch ? sqlMatch[1].trim() : undefined
    }
  }
}
