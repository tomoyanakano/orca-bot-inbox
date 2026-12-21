import { afterEach, assert, mockHost, mount, test, type TestPanel } from 'orca/testing'
import * as panelModule from './panel'
import type { Item } from './protocol'

let panel: TestPanel | undefined
afterEach(() => panel?.unmount())

const question = { id: 'range', text: '過去の分をどう取り込むか', options: [{ id: 'A', label: '全期間' }, { id: 'B', label: '期間を選ぶ' }] }

test('rows show two summary lines, open the page directly and mark done without a detail view', async () => {
  let entries: Item[] = [
    { id: '1', bot: 'Bot', kind: 'decision', title: 'Choose', summary: 'Topic\nConclusion\nPlease decide', createdAt: '2026-01-01T00:00:00Z', item: 12, htmlPath: '/tmp/a.html', status: 'open', read: false, questions: [question] },
    { id: '2', bot: 'Bot', kind: 'report', title: 'Report', summary: 'Report topic', createdAt: '2026-01-01T00:00:00Z', url: 'https://example.com', status: 'open', read: true, questions: [question], answeredAt: '2026-01-02T00:00:00Z', delivery: { ok: false, at: '2026-01-02T00:00:00Z', error: 'offline' } },
    { id: '3', bot: 'Bot', kind: 'design', title: 'Legacy', createdAt: '2026-01-01T00:00:00Z', item: 14, status: 'open', read: true }
  ]
  const opened: string[] = [], changes: unknown[] = []
  const host = mockHost({ requests: {
    'inbox.list': () => ({ items: entries, errors: [] }),
    'inbox.open': (input: { id: string }) => { opened.push(input.id); return {} },
    'inbox.change': (input: { id: string; read?: boolean; status?: string }) => {
      changes.push(input)
      entries = entries.map((entry) => entry.id === input.id ? { ...entry, ...input } as Item : entry)
      return { item: entries.find((entry) => entry.id === input.id)! }
    }
  } })
  panel = await mount(panelModule, { host })
  assert.ok(panel.find({ text: 'Topic' }))
  assert.ok(panel.find({ text: 'Conclusion' }))
  assert.equal(panel.find({ text: 'Please decide' }), null)
  assert.ok(panel.find({ text: '問いが 1 件あります。開いて答えてください' }))
  assert.ok(panel.find({ text: /bot に届いていません/ }))
  assert.equal(panel.find({ text: /Reply on Orca item/ }), null)
  assert.ok(panel.find({ text: /項目 #12/ }))

  await panel.press({ type: 'Button', text: 'Choose' })
  assert.deepEqual(opened, ['1'])
  assert.deepEqual(changes, [{ id: '1', read: true }])
  assert.equal(panel.find({ text: '← Inbox' }), null)
  assert.ok(panel.find({ type: 'Button', text: 'Report' }), 'the list stays in place')

  await panel.press({ type: 'Button', text: 'Legacy' })
  assert.deepEqual(opened, ['1'], 'entries without a page only get marked read')

  assert.equal(panel.findAll({ type: 'Button', text: 'Done' }).length, 3)
  await panel.press(panel.findAll({ type: 'Button', text: 'Done' })[1])
  assert.deepEqual(changes.at(-1), { id: '2', status: 'done', read: true })
  assert.equal(panel.findAll({ type: 'Button', text: 'Done' }).length, 2)
  assert.deepEqual(panel.errors, [])
})
