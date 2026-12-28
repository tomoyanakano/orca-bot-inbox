import './free-port.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { inboxDir, settings } from './inbox-dir.mjs'
import { spawnSync } from 'node:child_process'
import activate, { deactivate } from '../src/worker.mjs'
import { isPast } from '../src/lifecycle.mjs'

const question = (text) => JSON.stringify([{ id: 'q', text, options: [{ label: '左' }, { label: '右' }] }])

async function withInbox(run, language = 'ja') {
  const dir = await inboxDir(language)
  const cli = (name, args) => spawnSync(process.execPath, [`bin/${name}.mjs`, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, ORCA_INBOX_DIR: dir } })
  const file = async (name, text) => { await writeFile(path.join(dir, name), text); return path.join(dir, name) }
  const handlers = new Map()
  activate({ settings: settings(dir, language), log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } })
  try {
    await run({
      dir, file, handlers,
      add: (...args) => cli('inbox-add', ['--bot', 'Example', ...args]),
      read: (...args) => cli('inbox-read', args),
      item: (id) => JSON.parse(cli('inbox-read', [id, '--json']).stdout),
      answer: (link, body) => fetch(link.replace('?', '/answer?'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    })
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
}
const lines = (result) => { assert.equal(result.status, 0, result.stderr); return result.stdout.trim().split('\n') }

test('inbox-read returns the answer that only .state/ holds', () => withInbox(async ({ dir, file, add, read, item, answer }) => {
  const [id, link] = lines(add('--kind', 'design', '--title', 'T', '--summary', 'S', '--body-path', await file('b.md', 'x'), '--questions-path', await file('q.json', question('どちら?'))))
  assert.match(read(id).stdout, /状態: 未対応（未読、版 1）\n答え: まだありません/)
  assert.equal((await answer(link, { choices: { q: 'B' }, note: '急ぎません' })).status, 200)
  assert.equal(JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8')).answer, undefined)
  assert.deepEqual(item(id).answer, { choices: { q: 'B' }, notes: {}, note: '急ぎません' })
  assert.equal(item(id).status, 'answered')
  assert.match(read(id).stdout, /状態: 回答済み[\s\S]*問い 1\. どちら\?\n答え: B: 右\n\n全体の質問・備考: 急ぎません/)
}))

test('inbox-read fails clearly on a missing, invalid or absent ID', () => withInbox(({ read }) => {
  for (const [args, message] of [[['missing'], /No entry missing/], [['../x'], /Invalid item ID/], [[], /Usage/], [['a', '--nope'], /Usage/]]) {
    const result = read(...args)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, message)
  }
}, 'en'))

test('--replace updates the page at the same link and new questions void the old answer', () => withInbox(async ({ dir, file, handlers, add, item, answer }) => {
  const body = await file('b.md', '最初の中身')
  const first = lines(add('--kind', 'design', '--title', 'T', '--summary', 'S', '--body-path', body, '--questions-path', await file('q.json', question('古い問い'))))
  const [id, link] = first, entry = await readFile(path.join(dir, `${id}.json`), 'utf8')
  await answer(link, { choices: { q: 'A' } })
  await handlers.get('inbox.change')({ id, read: true, status: 'done' })

  await file('b.md', '直した中身')
  assert.deepEqual(lines(add('--replace', id, '--body-path', body)), first, 'title is kept, so all three lines match')
  let now = item(id)
  assert.deepEqual([now.version, now.read, now.status, now.title, now.summary], [2, false, 'answered', 'T', 'S'])
  assert.deepEqual(now.answer.choices, { q: 'A' }, 'a body fix keeps the answer')
  let page = await (await fetch(link)).text()
  assert.match(page, /直した中身/)
  assert.match(page, /古い問い/)
  assert.match(page, /版 2/)

  const third = lines(add('--replace', id, '--title', 'T2', '--summary', 'S2', '--body-path', body, '--questions-path', await file('q.json', question('新しい問い'))))
  assert.deepEqual(third, [id, link, `[Bot Inbox で「T2」を開く](${link})`])
  now = item(id)
  assert.deepEqual([now.version, now.status, now.title, now.summary, now.answer, now.answeredAt], [3, 'open', 'T2', 'S2', undefined, undefined])
  page = await (await fetch(link)).text()
  assert.match(page, /新しい問い/)
  assert.doesNotMatch(page, /古い問い/)
  assert.match(page, /data-version="3"/)
  const stale = await answer(link, { choices: { q: 'A' }, version: 2 })
  assert.equal(stale.status, 400)
  assert.match((await stale.json()).error, /開き直して/)
  assert.equal((await answer(link, { choices: { q: 'B' }, version: 3 })).status, 200)
  assert.equal(item(id).answer.choices.q, 'B')
  assert.equal(await readFile(path.join(dir, `${id}.json`), 'utf8'), entry, 'the entry file is never rewritten')
}))

test('--replace copies a complete HTML page and serves it', () => withInbox(async ({ file, add, item }) => {
  const html = await file('p.html', '<html><body>一</body></html>')
  const [id, before] = lines(add('--kind', 'report', '--title', 'T', '--summary', 'S', '--html-path', html))
  assert.match(before, /^file:/)
  await file('p.html', '<html><body>二</body></html>')
  const [same, link] = lines(add('--replace', id, '--html-path', html))
  assert.equal(same, id)
  assert.equal(await (await fetch(link)).text(), '<html><body>二</body></html>')
  assert.deepEqual(lines(add('--replace', id, '--html-path', html))[1], link)
  assert.equal(item(id).version, 3)
}))

test('--replace refuses entries it cannot replace', () => withInbox(async ({ file, add, item }) => {
  const body = await file('b.md', 'x'), questions = await file('q.json', question('?'))
  const base = ['--title', 'T', '--summary', 'S']
  const [id] = lines(add('--kind', 'design', ...base, '--body-path', body, '--questions-path', questions))
  const [url] = lines(add('--kind', 'report', ...base, '--url', 'https://example.com'))
  const [living] = lines(add('--kind', 'living', '--key', 'k', ...base, '--body-path', body))
  const refused = (message, ...args) => { const result = add(...args); assert.equal(result.status, 1); assert.match(result.stderr, message) }
  refused(/No entry missing/, '--replace', 'missing', '--body-path', body)
  refused(/Invalid item ID/, '--replace', '../x', '--body-path', body)
  refused(/belongs to Example/, '--bot', 'Other', '--replace', id, '--body-path', body)
  refused(/cannot change the kind/, '--replace', id, '--kind', 'report', '--body-path', body)
  refused(/exactly one/, '--replace', id, '--title', 'T2')
  refused(/questions/, '--replace', id, '--html-path', await file('p.html', 'x'))
  refused(/without --url/, '--replace', url, '--body-path', body)
  refused(/--key/, '--replace', living, '--body-path', body)
  assert.equal(item(id).version, undefined)
}, 'en'))

test('--replace validates inline question markers and leaves the entry untouched on error', () => withInbox(async ({ dir, file, add, item }) => {
  const body = await file('b.md', '## 設計\n\n{{question:q}}\n')
  const [id, link] = lines(add('--kind', 'design', '--title', 'T', '--summary', 'S', '--body-path', body, '--questions-path', await file('q.json', question('どちら?'))))
  const pagesBefore = await readdir(path.join(dir, 'pages'))

  const badUnknown = add('--replace', id, '--body-path', await file('bad-unknown.md', '{{question:missing}}\n'))
  assert.equal(badUnknown.status, 1)
  assert.match(badUnknown.stderr, /\{\{question:missing\}\}/)

  const badDup = add('--replace', id, '--body-path', await file('bad-dup.md', '{{question:q}}\n\n{{question:q}}\n'))
  assert.equal(badDup.status, 1)
  assert.match(badDup.stderr, /2 回以上/)

  const badAfterQuestionChange = add('--replace', id, '--body-path', body, '--questions-path', await file('q2.json', JSON.stringify([{ id: 'other', text: '別?', options: [{ label: 'A' }, { label: 'B' }] }])))
  assert.equal(badAfterQuestionChange.status, 1)
  assert.match(badAfterQuestionChange.stderr, /\{\{question:q\}\}/)

  assert.deepEqual(await readdir(path.join(dir, 'pages')), pagesBefore, 'failed --replace writes no page file')
  assert.equal(item(id).version, undefined)

  lines(add('--replace', id, '--body-path', await file('b2.md', '## 改訂\n\n{{question:q}}\n\nまとめ\n')))
  assert.equal(item(id).version, 2)
  const page = await (await fetch(link)).text()
  assert.ok(page.indexOf('<h2>改訂</h2>') < page.indexOf('data-question="q"') && page.indexOf('data-question="q"') < page.indexOf('<p>まとめ</p>'))
}))

test('a replaced page comes back from 過去', () => {
  const now = Date.parse('2026-12-21T09:00:00Z'), day = 24 * 3600_000, ago = (days) => new Date(now - days * day).toISOString()
  assert.equal(isPast({ kind: 'design', read: false, createdAt: ago(30), updatedAt: ago(1) }, now), false)
  assert.equal(isPast({ kind: 'design', read: false, createdAt: ago(30), updatedAt: ago(15) }, now), true)
  assert.equal(isPast({ kind: 'design', status: 'answered', answeredAt: ago(9), createdAt: ago(30), updatedAt: ago(0.5) }, now), false)
})
