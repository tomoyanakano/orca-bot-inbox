#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { answerText } from '../src/questions.mjs'
import { load, resolveDir } from '../src/state.mjs'

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { dir: { type: 'string' }, json: { type: 'boolean' } } })
  if (positionals.length !== 1) throw new Error('Usage: inbox-read.mjs ID [--dir PATH] [--json]')
  const item = await load(resolveDir(values.dir || process.env.ORCA_INBOX_DIR || '~/.orca/inbox'), positionals[0])
  if (values.json) console.log(JSON.stringify(item, null, 2))
  else {
    const answer = item.answer ? `答えた時刻: ${item.answeredAt}\n\n${answerText(item, item.answer)}` : item.questions?.length ? '答え: まだありません' : '答え: 問いのないページです'
    console.log(`${item.title}\nID: ${item.id}\n状態: ${item.status}（${item.read ? '既読' : '未読'}、版 ${item.version ?? 1}）\n${answer}`)
  }
} catch (error) { console.error(error.message); process.exitCode = 1 }
