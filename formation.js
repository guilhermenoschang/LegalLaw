export const REVIEW_DAYS = [1, 3, 7, 14, 30, 60]

export function nextReview(previous = {}, correct, now = Date.now()) {
  const level = correct ? Math.min((previous.level ?? -1) + 1, REVIEW_DAYS.length - 1) : 0
  return { level, dueAt: now + REVIEW_DAYS[level] * 86400000, reviewedAt: now }
}

export function validateQuestions(input) {
  if (!Array.isArray(input) || !input.length || input.length > 500) throw new Error('Importe entre 1 e 500 questões.')
  return input.map((q, index) => {
    if (!q || typeof q.prompt !== 'string' || !q.prompt.trim() || !Array.isArray(q.options) || q.options.length !== 4 || q.options.some(o => typeof o !== 'string' || !o.trim()) || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) throw new Error(`Questão ${index + 1}: enunciado, quatro alternativas e gabarito de 0 a 3 são obrigatórios.`)
    if (typeof q.subject !== 'string' || !q.subject.trim() || typeof q.source !== 'string' || !safeSource(q.source) || !/^https:\/\//i.test(q.source)) throw new Error(`Questão ${index + 1}: informe disciplina e endereço HTTPS da fonte.`)
    return { id: crypto.randomUUID(), prompt: q.prompt.trim(), options: q.options, answer: q.answer, subject: q.subject.trim(), topic: String(q.topic || ''), source: q.source, explanation: String(q.explanation || ''), article: String(q.article || ''), exam: String(q.exam || ''), provenance: q.provenance === 'oficial' ? 'oficial (informado na importação)' : 'material de estudo' }
  })
}

export function performance(attempts) {
  const grouped = Object.create(null)
  for (const a of attempts) {
    const item = grouped[a.subject] ||= { subject: a.subject, total: 0, correct: 0 }
    item.total++
    if (a.correct) item.correct++
  }
  return Object.values(grouped).map(g => ({ ...g, percent: Math.round(g.correct * 100 / g.total) })).sort((a, b) => a.percent - b.percent)
}

export function scoreExam(questions, answers) {
  return questions.reduce((n, q) => n + (answers[q.id] === q.answer ? 1 : 0), 0)
}

export function safeSource(url) {
  try { const parsed = new URL(url); return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : null } catch { return null }
}

// Preserve the newest usable text when an official source is unavailable.
export function chooseLegalSource(previous, incoming) {
  if (!incoming || !Array.isArray(incoming.articles) || !incoming.articles.length || incoming.articles.some(a => typeof a.n !== 'string' || typeof a.t !== 'string')) throw new Error('A fonte retornou conteúdo inválido. O texto anterior foi preservado.')
  const older = Date.parse(incoming.fetchedAt) < Date.parse(previous?.fetchedAt)
  if (previous?.articles?.length && (incoming.stale || older)) return { ...previous, stale: true, checkedAt: incoming.checkedAt || new Date().toISOString() }
  return incoming
}

export function focusWeek(history, now = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() - 6 + index)
    const end = new Date(day); end.setDate(end.getDate() + 1)
    return { label: day.toLocaleDateString('pt-BR', { weekday: 'short' }), value: history.filter(h => Number.isFinite(h.at) && h.at >= day.getTime() && h.at < end.getTime()).length }
  })
}
