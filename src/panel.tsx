import { atom, Badge, Button, Card, Callout, Heading, plugin, read, RelativeTime, Row, Select, set, Stack, Text, type PanelContext } from 'orca'
import type { Item } from './protocol'

const items = atom<Item[]>([])
const filter = atom('all')
const message = atom('')
const busy = atom(false)
const label = (kind: string) => ({ decision: 'Decision', report: 'Report', design: 'Design', living: 'Living' }[kind] || kind)
// Older entries stored { ask, options: [string] }; only the current shape is answerable in the page.
const questionCount = (item: Item) => Array.isArray(item.questions) && item.questions.every((q) => typeof q?.text === 'string' && Array.isArray(q.options)) ? item.questions.length : 0
async function refresh() {
  try { const result = await plugin.request('inbox.list'); set(items, result.items); set(message, result.errors.join('\n')) }
  catch (error) { set(message, String(error)) }
}
async function change(input: { id: string; read?: boolean; status?: string }) {
  if (read(busy)) return
  set(busy, true)
  try { await plugin.request('inbox.change', input); await refresh() } catch (error) { await refresh(); set(message, String(error)) }
  finally { set(busy, false) }
}
async function openItem(item: Item) {
  const opening = item.url || item.htmlPath
    ? plugin.request('inbox.open', { id: item.id }).then(() => '', (error) => String(error))
    : Promise.resolve('')
  if (!item.read) await change({ id: item.id, read: true })
  const error = await opening
  if (error) set(message, error)
}
function answerText(item: Item) {
  const count = questionCount(item)
  if (!count) return null
  if (!item.answeredAt) return `問いが ${count} 件あります。開いて答えてください`
  if (item.delivery && !item.delivery.ok) return '答えは保存しましたが、bot に届いていません。開いて送り直してください'
  return '答えました'
}
function Entry({ item }: { item: Item }) {
  const summary = item.summary?.split(/\r?\n/).filter((line) => line.trim()).slice(0, 2) ?? []
  const answer = answerText(item)
  return <Card>
    <Stack gap="xs">
      <Row gap="xs" wrap>
        <Badge tone={item.kind === 'decision' ? 'accent' : 'neutral'}>{label(item.kind)}</Badge>
        {!item.read ? <Badge tone="accent">Unread</Badge> : null}
        {item.status === 'done' ? <Badge tone="success">Done</Badge> : null}
      </Row>
      <Button variant="ghost" icon={item.url || item.htmlPath ? 'open-external' : undefined} onPress={() => openItem(item)}>{item.title}</Button>
      {summary.map((line, index) => <Text key={index} size="sm">{line}</Text>)}
      {answer ? <Text tone={item.delivery && !item.delivery.ok ? 'warning' : 'accent'} weight="semibold">{answer}</Text> : null}
      <Row justify="between" gap="xs" wrap>
        <Row gap="xs"><Text size="xs" muted>{item.bot + (item.item ? ` · 項目 #${item.item}` : '') + ' · '}</Text><RelativeTime at={Date.parse(item.updatedAt ?? item.createdAt)} muted /></Row>
        {item.status !== 'done' ? <Button size="sm" variant="ghost" icon="check" onPress={() => change({ id: item.id, status: 'done', read: true })}>Done</Button> : null}
      </Row>
    </Stack>
  </Card>
}
function LivingEntry({ item }: { item: Item }) {
  const updated = Date.parse(item.updatedAt ?? item.createdAt)
  return <Card>
    <Stack gap="xs">
      <Row gap="xs" wrap>
        <Button variant="ghost" icon="open-external" onPress={() => openItem(item)}>{item.title}</Button>
        {!item.read ? <Badge tone="accent">新しい版</Badge> : null}
        {item.stale ? <Badge tone="warning">古い</Badge> : null}
      </Row>
      {item.stale ? <Text size="sm" tone="warning">{item.stale}</Text> : null}
      <Row justify="between" gap="xs" wrap>
        <Row gap="xs"><Text size="xs" muted>{[item.bot, item.automationName].filter(Boolean).join(' · ') + ' · 最終更新'}</Text><RelativeTime at={updated} muted /></Row>
        <Button size="sm" variant="ghost" icon="check" onPress={() => change({ id: item.id, status: 'done', read: true })}>片付ける</Button>
      </Row>
    </Stack>
  </Card>
}
// Staleness and the 過去 rule change with time alone, so the list is refreshed every minute too.
export function setup(ctx: PanelContext) {
  const timer = setInterval(() => { void refresh() }, 60_000)
  ctx.subscriptions.push(plugin.on('inbox.changed', () => { void refresh() }), { dispose: () => clearInterval(timer) })
  void refresh()
}
export default function Panel() {
  const view = read(filter)
  const all = read(items)
  const living = view === 'past' ? [] : all.filter((item) => item.kind === 'living' && !item.past)
  const visible = view === 'past'
    ? all.filter((item) => item.past)
    : all.filter((item) => item.kind !== 'living' && !item.past && (view === 'all' || (view === 'unread' ? !item.read : item.kind === view)))
  return <Stack gap="md">
    <Row justify="between"><Heading>Bot Inbox</Heading><Button size="sm" variant="ghost" icon="refresh" onPress={refresh}>Refresh</Button></Row>
    {read(message) ? <Callout tone="danger">{read(message)}</Callout> : null}
    <Select label="Filter" value={view} onChange={(value) => set(filter, value)} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }, { value: 'decision', label: 'Decisions' }, { value: 'report', label: 'Reports' }, { value: 'design', label: 'Designs' }, { value: 'past', label: '過去' }]} />
    {living.length ? <Stack gap="xs"><Text size="sm" weight="semibold" muted>見続けるページ</Text>{living.map((item) => <LivingEntry key={item.id} item={item} />)}</Stack> : null}
    {visible.map((item) => <Entry key={item.id} item={item} />)}
    {!visible.length && !living.length ? <Text muted>No items</Text> : null}
  </Stack>
}
