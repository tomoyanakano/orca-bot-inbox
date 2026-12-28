import { randomBytes } from 'node:crypto'
import { failure, messages, translator } from '../src/messages.mjs'

const CSS = `
  :root { --bg:#ffffff; --fg:#1f2328; --muted:#59636e; --line:#d1d9e0; --card:#f6f8fa; --accent:#0969da; --ask-bg:#fff8c5; --ask-line:#d4a72c; --ok:#1a7f37; --warn:#bc4c00; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#0d1117; --fg:#e6edf3; --muted:#9198a1; --line:#3d444d; --card:#151b23; --accent:#4493f8; --ask-bg:#272115; --ask-line:#9e6a03; --ok:#3fb950; --warn:#db6d28; }
  }
  * { box-sizing: border-box; }
  img, svg { max-width:100%; height:auto; }
  body { margin:0; background:var(--bg); color:var(--fg); font:16px/1.75 -apple-system,"Hiragino Sans",sans-serif; }
  main { max-width:760px; margin:0 auto; padding:32px 20px 64px; }
  h1 { font-size:24px; line-height:1.4; margin:0 0 6px; }
  .meta { color:var(--muted); font-size:13px; margin-bottom:24px; }
  a { color:var(--accent); }
  .ask { background:var(--ask-bg); border:1px solid var(--ask-line); border-radius:10px; padding:16px 20px; margin-bottom:28px; }
  .ask .label { font-size:12px; font-weight:700; color:var(--muted); letter-spacing:.04em; }
  .ask p { margin:4px 0 0; font-size:17px; }
  .ask .ask-hint { margin:12px 0 0; font-size:14px; font-weight:600; }
  h2 { font-size:18px; margin:32px 0 10px; padding-bottom:6px; border-bottom:1px solid var(--line); }
  h3, h4, h5, h6 { font-size:16px; margin:24px 0 8px; }
  ul, ol { padding-left:1.3em; margin:8px 0; }
  li { margin:4px 0; }
  table { border-collapse:collapse; width:100%; margin:12px 0; }
  th, td { border:1px solid var(--line); padding:8px 12px; text-align:left; vertical-align:top; }
  th { background:var(--card); color:var(--muted); font-size:14px; }
  .rows { display:grid; grid-template-columns:7em 1fr; border:1px solid var(--line); border-radius:10px; overflow:hidden; }
  .rows > div { padding:10px 14px; border-top:1px solid var(--line); }
  .rows > div:nth-child(-n+2) { border-top:0; }
  .rows > div:nth-child(odd) { background:var(--card); color:var(--muted); font-size:14px; font-weight:600; }
  .ok { color:var(--ok); font-weight:600; }
  .warn { color:var(--warn); font-weight:600; }
  details { margin-top:28px; color:var(--muted); font-size:14px; }
  summary { cursor:pointer; }
  code { font:13px ui-monospace,Menlo,monospace; background:var(--card); padding:1px 5px; border-radius:4px; }
  pre { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:12px 14px; overflow:auto; }
  pre code { padding:0; background:none; }
  .questions { margin:32px 0 0; }
  .questions-footer { border-top:1px solid var(--line); padding-top:16px; }
  fieldset { border:1px solid var(--line); border-radius:10px; padding:14px 18px; margin:16px 0; scroll-margin-top:20px; }
  legend { font-weight:700; padding:0 6px; }
  .opt { display:flex; gap:10px; align-items:flex-start; padding:8px 10px; border-radius:8px; cursor:pointer; }
  .opt:hover { background:var(--card); }
  .opt input { margin-top:7px; accent-color:var(--accent); }
  .opt .desc { color:var(--muted); font-size:14px; }
  .rec { font-size:12px; font-weight:700; color:var(--ok); border:1px solid var(--ok); border-radius:999px; padding:0 8px; margin-left:6px; white-space:nowrap; }
  .reason { color:var(--muted); font-size:14px; margin:8px 10px; }
  .note { display:block; margin:10px 0 0; font-size:14px; color:var(--muted); font-weight:600; }
  textarea { display:block; width:100%; min-height:64px; margin-top:4px; padding:8px 10px; font:inherit; font-size:15px; line-height:1.6; color:var(--fg); background:var(--bg); border:1px solid var(--line); border-radius:8px; }
  button { font:inherit; font-weight:700; color:#ffffff; background:var(--accent); border:0; border-radius:8px; padding:8px 20px; margin-top:14px; cursor:pointer; }
  button:disabled { opacity:.5; cursor:default; }
  button.clear { color:var(--muted); background:none; border:1px solid var(--line); font-weight:600; font-size:13px; padding:2px 12px; margin:4px 10px 0; }
  .reply { margin:12px 0 0; font-weight:700; }
  .unanswered { margin:12px 0 0; font-size:14px; color:var(--muted); }
  .unanswered a { font-weight:600; }
  .answer-status { margin:10px 0 0; }
  main img { cursor:zoom-in; }
  #zoom { position:fixed; inset:0; z-index:10; overflow:auto; background:rgba(0,0,0,.85); cursor:zoom-out; }
  #zoom img { display:block; max-width:none; margin:24px auto; background:#fff; }
`

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// Bots must not choose colors or run code; this is about appearance, not a hostile-input sanitizer.
export function sanitizeFragment(html) {
  const next = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|link|meta|base)\b[^>]*>/gi, '')
    .replace(/\s(?:style|on[a-z]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["']?)\s*javascript:[^"'\s>]*\2/gi, '$1="#"')
  return next === html ? next : sanitizeFragment(next)
}

function inline(text) {
  const codes = []
  return text
    .replace(/`([^`]+)`/g, (_, code) => `\u0000${codes.push(`<code>${escapeHtml(code)}</code>`) - 1}\u0000`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${escapeHtml(href)}">${label}</a>`)
    .replace(/\u0000(\d+)\u0000/g, (_, i) => codes[i])
}

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => inline(cell.trim()))
const ZOOM = `document.addEventListener('click', (e) => {
  const z = document.getElementById('zoom')
  if (z) return z.remove()
  if (e.target.tagName !== 'IMG' || !e.target.closest('main')) return
  const box = document.createElement('div')
  box.id = 'zoom'
  box.append(Object.assign(document.createElement('img'), { src: e.target.src, alt: e.target.alt }))
  document.body.append(box)
})
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.getElementById('zoom')?.remove() })`

