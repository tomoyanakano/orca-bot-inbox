import { promises as fs, watch } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
let watcher, timer, settingSubscription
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
    if (event.index !== undefined) item.answers = { ...item.answers, [event.index]: event.answer }
    if (event.delivery !== undefined) item.delivery = event.delivery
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
  watcher = undefined
}
export default function activate(orca, runCommand = run) {
  const sending = new Set()
  const ensureWatch = () => startWatching(orca).catch((error) => orca.log(`Inbox watch failed: ${error.message}`))
  settingSubscription = orca.settings.onDidChange?.(() => { void ensureWatch().then(() => orca.panels.post('inbox.changed', {})) })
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
  const send = async (dir, item) => {
    if (sending.has(item.id)) throw new Error('Already sending')
    if (!item.questions?.length || item.questions.some((_, i) => !item.answers?.[i])) throw new Error('Answer every question first')
    sending.add(item.id)
    try {
      const body = item.questions.map((q, i) => `${q.ask}\nAnswer: ${item.answers[i]}`).join('\n\n')
      const args = ['orchestration', 'send', '--to', `bot:${item.bot}`, '--type', 'handoff', '--subject', `Inbox: ${item.title}`, '--body', body, '--json']
      if (item.item) args.push('--item', String(item.item))
      let delivery
      try { await runCommand('orca', args); delivery = 'sent' }
      catch (error) { delivery = `failed: ${error.stderr || error.message}` }
      await append(dir, item.id, { delivery, status: delivery === 'sent' ? 'answered' : 'open' })
      return { item: await load(dir, item.id) }
    } finally { sending.delete(item.id) }
  }
  orca.panels.handle('inbox.change', async (input) => {
    const dir = await directory(orca), item = await load(dir, input.id), event = {}
    if (input.read !== undefined) event.read = Boolean(input.read)
    if (input.status && ['open', 'answered', 'done'].includes(input.status)) event.status = input.status
    if (input.index !== undefined) {
      const question = item.questions?.[input.index]
      if (!question || !question.options.includes(input.answer)) throw new Error('Invalid answer')
      event.index = input.index; event.answer = input.answer; event.status = 'open'; event.delivery = 'draft'
    }
    await append(dir, item.id, event)
    const updated = await load(dir, item.id)
    if (input.index !== undefined && updated.questions?.length === 1) return send(dir, updated)
    return { item: updated }
  })
  orca.panels.handle('inbox.open', async ({ id }) => {
    const dir = await directory(orca), item = await load(dir, id)
    let url
    if (item.url) {
      url = new URL(item.url)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Only HTTP(S) URLs are supported')
    } else if (item.htmlPath) {
      await fs.access(item.htmlPath)
      url = pathToFileURL(path.resolve(item.htmlPath))
    } else throw new Error('No URL or HTML file')
    await run('orca', ['tab', 'create', '--url', url.href, '--focus', '--json'])
    return {}
  })
  orca.panels.handle('inbox.send', async ({ id }) => {
    const dir = await directory(orca)
    return send(dir, await load(dir, id))
  })
}
