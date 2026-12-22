#!/usr/bin/env node
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pageName, renderPage } from './inbox-page.mjs'
import { answerable, normalizeQuestions } from '../src/questions.mjs'
import { pageUrl } from '../src/link.mjs'
import { pathToFileURL } from 'node:url'
import { append, load, resolveDir } from '../src/state.mjs'

try {
  const args = process.argv.slice(2)
  let values = {}
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i].startsWith('--') || !args[i + 1]) throw new Error('Expected --name value pairs')
    values[args[i].slice(2)] = args[i + 1]
  }
  const allowed = ['bot', 'kind', 'title', 'summary', 'url', 'html-path', 'body-path', 'item', 'dir', 'questions-path', 'key', 'automation', 'stale-after', 'replace']
  if (Object.keys(values).some((key) => !allowed.includes(key))) throw new Error('Unknown option')
  const dir = resolveDir(values.dir || process.env.ORCA_INBOX_DIR || '~/.orca/inbox')
  const replaced = values.replace && await load(dir, values.replace)
  if (replaced) {
    if (replaced.kind === 'living') throw new Error('Living pages are updated with --kind living --key, not --replace')
    if (values.kind && values.kind !== replaced.kind) throw new Error(`--replace cannot change the kind (${replaced.kind})`)
    if (values.url || replaced.url) throw new Error('--replace works on pages: use --body-path or --html-path, on an entry without --url')
    if (values['html-path'] && replaced.questions) throw new Error('This entry has questions, which need --body-path')
    const { kind, title, summary, item } = replaced
    values = { kind, title, summary, ...(item ? { item: String(item) } : {}), ...values }
  }
  if (!values.bot || !values.title || !values.summary?.trim() || !['decision', 'report', 'design', 'living'].includes(values.kind)) throw new Error('Required: --bot NAME --kind decision|report|design|living --title TITLE --summary SUMMARY')
  if (['url', 'html-path', 'body-path'].filter((key) => values[key]).length !== 1) throw new Error('Specify exactly one of --url, --html-path and --body-path')
  const format = values['body-path'] && ({ '.md': 'markdown', '.markdown': 'markdown', '.html': 'html', '.htm': 'html' })[path.extname(values['body-path']).toLowerCase()]
  if (values['body-path'] && !format) throw new Error('--body-path must end in .md or .html')
  if (values.url && !['https:', 'http:'].includes(new URL(values.url).protocol)) throw new Error('URL must use HTTP(S)')
  if (values.kind === 'decision' && !values.item) throw new Error('Decision requires --item')
  if (values.item && !/^[1-9][0-9]*$/.test(values.item)) throw new Error('Item must be a positive number')
  const living = values.kind === 'living'
  if (living) {
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(values.key ?? '')) throw new Error('Living requires --key of lowercase letters, digits and -')
    if (!format && !values['html-path']) throw new Error('Living requires --body-path or --html-path: its link must stay the same across updates')
    if (values['questions-path']) throw new Error('Living pages take no questions; ask in a decision page and link it')
    if (values.automation && !/^[a-zA-Z0-9_-]{1,80}$/.test(values.automation)) throw new Error('--automation must be an Orca automation ID')
    if (values['stale-after'] && !/^[1-9][0-9]{0,3}$/.test(values['stale-after'])) throw new Error('--stale-after must be a number of hours')
  } else if (values.key || values.automation || values['stale-after']) throw new Error('--key, --automation and --stale-after are only for --kind living')
  if (values['questions-path'] && !format) throw new Error('--questions-path needs --body-path: questions are answered in the Inbox page')
  let questions = answerable(replaced?.questions) ? replaced.questions : undefined
  if (values['questions-path']) {
    try { questions = normalizeQuestions(JSON.parse(await fs.readFile(values['questions-path'], 'utf8'))) }
    catch (error) { throw new Error(`--questions-path: ${error.message}`) }
  }
  const id = replaced?.id ?? (living ? `living-${values.key}` : randomUUID()), now = new Date(), summary = values.summary.trim()
  const existing = living ? await load(dir, id).catch((error) => error.code === 'ENOENT' ? undefined : Promise.reject(error)) : replaced
  if (existing && existing.bot !== values.bot) throw new Error(`${id} belongs to ${existing.bot}; only its owner can update it`)
  const version = existing ? (existing.version ?? 1) + 1 : 1
  const livingFields = living ? { updatedAt: now.toISOString(), ...(values.automation ? { automation: values.automation } : {}), ...(values['stale-after'] ? { staleAfterHours: Number(values['stale-after']) } : {}) } : {}
  let htmlPath = values['html-path'] && path.resolve(values['html-path']), linkToken = existing?.linkToken
  if (format) {
    linkToken ??= randomUUID()
    const body = await fs.readFile(values['body-path'], 'utf8')
    htmlPath = path.join(dir, 'pages', existing || living ? `${id}-${now.getTime()}.html` : pageName(id, now))
    await fs.mkdir(path.dirname(htmlPath), { recursive: true })
    await fs.writeFile(htmlPath, renderPage({ title: values.title, bot: values.bot, createdAt: now, summary, body, format, questions, replyItem: values.kind === 'decision' && !questions ? values.item : undefined, living, version }), { flag: 'wx' })
  } else if (existing || living) {
    // The source is overwritten by its next run, so each version keeps its own copy, served as is.
    linkToken ??= randomUUID()
    const copy = path.join(dir, 'pages', `${id}-${now.getTime()}.html`)
    await fs.mkdir(path.dirname(copy), { recursive: true })
    await fs.copyFile(htmlPath, copy, fs.constants.COPYFILE_EXCL)
    htmlPath = copy
  }
  if (existing) {
    const reopened = replaced ? { status: replaced.answer && !values['questions-path'] ? 'answered' : 'open' } : {}
    await append(dir, id, { ...reopened, content: { title: values.title, summary, htmlPath, linkToken, updatedAt: now.toISOString(), ...livingFields, ...(values['questions-path'] ? { questions } : {}), ...(values.item ? { item: Number(values.item) } : {}) }, read: false })
    if (living && existing.status === 'done') console.error(`${id} was put away in the panel; it stays out of the list. Stop its automation if it is no longer needed.`)
  } else {
    const item = { id, bot: values.bot, kind: values.kind, title: values.title, summary, createdAt: now.toISOString(), ...livingFields, ...(values.url ? { url: values.url } : { htmlPath }), ...(values.item ? { item: Number(values.item) } : {}), ...(questions ? { questions } : {}), ...(linkToken ? { linkToken } : {}), status: 'open', read: false }
    await fs.mkdir(dir, { recursive: true })
    const temp = path.join(dir, `.${id}.${randomUUID()}.tmp`)
    await fs.writeFile(temp, JSON.stringify(item, null, 2) + '\n', { flag: 'wx' })
    if (!living) await fs.rename(temp, path.join(dir, `${id}.json`))
    else {
      // link, not rename: two first runs of the same Living key must not overwrite each other.
      try { await fs.link(temp, path.join(dir, `${id}.json`)) }
      catch (error) { throw error.code === 'EEXIST' ? new Error(`${id} was created at the same time; run again to update it`) : error }
      finally { await fs.unlink(temp) }
    }
  }
  const link = linkToken ? pageUrl(id, linkToken) : values.url || pathToFileURL(htmlPath).href
  // Line 1 stays the ID for existing callers; line 3 is ready to paste into an Orca item comment.
  console.log(`${id}\n${link}\n[Bot Inbox で「${values.title.replace(/[[\]\\]/g, '\\$&')}」を開く](${link})`)
} catch (error) { console.error(error.message); process.exitCode = 1 }