const isTableRule = (line) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line)
const QUESTION_MARKER = /^[ \t]*\{\{question:([^{}\r\n]*)\}\}[ \t]*$/
const FENCE_OPEN = /^ {0,3}(?:(`{3,})[^`]*$|(~{3,}).*$)/
const stripInlineCode = (line) => line.replace(/`[^`]+`/g, '')

function endsInHtmlComment(text, inComment = false) {
  let pos = 0, open = inComment
  while (pos < text.length) {
    if (open) {
      const close = text.indexOf('-->', pos)
      if (close === -1) return true
      open = false
      pos = close + 3
    } else {
      const start = text.indexOf('<!--', pos)
      if (start === -1) return false
      if (text[start + 4] === '>') { pos = start + 5; continue }
      if (text.startsWith('->', start + 4)) { pos = start + 6; continue }
      open = true
      pos = start + 4
    }
  }
  return open
}

// shortcut: no nested lists, emphasis with *, or block quotes; add them when bots need them.
export function markdownToHtml(markdown, onQuestion) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n'), out = []
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const fence = FENCE_OPEN.exec(line)
    if (fence) {
      const mark = fence[1] || fence[2]
      const close = new RegExp(`^ {0,3}${mark[0]}{${mark.length},}[ \\t]*$`), code = []
      for (i++; i < lines.length && !close.test(lines[i]); i++) code.push(lines[i])
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`); i++; continue
    }
    const marker = onQuestion && QUESTION_MARKER.exec(line)
    if (marker) { out.push(onQuestion(marker[1])); i++; continue }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) { out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`); i++; continue }
    if (/^\s*</.test(line)) {
      const block = [line]
      let inComment = endsInHtmlComment(line, false)
      for (i++; inComment && i < lines.length; i++) {
        block.push(lines[i])
        inComment = endsInHtmlComment(lines[i], true)
      }
      out.push(block.join('\n')); continue
    }
    if (line.includes('|') && isTableRule(lines[i + 1] ?? '')) {
      const head = cells(line), rows = []
      for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i++) rows.push(cells(lines[i]))
      out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`)
      continue
    }
    const list = /^\s*([-*]|\d+\.)\s+/.exec(line)
    if (list) {
      const tag = /\d/.test(list[1]) ? 'ol' : 'ul', marker = tag === 'ol' ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/, items = []
      for (; i < lines.length && marker.test(lines[i]); i++) items.push(`<li>${inline(lines[i].replace(marker, ''))}</li>`)
      out.push(`<${tag}>${items.join('')}</${tag}>`); continue
    }
    const para = []
    let inComment = false
    for (; i < lines.length; i++) {
      const current = lines[i]
      if (inComment) {
        para.push(current)
        inComment = endsInHtmlComment(current, true)
        continue
      }
      if (!current.trim() || /^(#{1,6}\s|\s*<|\s*([-*]|\d+\.)\s)/.test(current) || FENCE_OPEN.test(current) || (onQuestion && QUESTION_MARKER.test(current)) || (current.includes('|') && isTableRule(lines[i + 1] ?? ''))) break
      para.push(inline(current))
      inComment = endsInHtmlComment(stripInlineCode(current), false)
    }
    out.push(`<p>${para.join('<br>')}</p>`)
  }
  return out.join('\n')
}

