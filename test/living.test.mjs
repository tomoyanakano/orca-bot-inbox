import './free-port.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import activate, { deactivate } from '../src/worker.mjs'
import { isPast, staleReason } from '../src/lifecycle.mjs'

const HOUR = 3600_000, DAY = 24 * HOUR
const NOW = Date.parse('2026-12-21T09:00:00Z')

test('a Living key keeps one ID and link while each run replaces the page', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const body = path.join(dir, 'board.md')
    const add = (bot, extra = []) => spawnSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', bot, '--kind', 'living', '--key', 'work-morning', '--title', '朝のまとめ', '--summary', '判断待ちは 3 件', '--body-path', body, '--automation', 'auto-1', ...extra], { encoding: 'utf8' })
    await writeFile(body, '版 1 の中身')
    const first = add('Work').stdout.trim().split('\n')
    assert.equal(first[0], 'living-work-morning')
    await writeFile(body, '版 2 の中身')
    const second = add('Work').stdout.trim().split('\n')
    assert.deepEqual(second, first, 'same ID, link and pasteable line')
    assert.match(add('Personal').stderr, /belongs to Work/)

    const handlers = new Map()
    activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } })
    await handlers.get('inbox.change')({ id: first[0], read: true })
    await writeFile(body, '版 3 の中身')
    add('Work')
    const [item] = (await handlers.get('inbox.list')()).items
    assert.equal(item.version, 3)
    assert.equal(item.read, false, 'a new version is unread again')
    assert.equal(item.past, false)
    const page = await readFile(item.htmlPath, 'utf8')
    assert.match(page, /版 3 の中身/)
    assert.match(page, /持ち主 Work · 最終更新 \d{4}-\d\d-\d\d \d\d:\d\d · 版 3/)
    assert.match(page, /いまの要点/)
    assert.notEqual(JSON.parse(await readFile(path.join(dir, `${first[0]}.json`), 'utf8')).htmlPath, item.htmlPath, 'the entry file is never rewritten')
    const served = await fetch(first[1]).then((response) => response.text())
    assert.match(served, /版 3 の中身/, 'the old link serves the newest version')
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('a Living --html-path page is copied per version and served as is at the same link', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const source = path.join(dir, 'board.html')
    const add = () => execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Work', '--kind', 'living', '--key', 'work-morning', '--title', '朝ボード', '--summary', 'テスト', '--html-path', source], { encoding: 'utf8' }).trim().split('\n')
    await writeFile(source, '<html><head><style>body{color:red}</style></head><body>月曜</body></html>')
    const first = add()
    await writeFile(source, '<html><head><style>body{color:red}</style></head><body>火曜</body></html>')
    assert.deepEqual(add(), first)
    const handlers = new Map()
    activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } })
    const [item] = (await handlers.get('inbox.list')()).items
    assert.equal(item.version, 2)
    assert.equal(path.dirname(item.htmlPath), path.join(dir, 'pages'))
    const entry = JSON.parse(await readFile(path.join(dir, `${first[0]}.json`), 'utf8'))
    assert.match(await readFile(entry.htmlPath, 'utf8'), /月曜/, 'the first version keeps its own copy')
    const served = await fetch(first[1]).then((response) => response.text())
    assert.equal(served, '<html><head><style>body{color:red}</style></head><body>火曜</body></html>')
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('Living options are validated', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    await writeFile(path.join(dir, 'b.md'), 'x')
    await writeFile(path.join(dir, 'q.json'), '[]')
    const base = ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Work', '--kind', 'living', '--title', 'T', '--summary', 'S']
    const err = (extra) => spawnSync(process.execPath, [...base, ...extra], { encoding: 'utf8' }).stderr
    assert.match(err(['--body-path', path.join(dir, 'b.md')]), /--key/)
    assert.match(err(['--key', 'Work_Morning', '--body-path', path.join(dir, 'b.md')]), /--key/)
    assert.match(err(['--key', 'k', '--url', 'https://example.com']), /--body-path/)
    assert.match(err(['--key', 'k', '--body-path', path.join(dir, 'b.md'), '--questions-path', path.join(dir, 'q.json')]), /no questions/)
    assert.match(err(['--key', 'k', '--body-path', path.join(dir, 'b.md'), '--stale-after', '0']), /hours/)
    assert.match(spawnSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'W', '--kind', 'report', '--title', 'T', '--summary', 'S', '--url', 'https://example.com', '--key', 'k'], { encoding: 'utf8' }).stderr, /only for --kind living/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('a Living page is stale when its automation ran without updating it, missed a run or stopped', () => {
  const page = { kind: 'living', status: 'open', automation: 'a', updatedAt: new Date(NOW - 2 * HOUR).toISOString() }
  const auto = (fields) => [{ id: 'a', enabled: true, lastRunAt: NOW - 2.1 * HOUR, nextRunAt: NOW + DAY, ...fields }]
  assert.equal(staleReason(page, auto({}), NOW), undefined, 'updated by the last run')
  assert.equal(staleReason(page, auto({ lastRunAt: NOW - 1.5 * HOUR }), NOW), '最後の実行で更新されていません')
  assert.equal(staleReason(page, auto({ lastRunAt: NOW - 0.5 * HOUR }), NOW), undefined, 'a run in progress gets an hour')
  assert.equal(staleReason(page, auto({ nextRunAt: NOW - 3 * HOUR }), NOW), '予定の時刻をすぎても実行されていません')
  assert.equal(staleReason(page, auto({ enabled: false }), NOW), '更新元の automation が止まっています')
  assert.equal(staleReason(page, [], NOW), '更新元の automation が見つかりません')
  assert.equal(staleReason(page, undefined, NOW), undefined, 'no mark when automations cannot be read')
  // A weekday board on Saturday: last run Friday, next run Monday, so it is not stale.
  assert.equal(staleReason({ ...page, updatedAt: new Date(NOW - DAY).toISOString() }, auto({ lastRunAt: NOW - DAY - 60_000, nextRunAt: NOW + 2 * DAY }), NOW), undefined)
  const manual = { kind: 'living', status: 'open', staleAfterHours: 26, updatedAt: new Date(NOW - 27 * HOUR).toISOString() }
  assert.equal(staleReason(manual, undefined, NOW), '26 時間以上更新されていません')
  assert.equal(staleReason({ ...manual, staleAfterHours: undefined }, undefined, NOW), undefined)
})

