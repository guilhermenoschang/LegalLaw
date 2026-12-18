export class AIError extends Error {
  constructor(message, status = 500) { super(message); this.statusCode = status }
}

export function parseAIRequest(raw) {
  if (typeof raw === 'string' && Buffer.byteLength(raw) > 120000) throw new AIError('Material muito grande. Divida em partes.', 413)
  let body
  try { body = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw } catch { throw new AIError('JSON inválido.', 400) }
  if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) throw new AIError('Prompt vazio ou inválido.', 400)
  if (body.systemPrompt !== undefined && typeof body.systemPrompt !== 'string') throw new AIError('Instrução inválida.', 400)
  const systemPrompt = body.systemPrompt || ''
  if (body.prompt.length + systemPrompt.length > 80000) throw new AIError('Material muito grande. Divida em partes.', 413)
  return { prompt: body.prompt.trim(), systemPrompt, maxTokens: Math.max(128, Math.min(Number(body.maxTokens) || 1000, 4000)), json: body.json === true }
}

export async function authorizeAI(authorization = '', env = process.env) {
  const allowed = (env.AI_ALLOWED_UIDS || '').split(',').map(s => s.trim()).filter(Boolean)
  if (env.AI_REQUIRE_AUTH !== 'true' && !allowed.length) return
  const token = authorization.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) throw new AIError('Entre com sua conta para usar a IA.', 401)
  const key = env.FIREBASE_WEB_API_KEY || env.VITE_FIREBASE_API_KEY
  if (!key) throw new AIError('Configure FIREBASE_WEB_API_KEY no servidor para validar o login.', 503)
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }), signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new AIError('Sessão inválida ou expirada. Entre novamente.', 401)
  const user = (await response.json()).users?.[0]
  if (!user || user.disabled || (allowed.length && !allowed.includes(user.localId))) throw new AIError('Esta conta não tem acesso à IA.', 403)
}

export async function generateAI(input, env = process.env) {
  const provider = (env.AI_PROVIDER || 'gemini').toLowerCase()
  const signal = AbortSignal.timeout(40000)
  try {
    if (provider === 'anthropic') {
      if (!env.ANTHROPIC_API_KEY || !env.ANTHROPIC_MODEL) throw new AIError('Configure ANTHROPIC_API_KEY e ANTHROPIC_MODEL no servidor.', 503)
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: env.ANTHROPIC_MODEL, max_tokens: input.maxTokens, system: input.systemPrompt, messages: [{ role: 'user', content: input.prompt }] }),
      })
      const data = await response.json()
      if (!response.ok) throw providerError(response.status)
      if (data.stop_reason === 'max_tokens') throw new AIError('A resposta ficou incompleta. Reduza o pedido e tente novamente.', 502)
      const text = data.content?.map(p => p.text || '').join('')
      if (!text) throw new AIError('A IA não retornou texto.', 502)
      return text
    }
    if (provider !== 'gemini') throw new AIError('AI_PROVIDER deve ser gemini ou anthropic.', 503)
    if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL) throw new AIError('Configure GEMINI_API_KEY e GEMINI_MODEL no servidor. Use o identificador disponível na sua conta.', 503)
    const models = [...new Set([env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL].filter(Boolean))]
    let error
    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`, {
          method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify({ systemInstruction: input.systemPrompt ? { parts: [{ text: input.systemPrompt }] } : undefined, contents: [{ role: 'user', parts: [{ text: input.prompt }] }], generationConfig: { maxOutputTokens: input.maxTokens, temperature: 0.4, ...(input.json ? { responseMimeType: 'application/json' } : {}) } }),
        })
        const data = await response.json()
        if (response.ok) {
          const candidate = data.candidates?.[0]
          if (candidate?.finishReason === 'MAX_TOKENS') throw new AIError('A resposta ficou incompleta. Reduza o pedido e tente novamente.', 502)
          const text = candidate?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('')
          if (!text) throw new AIError('A IA não retornou texto utilizável. Reformule o pedido.', 502)
          return text
        }
        error = providerError(response.status)
        if (response.status === 404) break
        if (![408,429,500,502,503,504].includes(response.status)) throw error
        if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 700))
      }
    }
    throw error
  } catch (error) {
    if (signal.aborted) throw new AIError('A IA demorou demais. Tente novamente com um pedido menor.', 504)
    if (error instanceof AIError) throw error
    throw new AIError('Falha de comunicação com o provedor de IA. Tente novamente.', 502)
  }
}

function providerError(status) {
  if (status === 404) return new AIError('Modelo não disponível. Confira GEMINI_MODEL na conta do provedor.', 503)
  if (status === 429) return new AIError('Cota ou limite de requisições atingido. Confira a cota do provedor antes de tentar novamente.', 429)
  if ([401,403].includes(status)) return new AIError('A credencial do provedor foi recusada. Confira a configuração no servidor.', 503)
  return new AIError(status >= 500 ? 'Provedor temporariamente indisponível. Tente novamente mais tarde.' : 'O provedor recusou o pedido. Confira modelo, tamanho e formato.', status >= 500 ? 503 : 400)
}
