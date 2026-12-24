#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { cliLanguage } from '../src/language.mjs'
import { explain, failure, translator } from '../src/messages.mjs'
import { answerText } from '../src/questions.mjs'
import { load, resolveDir } from '../src/state.mjs'

const STATUS = { open: 'statusOpen', answered: 'statusAnswered', done: 'statusDone' }
const defaultDir = process.env.ORCA_INBOX_DIR || '~/.orca/inbox'
let t = translator(await cliLanguage(resolveDir(defaultDir)))
const parse = () => {
  try { return parseArgs({ allowPositionals: true, options: { dir: { type: 'string' }, json: { type: 'boolean' } } }) }
  catch { throw failure('readUsage') }
}
try {
  const { values, positionals } = parse()
  const dir = resolveDir(values.dir || defaultDir)
  t = translator(await cliLanguage(dir))
  if (positionals.length !== 1) throw failure('readUsage')
  const item = await load(dir, positionals[0])
  if (values.json) console.log(JSON.stringify(item, null, 2))
  else {
    const answer = item.answer ? `${t('answeredAt', { at: item.answeredAt })}\n\n${answerText(item, item.answer, t)}` : t(item.questions?.length ? 'noAnswerYet' : 'noQuestionsPage')
    const status = STATUS[item.status] ? t(STATUS[item.status]) : item.status
    console.log(`${item.title}\nID: ${item.id}\n${t('readStatus', { status, read: t(item.read ? 'isRead' : 'isUnread'), version: item.version ?? 1 })}\n${answer}`)
  }
} catch (error) { console.error(explain(error, t)); process.exitCode = 1 }
