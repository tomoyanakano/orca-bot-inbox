import { atom, Badge, Button, Card, Callout, Heading, plugin, read, RelativeTime, Row, Select, set, Stack, Text, type PanelContext } from 'orca'
import type { Item } from './protocol'
import { AnswerForm, answerable } from './answer-form'

const items = atom<Item[]>([])
const selected = atom<string | null>(null)
const filter = atom('all')
const message = atom('')
const busy = atom(false)
const label = (kind: string) => ({ decision: 'Decision', report: 'Report', design: 'Design' }[kind] || kind)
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
async function open(item: Item) {
  try { await plugin.request('inbox.open', { id: item.id }) } catch (error) { set(message, String(error)) }
}
async function selectItem(item: Item) {
  set(selected, item.id)
  const opening = item.url || item.htmlPath
    ? plugin.request('inbox.open', { id: item.id }).then(() => '', (error) => String(error))
    : Promise.resolve('')
  if (!item.read) await change({ id: item.id, read: true })
  const error = await opening
  if (error) set(message, error)
}
export function setup(ctx: PanelContext) { ctx.subscriptions.push(plugin.on('inbox.changed', () => { void refresh() })); void refresh() }
export default function Panel() {
  const current = read(items).find((item) => item.id === read(selected))
  const view = read(filter)
  const visible = read(items).filter((item) => view === 'all' || (view === 'unread' ? !item.read : item.kind === view))
  return <Stack gap="md">
    <Row justify="between"><Heading>Bot Inbox</Heading><Button size="sm" variant="ghost" icon="refresh" onPress={refresh}>Refresh</Button></Row>
    {read(message) ? <Callout tone="danger">{read(message)}</Callout> : null}
    {current ? <Stack gap="md">
      <Button size="sm" variant="ghost" onPress={() => set(selected, null)}>← Inbox</Button>
      <Stack gap="xs"><Heading level={2}>{current.title}</Heading><Row gap="xs" wrap><Badge>{label(current.kind)}</Badge><Text muted>{current.bot} · </Text><RelativeTime at={Date.parse(current.createdAt)} muted />{!current.read ? <Badge tone="accent">Unread</Badge> : null}</Row></Stack>
      {current.summary ? <Stack gap="xs">{current.summary.split(/\r?\n/).map((line, index) => <Text key={index}>{line}</Text>)}</Stack> : null}
      {current.item ? <Text size="xs" muted>{'Orca item #' + current.item}</Text> : null}
      <Row gap="xs" wrap>{current.url || current.htmlPath ? <Button tone="accent" icon="open-external" onPress={() => open(current)}>{current.url ? 'Open link' : 'Open HTML'}</Button> : null}{!current.read ? <Button size="sm" variant="ghost" onPress={() => change({ id: current.id, read: true })}>Mark read</Button> : null}{current.status !== 'done' ? <Button size="sm" variant="ghost" onPress={() => change({ id: current.id, status: 'done', read: true })}>Done</Button> : <Badge tone="success">Done</Badge>}</Row>
      {answerable(current) ? <AnswerForm item={current} refresh={refresh} /> : null}
      {current.kind === 'decision' && current.item && !answerable(current) ? <Callout tone="accent" title={'Reply on Orca item #' + current.item}>Open Needs you in Orca and reply to this item.</Callout> : null}
    </Stack> : <Stack gap="sm">
      <Select label="Filter" value={view} onChange={(value) => set(filter, value)} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }, { value: 'decision', label: 'Decisions' }, { value: 'report', label: 'Reports' }, { value: 'design', label: 'Designs' }]} />
      {visible.map((item) => <Card key={item.id}><Stack gap="sm"><Row gap="xs" wrap><Badge tone={item.kind === 'decision' ? 'accent' : 'neutral'}>{label(item.kind)}</Badge>{!item.read ? <Badge tone="accent">Unread</Badge> : null}</Row><Button variant="ghost" onPress={() => selectItem(item)}>{item.title}</Button>{item.summary ? <Text>{item.summary.split(/\r?\n/)[0]}</Text> : null}{answerable(item) ? <Text tone="accent" weight="semibold">{item.answeredAt ? `答えました（問い ${item.questions!.length} 件）` : `問いが ${item.questions!.length} 件あります。開いて答えてください`}</Text> : item.kind === 'decision' && item.item ? <Stack gap="xs"><Text tone="accent" weight="semibold">{'Reply on Orca item #' + item.item}</Text><Text size="xs" muted>Open Needs you in Orca and reply to this item.</Text></Stack> : null}<Row gap="xs"><Text muted>{item.bot} · </Text><RelativeTime at={Date.parse(item.createdAt)} muted /></Row></Stack></Card>)}
      {!visible.length ? <Text muted>No items</Text> : null}
    </Stack>}
  </Stack>
}

