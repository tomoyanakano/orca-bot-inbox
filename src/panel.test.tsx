import { afterEach, assert, mockHost, mount, test, type TestPanel } from 'orca/testing'
import * as panelModule from './panel'

let panel: TestPanel | undefined
afterEach(() => panel?.unmount())

test('summaries, decision guidance and opening details', async () => {
  const entries = [
    { id: '1', bot: 'Bot', kind: 'decision', title: 'Choose', summary: 'Topic\nConclusion\nPlease decide', createdAt: '2026-01-01T00:00:00Z', item: 12, url: 'https://example.com', status: 'open', read: true },
    { id: '2', bot: 'Bot', kind: 'report', title: 'Report', summary: 'Report topic\nDetails', createdAt: '2026-01-01T00:00:00Z', item: 13, htmlPath: '/tmp/report.html', status: 'open', read: true },
    { id: '3', bot: 'Bot', kind: 'design', title: 'Legacy', createdAt: '2026-01-01T00:00:00Z', item: 14, status: 'open', read: true }
  ]
  const opened: string[] = []
  const host = mockHost({ requests: {
    'inbox.list': () => ({ items: entries, errors: [] }),
    'inbox.open': (input: { id: string }) => { opened.push(input.id); return {} }
  } })
  panel = await mount(panelModule, { host })
  assert.ok(panel.find({ text: 'Topic' }))
  assert.equal(panel.find({ text: 'Conclusion' }), null)
  assert.ok(panel.find({ text: 'Reply on Orca item #12' }))
  assert.equal(panel.find({ text: 'Reply on Orca item #13' }), null)
  await panel.press({ text: 'Choose' })
  assert.deepEqual(opened, ['1'])
  assert.ok(panel.find({ text: 'Conclusion' }))
  assert.ok(panel.find({ text: 'Please decide' }))
  await panel.press({ text: '← Inbox' })
  await panel.press({ type: 'Button', text: 'Report' })
  assert.deepEqual(opened, ['1', '2'])
  assert.ok(panel.find({ text: 'Orca item #13' }))
  assert.equal(panel.find({ text: 'Reply on Orca item #13' }), null)
  await panel.press({ text: '← Inbox' })
  await panel.press({ text: 'Legacy' })
  assert.deepEqual(opened, ['1', '2'])
  assert.ok(panel.find({ text: 'Orca item #14' }))
  assert.deepEqual(panel.errors, [])
})

