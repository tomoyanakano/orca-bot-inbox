import './free-port.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import activate, { deactivate } from '../src/worker.mjs'
import { normalizeAnswer, normalizeQuestions } from '../src/questions.mjs'

const QUESTIONS = [
  { id: 'range', text: '過去の分は、全期間を自動で取り込むか、期間を選ぶか', options: [{ label: '全期間を自動で取り込む', recommended: true }, { label: '接続するときに期間を選ぶ', description: '最初に一度だけ聞く' }], reason: '手間が少ない' },
  { text: '通知はいつ送るか', options: [{ label: 'すぐ' }, { label: '朝にまとめて' }] }
]

test('questions get letter choices and are validated', () => {
  const questions = normalizeQuestions(QUESTIONS)
  assert.deepEqual(questions[0].options.map((o) => o.id), ['A', 'B'])
  assert.equal(questions[0].options[0].recommended, true)
  assert.equal(questions[1].id, '2')
  assert.throws(() => normalizeQuestions([{ text: 'x', options: [{ label: 'only' }] }]), /2 to 10/)
  assert.throws(() => normalizeQuestions([{ text: 'x', options: [{ label: 'a', recommended: true }, { label: 'b', recommended: true }] }]), /only one/)
  assert.throws(() => normalizeQuestions([{ id: 'a', text: 'x', options: [{ label: 'a' }, { label: 'b' }] }, { id: 'a', text: 'y', options: [{ label: 'a' }, { label: 'b' }] }]), /unique/)
  assert.throws(() => normalizeAnswer(questions, { choices: { range: 'Z' } }), /Unknown choice/)
  assert.throws(() => normalizeAnswer(questions, { choices: {}, notes: { range: '  ' } }), /選択肢を選ぶか/)
  assert.deepEqual(normalizeAnswer(questions, { choices: { range: 'B', other: 'A' }, notes: { 2: ' 後で ' }, note: '' }), { choices: { range: 'B' }, notes: { 2: '後で' } })
})

