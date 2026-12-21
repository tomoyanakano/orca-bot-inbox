import './free-port.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import activate, { deactivate } from '../src/worker.mjs'

test('decisions require an item and the CLI rejects unknown options', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const args = ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'decision', '--title', 'Choice', '--summary', 'The choice.\nRecommendation.\nPlease decide.', '--url', 'https://example.com']
    assert.match(spawnSync(process.execPath, args, { encoding: 'utf8' }).stderr, /requires --item/)
    assert.match(spawnSync(process.execPath, [...args, '--item', '0'], { encoding: 'utf8' }).stderr, /positive number/)
    assert.match(spawnSync(process.execPath, [...args, '--item', '12', '--questions', '[]'], { encoding: 'utf8' }).stderr, /Unknown option/)
    const [id, link, markdown] = execFileSync(process.execPath, [...args, '--item', '12'], { encoding: 'utf8' }).trim().split('\n')
    assert.equal(link, 'https://example.com')
    assert.equal(markdown, '[Bot Inbox で「Choice」を開く](https://example.com)')
    const item = JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8'))
    assert.equal(item.item, 12)
    assert.equal(item.summary, 'The choice.\nRecommendation.\nPlease decide.')
    assert.equal(item.questions, undefined)
    assert.equal(item.answers, undefined)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('worker reads legacy items and persists read and done without delivery', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const id = execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'report', '--title', 'Report', '--summary', 'Report summary', '--url', 'https://example.com'], { encoding: 'utf8' }).split('\n')[0]
    const entry = JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8'))
    delete entry.summary
    await writeFile(path.join(dir, `${id}.json`), JSON.stringify({ ...entry, questions: [{ ask: 'Old question', options: ['A'] }], delivery: 'failed: offline' }))
    const handlers = new Map()
    activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } })
    assert.equal(handlers.has('inbox.send'), false)
    await handlers.get('inbox.change')({ id, read: true, status: 'done' })
    const item = (await handlers.get('inbox.list')()).items[0]
    assert.equal(item.summary, undefined)
    assert.equal(item.read, true)
    assert.equal(item.status, 'done')
    assert.equal(JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8')).read, false)
    await writeFile(path.join(dir, 'bad.json'), '{')
    assert.equal((await handlers.get('inbox.list')()).errors.length, 1)
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('CLI requires a nonblank summary', () => {
  const args = ['bin/inbox-add.mjs', '--bot', 'Example', '--kind', 'report', '--title', 'Report', '--url', 'https://example.com']
  assert.match(spawnSync(process.execPath, args, { encoding: 'utf8' }).stderr, /--summary/)
  assert.match(spawnSync(process.execPath, [...args, '--summary', '  '], { encoding: 'utf8' }).stderr, /--summary/)
})
