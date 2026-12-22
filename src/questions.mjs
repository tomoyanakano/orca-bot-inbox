const text = (value, max) => typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null
const optional = (value, max, name) => {
  if (value === undefined) return undefined
  const result = text(value, max)
  if (!result) throw new Error(`${name} must be a nonblank string of at most ${max} characters`)
  return result
}

export function normalizeQuestions(input) {
  if (!Array.isArray(input) || !input.length || input.length > 20) throw new Error('Questions must be a list of 1 to 20 questions')
  const ids = new Set()
  return input.map((question, index) => {
    const at = `Question ${index + 1}`
    if (!question || typeof question !== 'object') throw new Error(`${at} must be an object`)
    const id = question.id === undefined ? String(index + 1) : question.id
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(id) || id in Object.prototype || ids.has(id)) throw new Error(`${at}: id must be unique letters, digits, - or _`)
    ids.add(id)
    const questionText = text(question.text, 500)
    if (!questionText) throw new Error(`${at}: text is required`)
    if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 10) throw new Error(`${at}: options must list 2 to 10 choices`)
    const options = question.options.map((option, n) => {
      const label = text(option?.label, 200)
      if (!label) throw new Error(`${at}: option ${n + 1} needs a label`)
      if (option.recommended !== undefined && typeof option.recommended !== 'boolean') throw new Error(`${at}: recommended must be true or false`)
      const description = optional(option.description, 1000, `${at}: description`)
      return { id: String.fromCharCode(65 + n), label, ...(description ? { description } : {}), ...(option.recommended ? { recommended: true } : {}) }
    })
    if (options.filter((option) => option.recommended).length > 1) throw new Error(`${at}: only one option can be recommended`)
    const reason = optional(question.reason, 2000, `${at}: reason`)
    return { id, text: questionText, options, ...(reason ? { reason } : {}) }
  })
}

// Entries written before this format used { ask, options: [string] }; they stay readable but cannot be answered.
export const answerable = (questions) => Array.isArray(questions) && questions.length > 0 && questions.every((q) => typeof q?.text === 'string' && Array.isArray(q.options) && q.options.every((o) => typeof o?.id === 'string' && typeof o.label === 'string'))

const NOTE_MAX = 4000
const note = (value) => {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || value.length > NOTE_MAX) throw new Error(`Notes must be text of at most ${NOTE_MAX} characters`)
  return value.trim() || undefined
}

const own = (dictionary, key) => dictionary && typeof dictionary === 'object' && Object.hasOwn(dictionary, key) ? dictionary[key] : undefined

export function normalizeAnswer(questions, input) {
  if (!input || typeof input !== 'object') throw new Error('Answer must be an object')
  const choices = {}, notes = {}
  for (const question of questions) {
    const choice = own(input.choices, question.id)
    if (choice !== undefined && choice !== null && choice !== '') {
      if (!question.options.some((option) => option.id === choice)) throw new Error(`Unknown choice for question ${question.id}`)
      choices[question.id] = choice
    }
    const text = note(own(input.notes, question.id))
    if (text) notes[question.id] = text
  }
  const overall = note(input.note)
  if (!Object.keys(choices).length && !Object.keys(notes).length && !overall) throw new Error('選択肢を選ぶか、質問・備考を書いてください')
  return { choices, notes, ...(overall ? { note: overall } : {}) }
}

export function answerText(item, answer) {
  const lines = []
  item.questions.forEach((question, index) => {
    const option = question.options.find((o) => o.id === answer.choices[question.id])
    lines.push('', `問い ${index + 1}. ${question.text}`, `答え: ${option ? `${option.id}: ${option.label}` : '（選んでいない）'}`)
    if (answer.notes[question.id]) lines.push(`質問・備考: ${answer.notes[question.id]}`)
  })
  if (answer.note) lines.push('', `全体の質問・備考: ${answer.note}`)
  return lines.join('\n').trimStart()
}

export const answerMessage = (item, answer) => `Bot Inbox で「${item.title}」に答えました（項目 #${item.item}、Inbox ID ${item.id}）。\n\n${answerText(item, answer)}`