const pad = (n) => String(n).padStart(2, '0')
export const pageName = (id, date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${id.slice(0, 8)}.html`

function freshNonce(body = '') {
  let nonce = randomBytes(16).toString('hex')
  while (body.includes(nonce)) nonce = randomBytes(16).toString('hex')
  return nonce
}

// The worker serves the page at /items/<id>?token=... and accepts the answer next to it; a file:// copy cannot send.
const SCRIPT_KEYS = ['cannotSend', 'sending', 'sent', 'sentNotDelivered', 'delivering', 'savedOnly', 'sendFailed', 'sendUnreachable', 'unansweredLabel', 'questionShort', 'listSeparator']
const script = (questions, language, nonce) => `
const messages = ${JSON.stringify(Object.fromEntries(SCRIPT_KEYS.map((key) => [key, messages[language][key]])))}
const questions = ${JSON.stringify(questions.map((question, index) => ({ id: question.id, n: index + 1 })))}
const nonce = ${JSON.stringify(nonce)}
const t = (key, values) => messages[key].replace(/\\{(\\w+)\\}/g, (_, name) => values[name])
const form = document.currentScript.previousElementSibling
const main = form.closest('main') || document.body
const status = form.querySelector('[role="status"]'), button = form.querySelector('button[type="submit"]'), unanswered = form.querySelector('[data-role="unanswered"]')
const say = (text, tone) => { status.textContent = text; status.className = 'answer-status' + (tone ? ' ' + tone : '') }
const url = location.pathname.replace(/\\/$/, '') + '/answer' + location.search + '&lang=${language}'
const sendable = location.protocol === 'http:' && new URLSearchParams(location.search).has('token')
if (!sendable) { button.disabled = true; say(t('cannotSend'), 'warn') }
const qSelector = 'fieldset[data-inbox-q="' + nonce + '"]'
const box = (id) => main.querySelector(qSelector + '[data-question="' + CSS.escape(id) + '"]')
const radios = (id) => { const el = box(id); return el ? el.querySelectorAll('input[name="choice:' + CSS.escape(id) + '"]') : [] }
const checkedRadio = (id) => box(id)?.querySelector('input[name="choice:' + CSS.escape(id) + '"]:checked')
const noteArea = (id) => box(id)?.querySelector('textarea[name="note:' + CSS.escape(id) + '"]')
const overallArea = () => form.querySelector('textarea[name="note"]')
const updateUnanswered = () => {
  const missing = questions.filter((q) => !checkedRadio(q.id))
  if (!missing.length) { unanswered.hidden = true; unanswered.replaceChildren(); return }
  unanswered.hidden = false
  unanswered.replaceChildren(t('unansweredLabel') + ' ')
  missing.forEach((q, i) => {
    if (i > 0) unanswered.append(t('listSeparator'))
    const link = document.createElement('a')
    const target = box(q.id)
    link.href = '#' + (target?.id || ('question-' + q.id + '-' + nonce))
    link.textContent = t('questionShort', { n: q.n })
    link.addEventListener('click', (event) => {
      const el = box(q.id)
      if (!el) return
      event.preventDefault()
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    unanswered.append(link)
  })
}
updateUnanswered()
const show = (result) => {
  if (!result.answeredAt) return
  if (result.delivery?.ok) say(t('sent', { when: new Date(result.delivery.at).toLocaleString('${language}') }), 'ok')
  else if (result.delivery) say(t('sentNotDelivered', { error: result.delivery.error }), 'warn')
  else if (result.item) say(t('delivering'))
  else say(t('savedOnly'), 'warn')
}
let edited = false
const isAnswerControl = (target) => Boolean(target && (form.contains(target) || target.closest?.(qSelector)))
const onEdit = (event) => {
  if (!isAnswerControl(event.target)) return
  edited = true
  updateUnanswered()
}
main.addEventListener('input', onEdit)
main.addEventListener('change', onEdit)
main.addEventListener('click', (event) => {
  const clearButton = event.target.closest?.('button[data-clear]')
  const name = clearButton?.dataset?.clear
  if (!name || !name.startsWith('choice:') || !isAnswerControl(clearButton)) return
  for (const input of radios(name.slice(7))) input.checked = false
  edited = true
  updateUnanswered()
})
if (sendable) fetch(url).then((r) => r.ok ? r.json() : null).then((result) => {
  if (!result?.answer) return
  if (edited) return show(result)
  for (const [id, value] of Object.entries(result.answer.choices || {})) {
    const input = box(id)?.querySelector('input[name="choice:' + CSS.escape(id) + '"][value="' + CSS.escape(value) + '"]')
    if (input) input.checked = true
  }
  for (const [id, value] of Object.entries(result.answer.notes || {})) {
    const area = noteArea(id)
    if (area) area.value = value
  }
  overallArea().value = result.answer.note || ''
  updateUnanswered()
  show(result)
}).catch(() => {})
form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const answer = { choices: {}, notes: {}, note: overallArea().value, version: Number(form.dataset.version) }
  for (const q of questions) {
    const chosen = checkedRadio(q.id)
    if (chosen) answer.choices[q.id] = chosen.value
    const area = noteArea(q.id)
    if (area) answer.notes[q.id] = area.value
  }
  button.disabled = true; say(t('sending'))
  try {
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(answer) })
    const result = await response.json()
    if (!response.ok) say(t('sendFailed', { error: result.error }), 'warn'); else show(result)
  } catch (error) { say(t('sendUnreachable', { error: error.message }), 'warn') }
  finally { button.disabled = false }
})
`

function renderQuestion(question, index, language, nonce) {
  const t = translator(language)
  const id = escapeHtml(question.id)
  return `  <fieldset class="question" id="question-${id}-${nonce}" data-question="${id}" data-inbox-q="${nonce}">
    <legend>${escapeHtml(t('question', { n: index + 1, text: question.text }))}</legend>
