import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import activate from '../src/worker.mjs'

test('CLI and worker persist answers and filter malformed files', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const id = execFileSync(process.execPath, ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'decision', '--title', 'Choice', '--url', 'https://example.com', '--questions', JSON.stringify([{ ask: 'Pick', options: ['A', 'B'], recommended: 'A' }])], { encoding: 'utf8' }).trim()
    const handlers = new Map()
    activate({ settings: { get: async () => dir }, panels: { handle: (name, fn) => handlers.set(name, fn) } })
    const list = await handlers.get('inbox.list')()
    assert.equal(list.items[0].id, id)
    await assert.rejects(() => handlers.get('inbox.change')({ id, index: 0, answer: 'C' }))
    await handlers.get('inbox.change')({ id, index: 0, answer: 'A' })
    const item = JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8'))
    assert.equal(item.answers['0'], 'A')
    assert.equal(item.delivery, 'pending')
    assert.equal(item.status, 'answered')
  } finally { await rm(dir, { recursive: true, force: true }) }
})
