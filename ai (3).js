import { parseAIRequest, authorizeAI, generateAI } from '../../server/ai-service.js'

export async function handler(event) {
  const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) })
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Método não permitido.' })
  try {
    if (event.isBase64Encoded) return reply(400, { error: 'Envie JSON em texto.' })
    const input = parseAIRequest(event.body || '{}')
    await authorizeAI(event.headers?.authorization || event.headers?.Authorization || '')
    return reply(200, { text: await generateAI(input) })
  } catch (error) { return reply(error.statusCode || 500, { error: error.statusCode ? error.message : 'Falha ao processar a solicitação.' }) }
}
