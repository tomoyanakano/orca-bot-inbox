import { atom, Badge, Button, Heading, plugin, read, Row, Select, set, Stack, Text, type PanelContext } from 'orca'
import type { Item } from './protocol'
const items = atom<Item[]>([])
const selected = atom<string | null>(null)
const filter = atom('all')
const message = atom('')
const html = atom('')
async function refresh() {
  try { const result = await plugin.request('inbox.list'); set(items, result.items); set(message, result.errors.join('\n')) }
  catch (error) { set(message, String(error)) }
}
async function change(input: { id: string; read?: boolean; status?: string; index?: number; answer?: string }) {
  try { await plugin.request('inbox.change', input); await refresh() } catch (error) { set(message, String(error)) }
}
async function open(item: Item) {
  set(selected, item.id); set(html, '')
  try { const result = await plugin.request('inbox.open', { id: item.id }); if (result.html) set(html, result.html) }
  catch (error) { set(message, String(error)) }
}
async function send(id: string) {
  try { const result = await plugin.request('inbox.send', { id }); await refresh(); set(message, `Delivery: ${result.item.delivery}`) }
  catch (error) { set(message, String(error)) }
}
export function setup(_ctx: PanelContext) { void refresh() }
export default function Panel() {
  const current = read(items).find((item) => item.id === read(selected))
  const view = read(filter)
  const visible = read(items).filter((item) => view === 'all' || (view === 'unread' ? !item.read : item.kind === view))
  return <Stack gap="md">
    <Row justify="between"><Heading>Bot Inbox</Heading><Button onPress={refresh}>Refresh</Button></Row>
    {read(message) ? <Text tone="danger">{read(message)}</Text> : null}
    {current ? <Stack gap="sm">
      <Button onPress={() => { set(selected, null); set(html, '') }}>Back</Button>
      <Heading>{current.title}</Heading><Text muted>{current.bot} · {current.kind} · {current.createdAt}</Text>
      <Row gap="xs"><Button onPress={() => change({ id: current.id, read: true })}>Mark read</Button><Button onPress={() => change({ id: current.id, status: 'done', read: true })}>Done</Button></Row>
      {(current.questions || []).map((q, index) => <Stack gap="xs" key={String(index)}><Text weight="semibold">{q.ask}</Text>{q.options.map((option) => <Button key={option} variant={current.answers?.[index] === option ? 'primary' : 'secondary'} onPress={() => change({ id: current.id, index, answer: option })}>{option}{q.recommended === option ? ' ★ Recommended' : ''}</Button>)}</Stack>)}
      {current.questions?.length ? <Button onPress={() => send(current.id)}>Send answers to bot</Button> : null}
      {current.delivery ? <Text>Delivery: {current.delivery}</Text> : null}
      {read(html) ? <Text>{read(html)}</Text> : null}
    </Stack> : <Stack gap="sm">
      <Select label="Filter" value={view} onChange={(value) => set(filter, value)} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }, { value: 'decision', label: 'Decisions' }, { value: 'report', label: 'Reports' }, { value: 'design', label: 'Designs' }]} />
      {visible.map((item) => <Stack key={item.id} gap="xs"><Button onPress={() => open(item)}>{item.title}</Button><Row gap="xs"><Badge>{item.kind}</Badge><Text muted>{item.bot} · {item.createdAt}{item.read ? '' : ' · Unread'}</Text></Row></Stack>)}
      {!visible.length ? <Text muted>No items</Text> : null}
    </Stack>}
  </Stack>
}