${question.options.map((option) => `    <label class="opt"><input type="radio" name="choice:${id}" value="${option.id}"><span><strong>${option.id}</strong>: ${escapeHtml(option.label)}${option.recommended ? ` <span class="rec">${t('recommended')}</span>` : ''}${option.description ? `<div class="desc">${escapeHtml(option.description)}</div>` : ''}</span></label>`).join('\n')}
${question.reason ? `    <p class="reason">${escapeHtml(t('reason', { reason: question.reason }))}</p>\n` : ''}    <button type="button" class="clear" data-clear="choice:${id}">${t('clearChoice')}</button>
    <label class="note">${t('note')}<textarea name="note:${id}" rows="2"></textarea></label>
  </fieldset>`
}

export function renderQuestions(questions, language, version = 1, placed = new Set(), nonce = freshNonce()) {
  const t = translator(language)
  const remaining = questions.map((question, index) => ({ question, index })).filter(({ question }) => !placed.has(question.id))
  const block = remaining.map(({ question, index }) => renderQuestion(question, index, language, nonce)).join('\n')
  const heading = remaining.length ? `  <h2>${t('decide')}</h2>\n${block}\n` : ''
  const formClass = remaining.length ? 'questions' : 'questions questions-footer'
  return `<form class="${formClass}" data-version="${version}" data-inbox-form="${nonce}">
