import { failure } from './messages.mjs'

const text = (value, max) => typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null
const optional = (value, max, n, field) => {
  if (value === undefined) return undefined
  const result = text(value, max)
  if (!result) throw failure('questionField', { n, field, max })
  return result
}

export function normalizeQuestions(input) {
  if (!Array.isArray(input) || !input.length || input.length > 20) throw failure('questionsCount')
  const ids = new Set()
  return input.map((question, index) => {
    const n = index + 1
    if (!question || typeof question !== 'object') throw failure('questionObject', { n })
    const id = question.id === undefined ? String(n) : question.id
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(id) || id in Object.prototype || ids.has(id)) throw failure('questionId', { n })
    ids.add(id)
    const questionText = text(question.text, 500)
    if (!questionText) throw failure('questionText', { n })
    if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 10) throw failure('questionOptions', { n })
    const options = question.options.map((option, position) => {
      const label = text(option?.label, 200)
      if (!label) throw failure('optionLabel', { n, option: position + 1 })
      if (option.recommended !== undefined && typeof option.recommended !== 'boolean') throw failure('recommendedBoolean', { n })
      const description = optional(option.description, 1000, n, 'description')
      return { id: String.fromCharCode(65 + position), label, ...(description ? { description } : {}), ...(option.recommended ? { recommended: true } : {}) }
    })
    if (options.filter((option) => option.recommended).length > 1) throw failure('recommendedOne', { n })
    const reason = optional(question.reason, 2000, n, 'reason')
    return { id, text: questionText, options, ...(reason ? { reason } : {}) }
  })
}

// Entries written before this format used { ask, options: [string] }; they stay readable but cannot be answered.
export const answerable = (questions) => Array.isArray(questions) && questions.length > 0 && questions.every((q) => typeof q?.text === 'string' && Array.isArray(q.options) && q.options.every((o) => typeof o?.id === 'string' && typeof o.label === 'string'))

const NOTE_MAX = 4000
const note = (value) => {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || value.length > NOTE_MAX) throw failure('noteTooLong', { max: NOTE_MAX })
  return value.trim() || undefined
}

const own = (dictionary, key) => dictionary && typeof dictionary === 'object' && Object.hasOwn(dictionary, key) ? dictionary[key] : undefined

export function normalizeAnswer(questions, input) {
  if (!input || typeof input !== 'object') throw failure('answerObject')
  const choices = {}, notes = {}
  for (const question of questions) {
    const choice = own(input.choices, question.id)
    if (choice !== undefined && choice !== null && choice !== '') {
      if (!question.options.some((option) => option.id === choice)) throw failure('unknownChoice', { id: question.id })
      choices[question.id] = choice
    }
    const text = note(own(input.notes, question.id))
    if (text) notes[question.id] = text
  }
  const overall = note(input.note)
  if (!Object.keys(choices).length && !Object.keys(notes).length && !overall) throw failure('answerEmpty')
  return { choices, notes, ...(overall ? { note: overall } : {}) }
}

export function answerText(item, answer, t) {
  const lines = []
  item.questions.forEach((question, index) => {
    const option = question.options.find((o) => o.id === answer.choices[question.id])
    lines.push('', t('question', { n: index + 1, text: question.text }), t('answer', { answer: option ? `${option.id}: ${option.label}` : t('notChosen') }))
    if (answer.notes[question.id]) lines.push(t('noteLine', { note: answer.notes[question.id] }))
  })
  if (answer.note) lines.push('', t('overallNoteLine', { note: answer.note }))
  return lines.join('\n').trimStart()
}

export const answerMessage = (item, answer, t) => `${t('answerIntro', { title: item.title, item: item.item, id: item.id })}\n\n${answerText(item, answer, t)}`
