#!/usr/bin/env node
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pageName, renderPage } from './inbox-page.mjs'
import { answerable, normalizeQuestions } from '../src/questions.mjs'
import { pageUrl } from '../src/link.mjs'
import { cliLanguage } from '../src/language.mjs'
import { explain, failure, translator } from '../src/messages.mjs'
import { pathToFileURL } from 'node:url'
import { append, load, resolveDir } from '../src/state.mjs'

const defaultDir = process.env.ORCA_INBOX_DIR || '~/.orca/inbox'
let language = await cliLanguage(resolveDir(defaultDir)), t = translator(language)
try {
  const args = process.argv.slice(2)
  let values = {}
  for (let i = 0; i < args.length; i += 2) {
    if (!args[i].startsWith('--') || !args[i + 1]) throw failure('expectedPairs')
    values[args[i].slice(2)] = args[i + 1]
  }
  const allowed = ['bot', 'kind', 'title', 'summary', 'url', 'html-path', 'body-path', 'item', 'dir', 'questions-path', 'key', 'automation', 'stale-after', 'replace']
  const dir = resolveDir(values.dir || defaultDir)
  language = await cliLanguage(dir)
  t = translator(language)
  if (Object.keys(values).some((key) => !allowed.includes(key))) throw failure('unknownOption')
  const replaced = values.replace && await load(dir, values.replace)
  if (replaced) {
    if (replaced.kind === 'living') throw failure('replaceLiving')
    if (values.kind && values.kind !== replaced.kind) throw failure('replaceKind', { kind: replaced.kind })
    if (values.url || replaced.url) throw failure('replaceUrl')
    if (values['html-path'] && replaced.questions) throw failure('replaceQuestions')
    const { kind, title, summary, item } = replaced
    values = { kind, title, summary, ...(item ? { item: String(item) } : {}), ...values }
  }
  if (!values.bot || !values.title || !values.summary?.trim() || !['decision', 'report', 'design', 'living'].includes(values.kind)) throw failure('required')
  if (['url', 'html-path', 'body-path'].filter((key) => values[key]).length !== 1) throw failure('oneSource')
  const format = values['body-path'] && ({ '.md': 'markdown', '.markdown': 'markdown', '.html': 'html', '.htm': 'html' })[path.extname(values['body-path']).toLowerCase()]
  if (values['body-path'] && !format) throw failure('bodyExtension')
  if (values.url && (!URL.canParse(values.url) || !['https:', 'http:'].includes(new URL(values.url).protocol))) throw failure('urlScheme')
  if (values.kind === 'decision' && !values.item) throw failure('decisionItem')
  if (values.item && !/^[1-9][0-9]*$/.test(values.item)) throw failure('itemPositive')
  const living = values.kind === 'living'
  if (living) {
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(values.key ?? '')) throw failure('livingKey')
    if (!format && !values['html-path']) throw failure('livingBody')
    if (values['questions-path']) throw failure('livingQuestions')
    if (values.automation && !/^[a-zA-Z0-9_-]{1,80}$/.test(values.automation)) throw failure('automationId')
    if (values['stale-after'] && !/^[1-9][0-9]{0,3}$/.test(values['stale-after'])) throw failure('staleAfter')
  } else if (values.key || values.automation || values['stale-after']) throw failure('livingOnly')
  if (values['questions-path'] && !format) throw failure('questionsBody')
  let questions = answerable(replaced?.questions) ? replaced.questions : undefined
  if (values['questions-path']) {
    try { questions = normalizeQuestions(JSON.parse(await fs.readFile(values['questions-path'], 'utf8'))) }
    catch (error) { throw new Error(`--questions-path: ${explain(error, t)}`) }
  }
  const id = replaced?.id ?? (living ? `living-${values.key}` : randomUUID()), now = new Date(), summary = values.summary.trim()
  const existing = living ? await load(dir, id).catch((error) => error.code === 'ENOENT' ? undefined : Promise.reject(error)) : replaced
  if (existing && existing.bot !== values.bot) throw failure('otherOwner', { id, bot: existing.bot })
  const version = existing ? (existing.version ?? 1) + 1 : 1
  const livingFields = living ? { updatedAt: now.toISOString(), ...(values.automation ? { automation: values.automation } : {}), ...(values['stale-after'] ? { staleAfterHours: Number(values['stale-after']) } : {}) } : {}
  let htmlPath = values['html-path'] && path.resolve(values['html-path']), linkToken = existing?.linkToken
  if (format) {
    linkToken ??= randomUUID()
    const body = await fs.readFile(values['body-path'], 'utf8')
    const rendered = renderPage({ title: values.title, bot: values.bot, createdAt: now, summary, body, format, questions, replyItem: values.kind === 'decision' && !questions ? values.item : undefined, living, language, version })
    htmlPath = path.join(dir, 'pages', existing || living ? `${id}-${now.getTime()}.html` : pageName(id, now))
    await fs.mkdir(path.dirname(htmlPath), { recursive: true })
    await fs.writeFile(htmlPath, rendered, { flag: 'wx' })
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
    if (living && existing.status === 'done') console.error(t('wasPutAway', { id }))
  } else {
    const item = { id, bot: values.bot, kind: values.kind, title: values.title, summary, createdAt: now.toISOString(), ...livingFields, ...(values.url ? { url: values.url } : { htmlPath }), ...(values.item ? { item: Number(values.item) } : {}), ...(questions ? { questions } : {}), ...(linkToken ? { linkToken } : {}), status: 'open', read: false }
    await fs.mkdir(dir, { recursive: true })
    const temp = path.join(dir, `.${id}.${randomUUID()}.tmp`)
    await fs.writeFile(temp, JSON.stringify(item, null, 2) + '\n', { flag: 'wx' })
    if (!living) await fs.rename(temp, path.join(dir, `${id}.json`))
    else {
      // link, not rename: two first runs of the same Living key must not overwrite each other.
      try { await fs.link(temp, path.join(dir, `${id}.json`)) }
      catch (error) { throw error.code === 'EEXIST' ? failure('createdTwice', { id }) : error }
      finally { await fs.unlink(temp) }
    }
  }
  const link = linkToken ? pageUrl(id, linkToken) : values.url || pathToFileURL(htmlPath).href
  // Line 1 stays the ID for existing callers; line 3 is ready to paste into an Orca item comment.
  console.log(`${id}\n${link}\n[${t('openLink', { title: values.title.replace(/[[\]\\]/g, '\\$&') })}](${link})`)
} catch (error) { console.error(explain(error, t)); process.exitCode = 1 }
