#!/usr/bin/env node
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pageName, renderPage } from './inbox-page.mjs'
import { normalizeQuestions } from '../src/questions.mjs'
import { pageUrl } from '../src/link.mjs'
import { pathToFileURL } from 'node:url'

try {
  const args = process.argv.slice(2), values = {}
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i].startsWith('--') || !args[i + 1]) throw new Error('Expected --name value pairs')
    values[args[i].slice(2)] = args[i + 1]
  }
  const allowed = ['bot', 'kind', 'title', 'summary', 'url', 'html-path', 'body-path', 'item', 'dir', 'questions-path']
  if (Object.keys(values).some((key) => !allowed.includes(key))) throw new Error('Unknown option')
  if (!values.bot || !values.title || !values.summary?.trim() || !['decision', 'report', 'design'].includes(values.kind)) throw new Error('Required: --bot NAME --kind decision|report|design --title TITLE --summary SUMMARY')
  if (['url', 'html-path', 'body-path'].filter((key) => values[key]).length !== 1) throw new Error('Specify exactly one of --url, --html-path and --body-path')
  const format = values['body-path'] && ({ '.md': 'markdown', '.markdown': 'markdown', '.html': 'html', '.htm': 'html' })[path.extname(values['body-path']).toLowerCase()]
  if (values['body-path'] && !format) throw new Error('--body-path must end in .md or .html')
  if (values.url && !['https:', 'http:'].includes(new URL(values.url).protocol)) throw new Error('URL must use HTTP(S)')
  if (values.kind === 'decision' && !values.item) throw new Error('Decision requires --item')
  if (values.item && !/^[1-9][0-9]*$/.test(values.item)) throw new Error('Item must be a positive number')
  const configured = values.dir || process.env.ORCA_INBOX_DIR || '~/.orca/inbox'
  const dir = path.resolve(configured.startsWith('~/') ? path.join(os.homedir(), configured.slice(2)) : configured)
  if (values['questions-path'] && !format) throw new Error('--questions-path needs --body-path: questions are answered in the Inbox page')
  let questions
  if (values['questions-path']) {
    try { questions = normalizeQuestions(JSON.parse(await fs.readFile(values['questions-path'], 'utf8'))) }
    catch (error) { throw new Error(`--questions-path: ${error.message}`) }
  }
  const id = randomUUID(), now = new Date(), summary = values.summary.trim()
  let htmlPath = values['html-path'] && path.resolve(values['html-path']), linkToken
  if (format) {
    linkToken = randomUUID()
    const body = await fs.readFile(values['body-path'], 'utf8')
    htmlPath = path.join(dir, 'pages', pageName(id, now))
    await fs.mkdir(path.dirname(htmlPath), { recursive: true })
    await fs.writeFile(htmlPath, renderPage({ title: values.title, bot: values.bot, createdAt: now, summary, body, format, questions, replyItem: values.kind === 'decision' && !questions ? values.item : undefined }), { flag: 'wx' })
  }
  const item = { id, bot: values.bot, kind: values.kind, title: values.title, summary, createdAt: now.toISOString(), ...(values.url ? { url: values.url } : { htmlPath }), ...(values.item ? { item: Number(values.item) } : {}), ...(questions ? { questions } : {}), ...(linkToken ? { linkToken } : {}), status: 'open', read: false }
  await fs.mkdir(dir, { recursive: true })
  const temp = path.join(dir, `.${id}.tmp`)
  await fs.writeFile(temp, JSON.stringify(item, null, 2) + '\n', { flag: 'wx' })
  await fs.rename(temp, path.join(dir, `${id}.json`))
  const link = linkToken ? pageUrl(id, linkToken) : values.url || pathToFileURL(htmlPath).href
  // Line 1 stays the ID for existing callers; line 3 is ready to paste into an Orca item comment.
  console.log(`${id}\n${link}\n[Bot Inbox で「${values.title.replace(/[[\]\\]/g, '\\$&')}」を開く](${link})`)
} catch (error) { console.error(error.message); process.exitCode = 1 }
