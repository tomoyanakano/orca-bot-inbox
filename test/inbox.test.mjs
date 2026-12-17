import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import activate, { deactivate } from '../src/worker.mjs'

test('CLI and worker persist answers and filter malformed files', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const id = execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'decision', '--title', 'Choice', '--url', 'https://example.com', '--questions', JSON.stringify([{ ask: 'Pick', options: ['A', 'B'], recommended: 'A' }])], { encoding: 'utf8' }).trim()
    const handlers = new Map()
    let notify
    const changed = new Promise((resolve) => { notify = resolve })
    const calls = []
    activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: (name) => { if (name === 'inbox.changed') notify() } } }, async (...args) => { calls.push(args) })
    const list = await handlers.get('inbox.list')()
    assert.equal(list.items[0].id, id)
    await assert.rejects(() => handlers.get('inbox.change')({ id, index: 0, answer: 'C' }))
    await Promise.all([handlers.get('inbox.change')({ id, index: 0, answer: 'A' }), handlers.get('inbox.change')({ id, read: true })])
    const item = (await handlers.get('inbox.list')()).items[0]
    assert.equal(item.answers['0'], 'A')
    assert.equal(item.delivery, 'sent')
    assert.equal(calls.length, 1)
    assert.match(calls[0][1].join(' '), /Pick\nAnswer: A/)
    assert.equal(item.status, 'answered')
    assert.equal(item.read, true)
    assert.deepEqual(JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8')).answers, {})
    await writeFile(path.join(dir, 'bad.json'), '{')
    await Promise.race([changed, new Promise((_, reject) => setTimeout(() => reject(new Error('No filesystem change event')), 2000))])
    assert.equal((await handlers.get('inbox.list')()).errors.length, 1)
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('multiple answers require send and failures can be retried', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const questions = [{ ask: 'First', options: ['A', 'B'] }, { ask: 'Second', options: ['C', 'D'] }]
    const id = execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'decision', '--title', 'Choices', '--url', 'https://example.com', '--questions', JSON.stringify(questions)], { encoding: 'utf8' }).trim()
    const handlers = new Map(); let calls = 0
    activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} } }, async () => { if (++calls === 1) throw new Error('offline') })
    await handlers.get('inbox.change')({ id, index: 0, answer: 'A' })
    await assert.rejects(() => handlers.get('inbox.send')({ id }), /Answer every question/)
    await handlers.get('inbox.change')({ id, index: 1, answer: 'C' })
    assert.equal(calls, 0)
    assert.match((await handlers.get('inbox.send')({ id })).item.delivery, /failed: offline/)
    assert.equal((await handlers.get('inbox.send')({ id })).item.delivery, 'sent')
    assert.equal(calls, 2)
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})
