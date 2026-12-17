import { atom, Badge, Button, Card, Callout, Heading, plugin, RadioGroup, read, RelativeTime, Row, Select, set, Stack, Text, type PanelContext } from 'orca'
import type { Item } from './protocol'

const items = atom<Item[]>([])
const selected = atom<string | null>(null)
const filter = atom('all')
const message = atom('')
const busy = atom(false)
const label = (kind: string) => ({ decision: 'Decision', report: 'Report', design: 'Design' }[kind] || kind)
const needsAnswer = (item: Item) => item.kind === 'decision' && item.status !== 'done' && item.delivery !== 'sent'
const complete = (item: Item) => !!item.questions?.length && item.questions.every((_, i) => !!item.answers?.[i])
async function refresh() {
  try { const result = await plugin.request('inbox.list'); set(items, result.items); set(message, result.errors.join('\n')) }
  catch (error) { set(message, String(error)) }
}
async function change(input: { id: string; read?: boolean; status?: string; index?: number; answer?: string }) {
  if (read(busy)) return
  set(busy, true)
  try { await plugin.request('inbox.change', input); await refresh() } catch (error) { await refresh(); set(message, String(error)) }
  finally { set(busy, false) }
}
async function selectItem(item: Item) {
  set(selected, item.id)
  if (!item.read) await change({ id: item.id, read: true })
}
async function open(item: Item) {
  try { await plugin.request('inbox.open', { id: item.id }) } catch (error) { set(message, String(error)) }
}
async function send(id: string) {
  if (read(busy)) return
  set(busy, true)
  try { await plugin.request('inbox.send', { id }); await refresh() } catch (error) { await refresh(); set(message, String(error)) }
  finally { set(busy, false) }
}
export function setup(ctx: PanelContext) { ctx.subscriptions.push(plugin.on('inbox.changed', () => { void refresh() })); void refresh() }
export default function Panel() {
  const current = read(items).find((item) => item.id === read(selected))
  const view = read(filter)
  const visible = read(items).filter((item) => view === 'all' || (view === 'unread' ? !item.read : item.kind === view)).slice().sort((a, b) => Number(needsAnswer(b)) - Number(needsAnswer(a)))
  return <Stack gap="md">
    <Row justify="between"><Heading>Bot Inbox</Heading><Button size="sm" variant="ghost" icon="refresh" onPress={refresh}>Refresh</Button></Row>
    {read(message) ? <Callout tone="danger">{read(message)}</Callout> : null}
    {current ? <Stack gap="md">
      <Button size="sm" variant="ghost" onPress={() => set(selected, null)}>← Inbox</Button>
      <Stack gap="xs"><Heading level={2}>{current.title}</Heading><Row gap="xs" wrap><Badge>{label(current.kind)}</Badge><Text muted>{current.bot} · </Text><RelativeTime at={Date.parse(current.createdAt)} muted />{!current.read ? <Badge tone="accent">Unread</Badge> : null}</Row></Stack>
      <Row gap="xs" wrap>{current.url || current.htmlPath ? <Button tone="accent" icon="open-external" onPress={() => open(current)}>{current.url ? 'Open link' : 'Open HTML'}</Button> : null}{!current.read ? <Button size="sm" variant="ghost" onPress={() => change({ id: current.id, read: true })}>Mark read</Button> : null}{current.status !== 'done' ? <Button size="sm" variant="ghost" onPress={() => change({ id: current.id, status: 'done', read: true })}>Done</Button> : <Badge tone="success">Done</Badge>}</Row>
      {(current.questions || []).map((q, index) => <Card key={String(index)}><Stack gap="sm"><RadioGroup label={q.ask} value={current.answers?.[index] || ''} disabled={read(busy) || current.delivery === 'sent'} options={q.options.map((option) => ({ value: option, label: `${option}${q.recommended === option ? ' · Recommended' : ''}` }))} onChange={(answer) => change({ id: current.id, index, answer })} />{current.questions?.length === 1 && current.delivery !== 'sent' ? <Text size="sm" muted>Select an answer to send it to the bot.</Text> : null}</Stack></Card>)}
      {read(busy) ? <Text muted>Saving and sending…</Text> : null}
      {current.delivery === 'sent' ? <Callout tone="success" title="Sent">Your answers were sent to the bot.</Callout> : null}
      {current.delivery?.startsWith('failed:') ? <Callout tone="danger" title="Could not send">{current.delivery.slice(7).trim()}</Callout> : null}
      {complete(current) && current.delivery !== 'sent' ? <Button tone="accent" disabled={read(busy)} onPress={() => send(current.id)}>{current.delivery?.startsWith('failed:') || current.delivery === 'pending' ? 'Retry sending' : 'Send answers to bot'}</Button> : null}
    </Stack> : <Stack gap="sm">
      <Select label="Filter" value={view} onChange={(value) => set(filter, value)} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }, { value: 'decision', label: 'Decisions' }, { value: 'report', label: 'Reports' }, { value: 'design', label: 'Designs' }]} />
      {visible.map((item) => <Card key={item.id}><Stack gap="sm"><Row gap="xs" wrap><Badge tone={item.kind === 'decision' ? 'accent' : 'neutral'}>{label(item.kind)}</Badge>{needsAnswer(item) ? <Badge tone="warning">Needs answer</Badge> : null}{!item.read ? <Badge tone="accent">Unread</Badge> : null}{item.delivery === 'sent' ? <Badge tone="success">Sent</Badge> : null}{item.delivery?.startsWith('failed:') ? <Badge tone="danger">Send failed</Badge> : null}</Row><Button variant="ghost" onPress={() => selectItem(item)}>{item.title}</Button><Row gap="xs"><Text muted>{item.bot} · </Text><RelativeTime at={Date.parse(item.createdAt)} muted /></Row></Stack></Card>)}
      {!visible.length ? <Text muted>No items</Text> : null}
    </Stack>}
  </Stack>
}
