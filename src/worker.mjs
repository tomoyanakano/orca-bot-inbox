import { promises as fs, watch } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { deliver, startAnswerServer } from './answers.mjs'
import { answerable, normalizeAnswer } from './questions.mjs'

const run = promisify(execFile)
let watcher, timer, settingSubscription, answerServer
let generation = 0
const directory = async (orca) => {
  const configured = await orca.settings.get('inboxDirectory')
  const value = typeof configured === 'string' && configured.trim() ? configured.trim() : '~/.orca/inbox'
  return path.resolve(value === '~' ? os.homedir() : value.startsWith('~/') ? path.join(os.homedir(), value.slice(2)) : value)
}
const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)
const entryPath = (dir, id) => {
  if (!validId(id)) throw new Error('Invalid item ID')
  return path.join(dir, `${id}.json`)
}
const statePath = (dir) => path.join(dir, '.state')
async function load(dir, id) {
  const item = JSON.parse(await fs.readFile(entryPath(dir, id), 'utf8'))
  if (item.id !== id) throw new Error('ID does not match filename')
  const stateDir = statePath(dir)
  const files = await fs.readdir(stateDir).catch((error) => error.code === 'ENOENT' ? [] : Promise.reject(error))
  for (const name of files.filter((name) => name.startsWith(`${id}.`) && name.endsWith('.json')).sort()) {
    const event = JSON.parse(await fs.readFile(path.join(stateDir, name), 'utf8'))
    if (event.read !== undefined) item.read = event.read
    if (event.status !== undefined) item.status = event.status
    if (event.answer !== undefined) { item.answer = event.answer; item.answeredAt = event.answeredAt; item.answerId = event.answerId; delete item.delivery }
    if (event.delivery !== undefined && event.delivery.answerId === item.answerId) item.delivery = event.delivery
  }
  return item
}
async function append(dir, id, event) {
  const stateDir = statePath(dir)
  await fs.mkdir(stateDir, { recursive: true })
  const name = `${id}.${String(Date.now()).padStart(16, '0')}.${randomUUID()}`
  const temp = path.join(stateDir, `${name}.tmp`)
  await fs.writeFile(temp, JSON.stringify(event) + '\n', { flag: 'wx' })
  await fs.rename(temp, path.join(stateDir, `${name}.json`))
}
async function submitAnswer(dir, id, input) {
  const item = await load(dir, id)
  if (!answerable(item.questions)) throw new Error('This item has no questions to answer')
  const answer = normalizeAnswer(item.questions, input), answeredAt = new Date().toISOString(), answerId = randomUUID()
  await append(dir, id, { answer, answeredAt, answerId, status: 'answered' })
  if (item.item) await append(dir, id, { delivery: { ...(await deliver(item, answer)), answerId } })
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
  watcher = answerServer = undefined
}
export default function activate(orca) {
  const ensureWatch = () => startWatching(orca).catch((error) => orca.log(`Inbox watch failed: ${error.message}`))
  settingSubscription = orca.settings.onDidChange?.(() => { void ensureWatch().then(() => orca.panels.post('inbox.changed', {})) })
  const forPage = async (id, token) => {
    const dir = await directory(orca), item = await load(dir, id)
    return { dir, item, ok: await servedPage(dir, item, token) }
  }
  answerServer = startAnswerServer({
    allowed: async (id, token) => (await forPage(id, token)).ok,
    page: async (id) => fs.readFile((await forPage(id)).item.htmlPath, 'utf8'),
    status: async (id) => answerStatus((await forPage(id)).item),
    submit: async (id, input) => submitAnswer(await directory(orca), id, input),
    log: orca.log
  })
  orca.panels.handle('inbox.list', async () => {
    const dir = await directory(orca)
    if (!watcher) await ensureWatch()
    await fs.mkdir(dir, { recursive: true })
    const names = (await fs.readdir(dir)).filter((name) => /^[a-zA-Z0-9_-]+\.json$/.test(name))
    const items = [], errors = []
    for (const name of names) {
      try { items.push(await load(dir, name.slice(0, -5))) }
      catch (error) { errors.push(`${name}: ${error.message}`) }
    }
    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return { items, errors }
  })
  orca.panels.handle('inbox.change', async (input) => {
    const dir = await directory(orca), item = await load(dir, input.id), event = {}
    if (input.read !== undefined) event.read = Boolean(input.read)
    if (input.status && ['open', 'answered', 'done'].includes(input.status)) event.status = input.status
    await append(dir, item.id, event)
    return { item: await load(dir, item.id) }
  })
  orca.panels.handle('inbox.open', async ({ id }) => {
    const dir = await directory(orca), item = await load(dir, id)
    let url
    if (item.url) {
      url = new URL(item.url)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Only HTTP(S) URLs are supported')
    } else if (item.htmlPath) {
      await fs.access(item.htmlPath)
      url = new URL(await servedPage(dir, item) ? await answerServer.url(item.id, item.linkToken) : pathToFileURL(path.resolve(item.htmlPath)))
    } else throw new Error('No URL or HTML file')
    await run('orca', ['tab', 'create', '--url', url.href, '--focus', '--json'])
    return {}
  })
}
