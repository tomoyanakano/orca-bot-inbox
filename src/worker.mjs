import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const directory = async (orca) => {
  const configured = await orca.settings.get('inboxDirectory')
  const value = typeof configured === 'string' && configured.trim() ? configured.trim() : '~/.orca/inbox'
  return path.resolve(value === '~' ? os.homedir() : value.startsWith('~/') ? path.join(os.homedir(), value.slice(2)) : value)
}
const filename = async (orca, id) => {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Invalid item ID')
  return path.join(await directory(orca), `${id}.json`)
}
const load = async (orca, id) => JSON.parse(await fs.readFile(await filename(orca, id), 'utf8'))
const save = async (orca, item) => {
  const target = await filename(orca, item.id)
  const temp = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
  await fs.writeFile(temp, JSON.stringify(item, null, 2) + '\n', { flag: 'wx' })
  await fs.rename(temp, target)
}
export default function activate(orca) {
  orca.panels.handle('inbox.list', async () => {
    const dir = await directory(orca)
    await fs.mkdir(dir, { recursive: true })
    const names = (await fs.readdir(dir)).filter((name) => /^[a-zA-Z0-9_-]+\.json$/.test(name))
    const items = [], errors = []
    for (const name of names) {
      try { const item = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')); if (item.id !== name.slice(0, -5)) throw new Error('ID does not match filename'); items.push(item) }
      catch (error) { errors.push(`${name}: ${error.message}`) }
    }
    items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return { items, errors }
  })
  orca.panels.handle('inbox.change', async (input) => {
    const item = await load(orca, input.id)
    if (input.read !== undefined) item.read = input.read
    if (input.status && ['open', 'answered', 'done'].includes(input.status)) item.status = input.status
    if (input.index !== undefined) {
      const question = item.questions?.[input.index]
      if (!question || !question.options.includes(input.answer)) throw new Error('Invalid answer')
      item.answers = { ...item.answers, [input.index]: input.answer }
      item.status = 'answered'; item.delivery = 'pending'
    }
    await save(orca, item); return { item }
  })
  orca.panels.handle('inbox.open', async ({ id }) => {
    const item = await load(orca, id)
    if (item.url) {
      const url = new URL(item.url)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Only HTTP(S) URLs are supported')
      await run('orca', ['tab', 'create', '--url', url.href, '--focus', '--json'])
      return {}
    }
    if (item.htmlPath) return { html: await fs.readFile(item.htmlPath, 'utf8') }
    throw new Error('No URL or HTML file')
  })
  orca.panels.handle('inbox.send', async ({ id }) => {
    const item = await load(orca, id)
    if (!item.questions?.length || item.questions.some((_, i) => !item.answers?.[i])) throw new Error('Answer every question first')
    const body = item.questions.map((q, i) => `${q.ask}\nAnswer: ${item.answers[i]}`).join('\n\n')
    const args = ['orchestration', 'send', '--to', `bot:${item.bot}`, '--type', 'handoff', '--subject', `Inbox: ${item.title}`, '--body', body, '--json']
    if (item.item) args.push('--item', String(item.item))
    try { await run('orca', args); item.delivery = 'sent' }
    catch (error) { item.delivery = `failed: ${error.stderr || error.message}` }
    await save(orca, item); return { item }
  })
}