test('one-off pages move to 過去 by rule and Living pages stay until put away', () => {
  const ago = (ms) => new Date(NOW - ms).toISOString()
  const question = [{ id: 'q', text: 'x', options: [{ id: 'A', label: 'a' }, { id: 'B', label: 'b' }] }]
  assert.equal(isPast({ kind: 'report', status: 'done', createdAt: ago(0) }, NOW), true)
  assert.equal(isPast({ kind: 'report', read: true, readAt: ago(2 * DAY), createdAt: ago(9 * DAY) }, NOW), false)
  assert.equal(isPast({ kind: 'report', read: true, readAt: ago(4 * DAY), createdAt: ago(9 * DAY) }, NOW), true)
  assert.equal(isPast({ kind: 'report', read: true, createdAt: ago(4 * DAY) }, NOW), true, 'older reads without readAt use createdAt')
  assert.equal(isPast({ kind: 'design', read: false, createdAt: ago(13 * DAY) }, NOW), false)
  assert.equal(isPast({ kind: 'design', read: false, createdAt: ago(15 * DAY) }, NOW), true)
  assert.equal(isPast({ kind: 'decision', item: 1, questions: question, read: true, createdAt: ago(30 * DAY) }, NOW), false, 'unanswered questions stay')
  assert.equal(isPast({ kind: 'decision', item: 1, questions: question, read: false, createdAt: ago(30 * DAY) }, NOW), false, 'even when never opened')
  assert.equal(isPast({ kind: 'report', read: true, readAt: ago(0), createdAt: ago(20 * DAY) }, NOW), true, 'opening a past page keeps it past')
  assert.equal(isPast({ kind: 'decision', item: 1, questions: [{ ask: 'old', options: ['A'] }], read: true, readAt: ago(4 * DAY), createdAt: ago(5 * DAY) }, NOW), true, 'old unanswerable questions follow the read rule')
  assert.equal(isPast({ kind: 'decision', item: 1, questions: question, answeredAt: ago(2 * DAY), delivery: { ok: true }, createdAt: ago(3 * DAY) }, NOW), true)
  assert.equal(isPast({ kind: 'decision', item: 1, questions: question, answeredAt: ago(2 * HOUR), delivery: { ok: true }, createdAt: ago(3 * DAY) }, NOW), false)
  assert.equal(isPast({ kind: 'decision', item: 1, questions: question, answeredAt: ago(2 * DAY), delivery: { ok: false }, createdAt: ago(3 * DAY) }, NOW), false, 'undelivered answers stay')
  assert.equal(isPast({ kind: 'living', read: true, createdAt: ago(90 * DAY) }, NOW), false)
  assert.equal(isPast({ kind: 'living', status: 'done', createdAt: ago(0) }, NOW), true)
})

test('inbox.list answers plain JSON even with a Living page, its automation and an unread toggle', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-')), bin = await mkdtemp(path.join(tmpdir(), 'bot-inbox-bin-')), PATH = process.env.PATH
  try {
    const automations = JSON.stringify({ result: { automations: [{ id: 'auto-1', name: '朝ボード', enabled: true, lastRunAt: NOW, nextRunAt: NOW + DAY }] } })
    await writeFile(path.join(bin, 'orca'), `#!/bin/sh\necho '${automations}'\n`, { mode: 0o755 })
    process.env.PATH = `${bin}${path.delimiter}${PATH}`
    const body = path.join(dir, 'board.md')
    await writeFile(body, '中身')
    execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Work', '--kind', 'living', '--key', 'work-morning', '--title', '朝', '--summary', 'x', '--body-path', body, '--automation', 'auto-1'])
    execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Work', '--kind', 'report', '--title', '報告', '--summary', 'y', '--body-path', body])
    const handlers = new Map()
    activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } })
    await handlers.get('inbox.change')({ id: 'living-work-morning', read: true })
    await new Promise((resolve) => setTimeout(resolve, 5))
    await handlers.get('inbox.change')({ id: 'living-work-morning', read: false })
    const answer = await handlers.get('inbox.list')()
    assert.equal(answer.items.length, 2)
    const living = answer.items.find((item) => item.kind === 'living')
    assert.equal(living.automationName, '朝ボード')
    assert.equal(living.read, false)
    assert.deepEqual(JSON.parse(JSON.stringify(answer)), answer)
  } finally { process.env.PATH = PATH; deactivate(); await rm(dir, { recursive: true, force: true }); await rm(bin, { recursive: true, force: true }) }
})
