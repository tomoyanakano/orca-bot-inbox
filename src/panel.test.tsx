import { afterEach, assert, mockHost, mount, test, type TestPanel } from 'orca/testing'
import * as panelModule from './panel'
import type { Answer, Item } from './protocol'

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


test('questions are answered with radio choices and notes, without a preselected recommendation', async () => {
  const question = { id: 'range', text: '過去の分をどう取り込むか', reason: '手間が少ない', options: [{ id: 'A', label: '全期間を自動で取り込む', recommended: true }, { id: 'B', label: '接続するときに期間を選ぶ' }] }
  const entry = { id: '9', bot: 'Bot', kind: 'decision', title: 'Import', summary: 'Choose', createdAt: '2026-01-01T00:00:00Z', item: 21, status: 'open', read: true, questions: [question] }
  const sent: unknown[] = []
  let current: Item = entry
  const host = mockHost({ requests: {
    'inbox.list': () => ({ items: [current], errors: [] }),
    'inbox.open': () => ({}),
    'inbox.answer': (input: { id: string; answer: Answer }) => {
      sent.push(input)
      current = { ...entry, answer: input.answer, answeredAt: '2026-01-02T00:00:00Z', delivery: { ok: false, at: '2026-01-02T00:00:00Z', error: 'offline.' } }
      return {}
    }
  } })
  panel = await mount(panelModule, { host })
  assert.ok(panel.find({ text: /問いが 1 件/ }))
  await panel.press({ text: 'Import' })
  const radios = panel.find({ type: 'RadioGroup', label: /過去の分/ })!
  assert.equal(radios.props.value, '')
  assert.match(panel.find({ type: 'RadioGroup' })!.text + JSON.stringify(radios.props.options), /A: 全期間を自動で取り込む（おすすめ）/)
  assert.ok(panel.find({ text: '理由: 手間が少ない' }))
  assert.equal(panel.find({ text: /Reply on Orca item/ }), null)
  await panel.select(radios, 'B')
  await panel.type({ type: 'Textarea', label: '質問・備考' }, '期間は 1 年で')
  await panel.type({ type: 'Textarea', label: '全体の質問・備考' }, '急ぎません')
  await panel.press({ text: '答えを送る' })
  assert.deepEqual(sent, [{ id: '9', answer: { choices: { range: 'B' }, notes: { range: '期間は 1 年で' }, note: '急ぎません' } }])
  assert.ok(panel.find({ text: /bot に届けられませんでした: offline\./ }))
  assert.equal(panel.find({ type: 'RadioGroup' })!.props.value, 'B')
  assert.deepEqual(panel.errors, [])
})
