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
    'inbox.list': () => ({ items: entries, errors: [], language: 'ja' }),
    'inbox.open': (input: { id: string }) => { opened.push(input.id); return {} },
    'inbox.change': (input: { id: string; read?: boolean; status?: string }) => {
      changes.push(input)
      entries = entries.map((entry) => entry.id === input.id ? { ...entry, ...input } as Item : entry)
      return { item: entries.find((entry) => entry.id === input.id)! }
    }
  } })
  panel = await mount(panelModule, { locale: 'ja', host })
  assert.equal(panel.find({ text: 'いつも見るページ' }), null, 'pinned section hides when there are no living pages')
  assert.ok(panel.find({ type: 'Heading', text: '届いたもの' }))
  assert.ok(panel.find({ text: 'Topic' }))
  assert.ok(panel.find({ text: 'Conclusion' }))
  assert.equal(panel.find({ text: 'Please decide' }), null)
  assert.ok(panel.find({ text: '問いが 1 件あります。開いて答えてください' }))
  assert.ok(panel.find({ text: /bot に届いていません/ }))
  assert.equal(panel.find({ text: /Reply on Orca item/ }), null)
  assert.ok(panel.find({ text: /項目 #12/ }))

  await panel.press({ type: 'ListItem', text: 'Choose' })
  assert.deepEqual(opened, ['1'])
  assert.deepEqual(changes, [{ id: '1', read: true }])
  assert.equal(panel.find({ text: '← Inbox' }), null)
  assert.ok(panel.find({ type: 'ListItem', text: 'Report' }), 'the list stays in place')

  await panel.press({ type: 'ListItem', text: 'Legacy' })
  assert.deepEqual(opened, ['1'], 'entries without a page only get marked read')

  assert.equal(panel.findAll({ type: 'Button', text: '完了' }).length, 3)
  await panel.press(panel.findAll({ type: 'Button', text: '完了' })[1])
  assert.deepEqual(changes.at(-1), { id: '2', status: 'done', read: true })
  assert.equal(panel.findAll({ type: 'Button', text: '完了' }).length, 2)
  assert.deepEqual(panel.errors, [])
  assert.deepEqual(panel.warnings, [])
})

test('Living pages are separated above incoming items with a subtle archive action, and past pages wait under 過去', async () => {
  let entries: Item[] = [
    { id: 'r', bot: 'Bot', kind: 'report', title: 'Fresh report', summary: 'New', createdAt: '2026-12-20T00:00:00Z', status: 'open', read: false, past: false },
    { id: 'old', bot: 'Bot', kind: 'report', title: 'Old report', summary: 'Old', createdAt: '2026-12-01T00:00:00Z', status: 'open', read: true, past: true },
    { id: 'living-work-morning', bot: 'Work', kind: 'living', title: '朝のまとめ', summary: '判断待ちは 3 件', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-21T08:31:00Z', automationName: '朝のまとめ', htmlPath: '/tmp/l.html', status: 'open', read: false, stale: '最後の実行で更新されていません', past: false }
  ]
  const changes: unknown[] = []
  const host = mockHost({ requests: {
    'inbox.list': () => ({ items: entries, errors: [], language: 'ja' }),
    'inbox.change': (input: { id: string; read?: boolean; status?: string }) => {
      changes.push(input)
      entries = entries.map((entry) => entry.id === input.id ? { ...entry, ...input, past: input.status === 'done' ? true : entry.past } as Item : entry)
      return { item: entries.find((entry) => entry.id === input.id)! }
    }
  } })
  panel = await mount(panelModule, { locale: 'ja', host })
  const rows = panel.findAll({ type: 'ListItem' }).map((row) => row.text)
  assert.ok(rows.findIndex((text) => text.includes('朝のまとめ')) < rows.findIndex((text) => text.includes('Fresh report')), 'Living comes first')
  assert.ok(panel.find({ type: 'Heading', text: 'いつも見るページ' }))
  assert.ok(panel.find({ type: 'Heading', text: '届いたもの' }))
  assert.ok(panel.find({ text: '新しい版' }))
  assert.ok(panel.find({ text: '古い' }))
  assert.ok(panel.find({ text: '最後の実行で更新されていません' }))
  assert.ok(panel.find({ text: /Work · 朝のまとめ · 最終更新/ }))
  assert.equal(panel.find({ type: 'ListItem', text: 'Old report' }), null)
  const putAway = panel.find({ type: 'IconButton', label: '片付ける' })
  assert.ok(putAway)
  assert.equal(putAway.props.tooltip, '一覧から片付ける（過去へ移動）')

  await panel.select({ type: 'Select' }, 'decision')
  assert.ok(panel.find({ type: 'Heading', text: 'いつも見るページ' }))
  assert.ok(panel.find({ type: 'Heading', text: '届いたもの' }))
  assert.ok(panel.find({ text: 'この絞り込みに当てはまるものはありません' }))

  await panel.select({ type: 'Select' }, 'past')
  assert.ok(panel.find({ type: 'Heading', text: '過去' }))
  assert.ok(panel.find({ type: 'ListItem', text: 'Old report' }))
  assert.equal(panel.find({ type: 'ListItem', text: 'Fresh report' }), null)
  assert.equal(panel.find({ text: 'いつも見るページ' }), null)
  assert.equal(panel.find({ text: '届いたもの' }), null)

  await panel.select({ type: 'Select' }, 'all')
  await panel.press({ type: 'IconButton', label: '片付ける' })
  assert.deepEqual(changes, [{ id: 'living-work-morning', status: 'done', read: true }])
  assert.equal(panel.find({ text: 'いつも見るページ' }), null)
  assert.ok(panel.find({ type: 'Heading', text: '届いたもの' }))
  assert.deepEqual(panel.errors, [])
  assert.deepEqual(panel.warnings, [])
})

test('Living-only and empty lists stay readable without broken sections', async () => {
  const livingOnly: Item[] = [
    { id: 'living-board', bot: 'SampleBot', kind: 'living', title: '固定ボード', summary: '概要', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-21T08:00:00Z', htmlPath: '/tmp/b.html', status: 'open', read: true, past: false }
  ]
  panel = await mount(panelModule, { locale: 'ja', host: mockHost({ requests: { 'inbox.list': () => ({ items: livingOnly, errors: [], language: 'ja' }) } }) })
  assert.ok(panel.find({ type: 'Heading', text: 'いつも見るページ' }))
  assert.ok(panel.find({ type: 'Heading', text: '届いたもの' }))
  assert.ok(panel.find({ text: 'いま届いているものはありません' }))
  assert.deepEqual(panel.errors, [])
  await panel.unmount()

  panel = await mount(panelModule, { locale: 'ja', host: mockHost({ requests: { 'inbox.list': () => ({ items: [], errors: [], language: 'ja' }) } }) })
  assert.equal(panel.find({ text: 'いつも見るページ' }), null)
  assert.equal(panel.find({ text: '届いたもの' }), null)
  assert.ok(panel.find({ text: '項目はありません' }))
  assert.deepEqual(panel.errors, [])
  assert.deepEqual(panel.warnings, [])
})

test('the chosen language is used for everything Inbox writes, whatever language Orca is in', async () => {
  const entries: Item[] = [
    { id: 'd', bot: 'Bot', kind: 'decision', title: 'Choose', summary: 'Topic', createdAt: '2026-01-01T00:00:00Z', item: 12, htmlPath: '/tmp/a.html', status: 'open', read: false, questions: [question] },
    { id: 'l', bot: 'Work', kind: 'living', title: 'Board', summary: 'S', createdAt: '2026-01-01T00:00:00Z', htmlPath: '/tmp/l.html', status: 'open', read: false, stale: 'Reason' }
  ]
  const shown = async (language: 'en' | 'ja', locale: string) => {
    const mounted = await mount(panelModule, { locale, host: mockHost({ requests: { 'inbox.list': () => ({ items: entries, errors: [], language }) } }) })
    const result = { text: JSON.stringify(mounted.tree()), relative: mounted.findAll({ type: 'RelativeTime' }).length }
    assert.deepEqual([mounted.errors, mounted.warnings], [[], []])
    await mounted.unmount()
    return result
  }
  const english = await shown('en', 'ja')
  assert.match(english.text, /Pinned pages/)
  assert.match(english.text, /Questions to answer: 1/)
  assert.equal(/[\u3040-\u30ff\u4e00-\u9fff]/.test(english.text), false)
  assert.equal(english.relative, 0, "RelativeTime would be in Orca's language")
  const japanese = await shown('ja', 'en-US')
  assert.match(japanese.text, /いつも見るページ/)
  assert.equal(/Unread|Refresh|Filter|Decision|Done/.test(japanese.text), false)
  assert.equal((await shown('en', 'en-US')).relative, 2)
})