async function fakeOrca(dir) {
  const bin = path.join(dir, 'bin'), log = path.join(dir, 'orca.log')
  await import('node:fs/promises').then((fs) => fs.mkdir(bin))
  await writeFile(path.join(bin, 'orca'), `#!/usr/bin/env node
const fs = require('node:fs'), args = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n')
if (args[0] === 'agent' && process.env.FAKE_ORCA_FAIL) { console.log(JSON.stringify({ ok: false, error: { message: 'No agent here.' } })); process.exit(0) }
console.log(JSON.stringify({ ok: true, result: args[0] === 'bot' ? { item: { number: 21, chat: { id: 'chat-1' } } } : {} }))
`)
  await chmod(path.join(bin, 'orca'), 0o755)
  return { bin, calls: async () => (await readFile(log, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) }
}

test('CLI stores questions and the page offers radios with no recommendation preselected', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    await writeFile(path.join(dir, 'q.json'), JSON.stringify(QUESTIONS))
    await writeFile(path.join(dir, 'body.md'), '## 背景\n\n説明')
    const args = ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'decision', '--title', 'Import', '--summary', 'Choose.', '--item', '21', '--body-path', path.join(dir, 'body.md')]
    const id = execFileSync(process.execPath, [...args, '--questions-path', path.join(dir, 'q.json')], { encoding: 'utf8' }).split('\n')[0]
    const item = JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8'))
    assert.deepEqual(item.questions, normalizeQuestions(QUESTIONS))
    const page = await readFile(item.htmlPath, 'utf8')
    assert.match(page, /<legend>問い 1\. 過去の分は/)
    assert.match(page, /<input type="radio" name="choice:range" value="A"><span><strong>A<\/strong>: 全期間を自動で取り込む <span class="rec">おすすめ<\/span>/)
    assert.doesNotMatch(page, /<input[^>]*checked/)
    assert.match(page, /理由: 手間が少ない/)
    assert.match(page, /<textarea name="note:range"/)
    assert.match(page, /全体の質問・備考<textarea name="note"/)
    assert.match(page, /<button type="button" class="clear" data-clear="choice:range">選択を外す<\/button>/)
    assert.doesNotMatch(page, /項目で答える/)
    const [, plainLink] = execFileSync(process.execPath, args, { encoding: 'utf8' }).trim().split('\n')
    const plain = await readFile(JSON.parse(await readFile(path.join(dir, `${new URL(plainLink).pathname.split('/')[2]}.json`), 'utf8')).htmlPath, 'utf8')
    assert.match(plain, /<p class="reply">項目で答える（#21）<\/p>/)
    await writeFile(path.join(dir, 'bad.json'), JSON.stringify([{ text: 'x', options: [] }]))
    assert.match(spawnSync(process.execPath, [...args, '--questions-path', path.join(dir, 'bad.json')], { encoding: 'utf8' }).stderr, /--questions-path: Question 1: options/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('the page posts answers to the worker, which sends them to the item chat or shows why not', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-')), fake = await fakeOrca(dir), oldPath = process.env.PATH
  process.env.PATH = `${fake.bin}${path.delimiter}${oldPath}`
  try {
    await writeFile(path.join(dir, 'q.json'), JSON.stringify(QUESTIONS))
    await writeFile(path.join(dir, 'body.md'), 'Body')
    const [id, pageUrl, markdown] = execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'decision', '--title', 'Import [v2]', '--summary', 'Choose.', '--item', '21', '--body-path', path.join(dir, 'body.md'), '--questions-path', path.join(dir, 'q.json')], { encoding: 'utf8' }).trim().split('\n')
    const { linkToken } = JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8'))
    assert.equal(pageUrl, `http://127.0.0.1:${process.env.ORCA_INBOX_PORT}/items/${id}?token=${linkToken}`)
    assert.equal(markdown, `[Bot Inbox で「Import \\[v2\\]」を開く](${pageUrl})`)
    const handlers = new Map()
    const start = () => activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } })
    start()
    await handlers.get('inbox.open')({ id })
    assert.equal((await fake.calls()).find((args) => args[0] === 'tab')[3], pageUrl)
    assert.match(await (await fetch(pageUrl)).text(), /答えを送る/)
    deactivate()
    start()
    assert.match(await (await fetch(pageUrl)).text(), /答えを送る/, 'the pasted link survives a worker restart')
    const answerUrl = pageUrl.replace('?', '/answer?')
    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    assert.equal((await post(answerUrl.replace(/token=.*/, 'token=wrong'), { choices: { range: 'A' } })).status, 404)
    assert.equal((await fetch(answerUrl, { method: 'POST', body: '{}' })).status, 415)
    assert.match((await (await post(answerUrl, { choices: {} })).json()).error, /選択肢を選ぶか/)

    const sent = await (await post(answerUrl, { choices: { range: 'B' }, notes: { range: '1 年分で' }, note: '急ぎません' })).json()
    assert.equal(sent.delivery.ok, true)
    const send = (await fake.calls()).filter((args) => args[0] === 'agent').at(-1)
    assert.deepEqual(send.slice(0, 3), ['agent', 'send', 'orca_session_id:chat-1'])
    assert.match(send[3], /「Import \[v2\]」に答えました（項目 #21/)
    assert.match(send[3], /問い 1\. 過去の分は、全期間を自動で取り込むか、期間を選ぶか\n答え: B: 接続するときに期間を選ぶ\n質問・備考: 1 年分で/)
    assert.match(send[3], /問い 2\. 通知はいつ送るか\n答え: （選んでいない）/)
    assert.match(send[3], /全体の質問・備考: 急ぎません/)
    assert.ok((await fake.calls()).some((args) => args.join(' ') === 'bot item show 21 --json'))

    process.env.FAKE_ORCA_FAIL = '1'
    const failed = await (await post(answerUrl, { choices: { range: 'A' } })).json()
    assert.deepEqual([failed.delivery.ok, failed.delivery.error], [false, 'No agent here.'])
    const stored = await (await fetch(answerUrl)).json()
    assert.deepEqual(stored.answer, { choices: { range: 'A' }, notes: {} })
    const listed = (await handlers.get('inbox.list')()).items[0]
    assert.equal(listed.status, 'answered')
    assert.equal(listed.delivery.ok, false)
  } finally { delete process.env.FAKE_ORCA_FAIL; process.env.PATH = oldPath; deactivate(); await rm(dir, { recursive: true, force: true }) }
})

const add = (dir, extra) => execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--summary', 'S', ...extra], { encoding: 'utf8' }).trim().split('\n')
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const startWorker = (dir) => {
  const handlers = new Map()
  activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } })
  return handlers
}

