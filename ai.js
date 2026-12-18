import { auth } from './firebase'

async function requestAI({ prompt, systemPrompt = '', maxTokens = 1000, json = false }) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 55000)
  try {
    const token = await auth?.currentUser?.getIdToken()
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify({ prompt, systemPrompt, maxTokens, json }),
      signal: controller.signal,
    })
    let payload
    try { payload = await res.json() } catch (error) {
      if (controller.signal.aborted) throw error
      throw new Error('O servidor retornou uma resposta inválida. Confira o deploy da API.')
    }
    if (!res.ok) throw new Error(payload?.error || 'Não foi possível concluir a solicitação de IA.')
    if (typeof payload?.text !== 'string' || !payload.text.trim()) throw new Error('A IA retornou uma resposta vazia.')
    return payload.text
  } catch (error) {
    if (controller.signal.aborted) throw new Error('A IA demorou mais que o esperado. Tente novamente com um pedido menor.')
    if (error instanceof TypeError) throw new Error('Não foi possível conectar ao serviço de IA.')
    throw error
  } finally { clearTimeout(timeout) }
}

export async function askAI(prompt, systemPrompt = '', maxTokens = 1000) {
  return requestAI({ prompt, systemPrompt, maxTokens })
}

export async function askAIJSON(prompt, systemPrompt = '', maxTokens = 1600) {
  const text = await requestAI({ prompt, systemPrompt, json: true, maxTokens })
  const clean = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim()
  try { return JSON.parse(clean) } catch { throw new Error('A IA respondeu em um formato inesperado. Tente gerar novamente.') }
}