${heading}  <label class="note">${t('overallNote')}<textarea name="note" rows="3"></textarea></label>
  <p class="unanswered" data-role="unanswered" hidden></p>
  <button type="submit">${t('send')}</button>
  <p class="answer-status" role="status"></p>
</form>
<script>${script(questions, language, nonce)}</script>`
}

// Inline question markers are swapped for a per-render random placeholder before sanitization,
// so sanitizeFragment runs unchanged on the body and body text cannot forge a question box.
function renderBody(body, format, questions, language, nonce) {
  if (format !== 'markdown') return { content: sanitizeFragment(body), placed: new Set() }
  const byId = new Map((questions ?? []).map((question, index) => [question.id, { question, index }]))
  const placed = new Set(), slots = []
  const token = (i) => `<!--inbox-q:${nonce}:${i}-->`
  const rawHtml = markdownToHtml(body, (id) => {
    if (!byId.has(id)) throw failure('unknownQuestionMarker', { id })
    if (placed.has(id)) throw failure('duplicateQuestionMarker', { id })
    placed.add(id)
    return token(slots.push(byId.get(id)) - 1)
  })
  let content = sanitizeFragment(rawHtml)
  for (let i = 0; i < slots.length; i++) {
    const marker = token(i), at = content.indexOf(marker)
    if (at === -1) { placed.delete(slots[i].question.id); continue }
    const html = renderQuestion(slots[i].question, slots[i].index, language, nonce)
    content = content.slice(0, at) + html + content.slice(at + marker.length)
  }
  return { content, placed }
}

export function renderPage({ title, bot, createdAt, summary, body, format, questions, replyItem, living, language, version = 1 }) {
  const t = translator(language)
  const date = new Date(createdAt)
  const when = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  const nonce = freshNonce(body)
  const { content, placed } = renderBody(body, format, questions, language, nonce)
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">${living ? escapeHtml(t('pageMeta', { bot, when, version })) : `${escapeHtml(bot)} · ${when}${version > 1 ? ` · ${t('version', { version })}` : ''}`}</div>
  <div class="ask">
    <div class="label">${living ? t('currentSummary') : t('conclusion')}</div>
${summary.split('\n').filter((l) => l.trim()).map((l) => `    <p>${escapeHtml(l)}</p>`).join('\n')}
${questions?.length ? `    <p class="ask-hint">${escapeHtml(t('questionsInBody', { count: questions.length }))}</p>\n` : ''}${replyItem ? `    <p class="reply">${t('replyOnItem', { item: replyItem })}</p>\n` : ''}  </div>
${content}
${questions?.length ? renderQuestions(questions, language, version, placed, nonce) + '\n' : ''}</main>
<script>${ZOOM}</script>
</body>
</html>
`
}