test('answers without an item number are saved but not sent, and legacy questions cannot be answered', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    await writeFile(path.join(dir, 'q.json'), JSON.stringify(QUESTIONS))
    await writeFile(path.join(dir, 'body.md'), 'Body')
    assert.match(spawnSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'E', '--kind', 'report', '--title', 'R', '--summary', 'S', '--url', 'https://example.com', '--questions-path', path.join(dir, 'q.json')], { encoding: 'utf8' }).stderr, /needs --body-path/)
    const [id, link] = add(dir, ['--kind', 'report', '--title', 'R', '--body-path', path.join(dir, 'body.md'), '--questions-path', path.join(dir, 'q.json')])
    startWorker(dir)
    const result = await (await post(link.replace('?', '/answer?'), { note: 'メモ' })).json()
    assert.deepEqual(result.answer, { choices: {}, notes: {}, note: 'メモ' })
    assert.equal(result.delivery, undefined)
    const entry = JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8'))
    await writeFile(path.join(dir, `${id}.json`), JSON.stringify({ ...entry, questions: [{ ask: 'Old', options: ['A'] }] }))
    assert.match((await (await post(link.replace('?', '/answer?'), { note: 'x' })).json()).error, /no questions/)
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('each page opens only with its own token, and pages the CLI did not render are not served', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    await writeFile(path.join(dir, 'body.md'), 'Body')
    const [first, firstLink] = add(dir, ['--kind', 'report', '--title', 'One', '--body-path', path.join(dir, 'body.md')])
    const [second, secondLink] = add(dir, ['--kind', 'report', '--title', 'Two', '--body-path', path.join(dir, 'body.md')])
    const token = (link) => new URL(link).searchParams.get('token')
    await writeFile(path.join(dir, 'pages', 'brought.html'), '<script>steal()</script>')
    const [brought] = add(dir, ['--kind', 'report', '--title', 'Brought', '--html-path', path.join(dir, 'pages', 'brought.html')])
    const handlers = startWorker(dir)
    assert.equal((await fetch(firstLink)).status, 200)
    assert.equal((await fetch(firstLink.replace(first, second))).status, 404, 'a token does not open another entry')
    assert.equal((await fetch(secondLink.replace(second, brought))).status, 404)
    assert.equal((await fetch(secondLink.replace(second, brought).replace(token(secondLink), 'undefined'))).status, 404)
    assert.equal((await fetch(secondLink.replace(/\?.*/, ''))).status, 404)
    assert.ok(handlers.has('inbox.open'))
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('a delivery result only counts for the answer it was sent for', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    await writeFile(path.join(dir, 'q.json'), JSON.stringify(QUESTIONS))
    await writeFile(path.join(dir, 'body.md'), 'Body')
    const [id] = add(dir, ['--kind', 'decision', '--title', 'D', '--item', '3', '--body-path', path.join(dir, 'body.md'), '--questions-path', path.join(dir, 'q.json')])
    await mkdir(path.join(dir, '.state'))
    const event = (n, body) => writeFile(path.join(dir, '.state', `${id}.${String(n).padStart(16, '0')}.x.json`), JSON.stringify(body))
    await event(1, { answer: { choices: { range: 'A' }, notes: {} }, answeredAt: '2026-01-01T00:00:00Z', answerId: 'a', status: 'answered' })
    await event(2, { answer: { choices: { range: 'B' }, notes: {} }, answeredAt: '2026-01-01T00:00:01Z', answerId: 'b', status: 'answered' })
    await event(3, { delivery: { ok: false, at: 'x', error: 'offline', answerId: 'b' } })
    await event(4, { delivery: { ok: true, at: 'y', answerId: 'a' } })
    const listed = (await startWorker(dir).get('inbox.list')()).items[0]
    assert.equal(listed.answer.choices.range, 'B')
    assert.deepEqual([listed.delivery.ok, listed.delivery.answerId], [false, 'b'])
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('question ids that clash with object properties are refused', () => {
  for (const id of ['__proto__', 'constructor', 'toString']) assert.throws(() => normalizeQuestions([{ id, text: 'x', options: [{ label: 'a' }, { label: 'b' }] }]), /unique/)
  const questions = normalizeQuestions([{ id: 'q', text: 'x', options: [{ label: 'a' }, { label: 'b' }] }])
  assert.throws(() => normalizeAnswer(questions, JSON.parse('{"choices":{"__proto__":{"q":"A"}}}')), /選択肢を選ぶか/)
})
