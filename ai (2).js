import { AIError, parseAIRequest, authorizeAI, generateAI } from '../server/ai-service.js'

export default async function handler(req, res) {
  const reply = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)) }
  if (req.method !== 'POST') return reply(405, { error: 'Método não permitido.' })
  try {
    let input
    if (req.body !== undefined) input = parseAIRequest(req.body)
    else {
      let raw = '', size = 0
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk)
        if (size > 120000) throw new AIError('Material muito grande. Divida em partes.', 413)
        raw += chunk.toString()
      }
      input = parseAIRequest(raw)
    }
    await authorizeAI(req.headers?.authorization || '')
    return reply(200, { text: await generateAI(input) })
  } catch (error) { return reply(error.statusCode || 500, { error: error.statusCode ? error.message : 'Falha ao processar a solicitação.' }) }
}
