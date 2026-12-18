import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nextReview } from '../lib/formation'

export const useFormationStore = create(persist((set, get) => ({
  profile: { semester: 6, totalSemesters: 10, target: '2027/2' },
  assessments: [], questions: [], attempts: [], reviews: {}, topics: [], writings: [], articleStudy: {}, exam: null, exams: [],
  patch: (data) => set(data),
  add: (collection, data) => {
    if (!['assessments', 'topics', 'writings'].includes(collection)) throw new Error('Registro inválido.')
    const record = { ...data, id: crypto.randomUUID(), createdAt: Date.now() }
    set(s => ({ [collection]: [record, ...s[collection]] }))
    return record.id
  },
  update: (collection, id, patch) => {
    if (!['assessments', 'topics', 'writings'].includes(collection)) return
    set(s => ({ [collection]: s[collection].map(item => item.id === id ? { ...item, ...patch, id } : item) }))
  },
  answer: (question, choice) => set(s => ({
    attempts: [...s.attempts, { id: crypto.randomUUID(), questionId: question.id, subject: question.subject, topic: question.topic, correct: choice === question.answer, choice, at: Date.now() }],
    reviews: { ...s.reviews, [question.id]: nextReview(s.reviews[question.id], choice === question.answer) },
  })),
  finishExam: () => {
    const exam = get().exam
    if (!exam) return
    for (const q of exam.questions) get().answer(q, exam.answers[q.id] ?? -1)
    set(s => ({ exams: [{ ...exam, finishedAt: Date.now() }, ...s.exams], exam: null }))
  },
  studyArticle: (id, confidence) => set(s => ({ articleStudy: { ...s.articleStudy, [id]: { confidence, ...nextReview(s.articleStudy[id], confidence >= 3) } } })),
}), { name: 'lf-formation', version: 1 }))

export function formationSnapshot() {
  const state = useFormationStore.getState()
  return Object.fromEntries(Object.entries(state).filter(([, value]) => typeof value !== 'function'))
}

export function hydrateFormation(input) {
  if (!input || typeof input !== 'object') return
  const patch = {}
  for (const key of ['assessments', 'questions', 'attempts', 'topics', 'writings', 'exams']) if (Array.isArray(input[key])) patch[key] = input[key]
  for (const key of ['profile', 'reviews', 'articleStudy']) if (input[key] && typeof input[key] === 'object' && !Array.isArray(input[key])) patch[key] = input[key]
  if (input.exam === null || (input.exam && Array.isArray(input.exam.questions) && input.exam.answers && Number.isFinite(input.exam.endsAt))) patch.exam = input.exam
  useFormationStore.setState(patch)
}
