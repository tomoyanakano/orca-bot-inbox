#!/usr/bin/env node
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

try {
  const args = process.argv.slice(2), values = {}
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i].startsWith('--') || !args[i + 1]) throw new Error('Expected --name value pairs')
    values[args[i].slice(2)] = args[i + 1]
  }
  const allowed = ['bot', 'kind', 'title', 'url', 'html-path', 'item', 'questions', 'dir']
  if (Object.keys(values).some((key) => !allowed.includes(key))) throw new Error('Unknown option')
  if (!values.bot || !values.title || !['decision', 'report', 'design'].includes(values.kind)) throw new Error('Required: --bot NAME --kind decision|report|design --title TITLE')
  if (Boolean(values.url) === Boolean(values['html-path'])) throw new Error('Specify exactly one of --url and --html-path')
  if (values.url && !['https:', 'http:'].includes(new URL(values.url).protocol)) throw new Error('URL must use HTTP(S)')
  const questions = values.questions ? JSON.parse(values.questions) : undefined
  if (values.kind === 'decision' && (!Array.isArray(questions) || !questions.length || questions.some((q) => !q.ask || !Array.isArray(q.options) || !q.options.length || q.options.some((o) => typeof o !== 'string') || (q.recommended && !q.options.includes(q.recommended))))) throw new Error('Decision requires valid --questions JSON')
  if (values.kind !== 'decision' && questions) throw new Error('Questions are only valid for decisions')
  if (values.item && !/^[1-9][0-9]*$/.test(values.item)) throw new Error('Item must be a positive number')
  const id = randomUUID(), item = { id, bot: values.bot, kind: values.kind, title: values.title, createdAt: new Date().toISOString(), ...(values.url ? { url: values.url } : { htmlPath: path.resolve(values['html-path']) }), ...(values.item ? { item: Number(values.item) } : {}), ...(questions ? { questions } : {}), status: 'open', read: false, answers: {} }
  const configured = values.dir || process.env.ORCA_INBOX_DIR || '~/.orca/inbox'
  const dir = path.resolve(configured.startsWith('~/') ? path.join(os.homedir(), configured.slice(2)) : configured)
  await fs.mkdir(dir, { recursive: true })
  const temp = path.join(dir, `.${id}.tmp`)
  await fs.writeFile(temp, JSON.stringify(item, null, 2) + '\n', { flag: 'wx' })
  await fs.rename(temp, path.join(dir, `${id}.json`))
  console.log(id)
} catch (error) { console.error(error.message); process.exitCode = 1 }
