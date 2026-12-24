import { promises as fs, watch } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { deliver, startAnswerServer } from './answers.mjs'
import { answerable, normalizeAnswer } from './questions.mjs'
import { append, load, resolveDir, statePath } from './state.mjs'
import { resolveLanguage, saveChoice } from './language.mjs'
import { explain, failure, translator } from './messages.mjs'
import { isPast, staleReason } from './lifecycle.mjs'

const run = promisify(execFile)
let watcher, timer, settingSubscription, answerServer
let generation = 0
let automationCache
let languageApplied = Promise.resolve()
// One `orca automations list` per minute is enough to tell whether a Living page missed its run.
async function automations() {
  if (automationCache && Date.now() - automationCache.at < 60_000) return automationCache.list
  const list = await run('orca', ['automations', 'list', '--json']).then(({ stdout }) => JSON.parse(stdout).result?.automations, () => undefined)
  automationCache = { at: Date.now(), list: Array.isArray(list) ? list : undefined }
  return automationCache.list
}
const directory = async (orca) => {
  const configured = await orca.settings.get('inboxDirectory')
  return resolveDir(typeof configured === 'string' && configured.trim() ? configured.trim() : '~/.orca/inbox')
}
const language = async (orca) => resolveLanguage(await orca.settings.get('language'))
async function applyLanguage(orca) {
  const [dir, setting] = await Promise.all([directory(orca), orca.settings.get('language')])
  await saveChoice(dir, setting).catch((error) => orca.log(`Inbox language copy failed: ${error.message}`))
  await orca.host?.call('statusBar.update', { id: 'bot-inbox', tooltip: translator(resolveLanguage(setting))('statusBar') })
}
async function submitAnswer(dir, id, input, t) {
  const item = await load(dir, id)
  if (!answerable(item.questions)) throw failure('noQuestions')
  if ((input?.version ?? 1) !== (item.version ?? 1)) throw failure('pageReplaced')
  const answer = normalizeAnswer(item.questions, input), answeredAt = new Date().toISOString(), answerId = randomUUID()
  await append(dir, id, { answer, answeredAt, answerId, status: 'answered' })
  if (item.item) await append(dir, id, { delivery: { ...(await deliver(item, answer, t)), answerId } })
  return answerStatus(await load(dir, id))
}
// Only pages the CLI rendered (they carry linkToken and have no scripts in the body) are served, and only to their own token.
async function servedPage(dir, item, token) {
  if (typeof item.linkToken !== 'string' || (token !== undefined && token !== item.linkToken) || typeof item.htmlPath !== 'string') return false
  const [pages, file] = await Promise.all([fs.realpath(path.join(dir, 'pages')), fs.realpath(item.htmlPath)]).catch(() => [])
  return !!file && file.startsWith(pages + path.sep)
}
const answerStatus = (item) => ({ answer: item.answer, answeredAt: item.answeredAt, delivery: item.delivery, item: item.item })
async function startWatching(orca) {
  const version = ++generation
  const dir = await directory(orca)
  await fs.mkdir(statePath(dir), { recursive: true })
  if (version !== generation) return
  watcher?.forEach((entry) => entry.close())
  const changed = (_event, name) => {
    if (name && !String(name).endsWith('.json')) return
    clearTimeout(timer)
    timer = setTimeout(() => orca.panels.post('inbox.changed', {}), 75)
  }
  watcher = [watch(dir, { persistent: false }, changed), watch(statePath(dir), { persistent: false }, changed)]
  for (const entry of watcher) entry.on('error', (error) => orca.log(`Inbox watch failed: ${error.message}`))
}
export function deactivate() {
  generation++
  clearTimeout(timer)
  watcher?.forEach((entry) => entry.close())
  settingSubscription?.dispose()
  answerServer?.close()
  watcher = answerServer = automationCache = undefined
}
export default function activate(orca) {
  const ensureWatch = () => startWatching(orca).catch((error) => orca.log(`Inbox watch failed: ${error.message}`))
  // One at a time, so that a slow earlier write cannot replace a later choice.
  const ensureLanguage = () => (languageApplied = languageApplied.then(() => applyLanguage(orca)).catch((error) => orca.log(`Inbox language failed: ${error.message}`)))
  void ensureLanguage()
  settingSubscription = orca.settings.onDidChange?.(() => { void Promise.all([ensureWatch(), ensureLanguage()]).then(() => orca.panels.post('inbox.changed', {})) })
  const handle = (name, run) => orca.panels.handle(name, async (input) => {
    const lang = await language(orca), t = translator(lang)
    try { return await run(input, t, lang) } catch (error) { throw new Error(explain(error, t)) }
  })
  const forPage = async (id, token) => {
    const dir = await directory(orca), item = await load(dir, id)
    return { dir, item, ok: await servedPage(dir, item, token) }
  }
  answerServer = startAnswerServer({
    allowed: async (id, token) => (await forPage(id, token)).ok,
    page: async (id) => fs.readFile((await forPage(id)).item.htmlPath, 'utf8'),
    status: async (id) => answerStatus((await forPage(id)).item),
    submit: async (id, input, t) => submitAnswer(await directory(orca), id, input, t),
    log: orca.log,
    language: () => language(orca)
  })
  handle('inbox.list', async (_input, t, lang) => {
    const dir = await directory(orca)
    if (!watcher) await ensureWatch()
    await fs.mkdir(dir, { recursive: true })
    const names = (await fs.readdir(dir)).filter((name) => /^[a-zA-Z0-9_-]+\.json$/.test(name))
    const items = [], errors = []
    for (const name of names) {
      try { items.push(await load(dir, name.slice(0, -5))) }
      catch (error) { errors.push(`${name}: ${explain(error, t)}`) }
    }
    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    const known = items.some((item) => item.kind === 'living' && item.automation) ? await automations() : undefined
    const now = Date.now()
    return {
      items: items.map((item) => {
        const automation = known?.find((entry) => entry.id === item.automation), stale = staleReason(item, known, t, now)
        return { ...item, past: isPast(item, now), ...(stale ? { stale } : {}), ...(automation ? { automationName: automation.name } : {}) }
      }),
      errors,
      language: lang
    }
  })
  handle('inbox.change', async (input) => {
    const dir = await directory(orca), item = await load(dir, input.id), event = {}
    if (input.read !== undefined) { event.read = Boolean(input.read); if (event.read) event.readAt = new Date().toISOString() }
    if (input.status && ['open', 'answered', 'done'].includes(input.status)) event.status = input.status
    await append(dir, item.id, event)
    return { item: await load(dir, item.id) }
  })
  handle('inbox.open', async ({ id }) => {
    const dir = await directory(orca), item = await load(dir, id)
    let url
    if (item.url) {
      url = new URL(item.url)
      if (!['https:', 'http:'].includes(url.protocol)) throw failure('urlScheme')
    } else if (item.htmlPath) {
      await fs.access(item.htmlPath)
      url = new URL(await servedPage(dir, item) ? await answerServer.url(item.id, item.linkToken) : pathToFileURL(path.resolve(item.htmlPath)))
    } else throw failure('nothingToOpen')
    await run('orca', ['tab', 'create', '--url', url.href, '--focus', '--json'])
    return {}
  })
}
