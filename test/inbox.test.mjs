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
    activate({ settings: { get: async () => dir }, log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: (name) => { if (name === 'inbox.changed') notify() } } })
    const list = await handlers.get('inbox.list')()
    assert.equal(list.items[0].id, id)
    await assert.rejects(() => handlers.get('inbox.change')({ id, index: 0, answer: 'C' }))
    await Promise.all([handlers.get('inbox.change')({ id, index: 0, answer: 'A' }), handlers.get('inbox.change')({ id, read: true })])
    const item = (await handlers.get('inbox.list')()).items[0]
    assert.equal(item.answers['0'], 'A')
    assert.equal(item.delivery, 'pending')
    assert.equal(item.status, 'answered')
    assert.equal(item.read, true)
    assert.deepEqual(JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8')).answers, {})
    await writeFile(path.join(dir, 'bad.json'), '{')
    await Promise.race([changed, new Promise((_, reject) => setTimeout(() => reject(new Error('No filesystem change event')), 2000))])
    assert.equal((await handlers.get('inbox.list')()).errors.length, 1)
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})
