import { atom, Badge, Box, Button, Card, Callout, Heading, IconButton, List, ListItem, plugin, read, RelativeTime, Row, Select, Separator, set, Stack, Text, type PanelContext } from 'orca'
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
function SectionHeader({ title, count }: { title: string; count: number }) {
  return <Row justify="between" gap="xs">
    <Heading level={2}>{title}</Heading>
    <Text size="xs" muted>{count} 件</Text>
  </Row>
}
function Entry({ item }: { item: Item }) {
  const summary = item.summary?.split(/\r?\n/).filter((line) => line.trim()).slice(0, 2) ?? []
  const answer = answerText(item)
  const meta = item.bot + (item.item ? ` · 項目 #${item.item}` : '') + ' · '
  return <Card>
    <Stack gap="xs">
      <Row gap="xs" wrap>
        <Badge tone={item.kind === 'decision' ? 'accent' : 'neutral'}>{label(item.kind)}</Badge>
        {!item.read ? <Badge tone="accent">Unread</Badge> : null}
        {item.status === 'done' ? <Badge tone="success">Done</Badge> : null}
      </Row>
      <List>
        <ListItem icon={item.url || item.htmlPath ? 'open-external' : undefined} onPress={() => openItem(item)}>
          <Text size="sm" weight="semibold">{item.title}</Text>
        </ListItem>
      </List>
      {summary.map((line, index) => <Text key={index} size="sm">{line}</Text>)}
      {answer ? <Text tone={item.delivery && !item.delivery.ok ? 'warning' : 'accent'} weight="semibold">{answer}</Text> : null}
      <Row justify="between" gap="xs" wrap>
        <Text size="xs" muted>{meta}<RelativeTime at={Date.parse(item.updatedAt ?? item.createdAt)} muted /></Text>
        {item.status !== 'done' ? <Button size="sm" variant="ghost" icon="check" onPress={() => change({ id: item.id, status: 'done', read: true })}>Done</Button> : null}
      </Row>
    </Stack>
  </Card>
}
function LivingEntry({ item }: { item: Item }) {
  const updated = Date.parse(item.updatedAt ?? item.createdAt)
  const meta = [item.bot, item.automationName].filter(Boolean).join(' · ')
  return <Box direction="row" align="start" gap="xs" padding="xs">
    <Box grow>
      <List>
        <ListItem icon="open-external" onPress={() => openItem(item)}>
          <Row gap="xs" wrap>
            <Text size="sm" weight="medium">{item.title}</Text>
            {!item.read ? <Badge tone="accent">新しい版</Badge> : null}
            {item.stale ? <Badge tone="warning">古い</Badge> : null}
          </Row>
          <Text size="xs" muted>{meta ? `${meta} · 最終更新 ` : '最終更新 '}<RelativeTime at={updated} muted /></Text>
          {item.stale ? <Text size="xs" tone="warning">{item.stale}</Text> : null}
        </ListItem>
      </List>
    </Box>
    <Box shrink={false} paddingY="xs">
      <IconButton size="xs" variant="ghost" icon="close" label="片付ける" tooltip="一覧から片付ける（過去へ移動）" onPress={() => change({ id: item.id, status: 'done', read: true })} />
    </Box>
  </Box>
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
  const showIncoming = view === 'past' ? visible.length > 0 : visible.length > 0 || living.length > 0
  return <Stack gap="md">
    <Row justify="between"><Heading>Bot Inbox</Heading><Button size="sm" variant="ghost" icon="refresh" onPress={refresh}>Refresh</Button></Row>
    {read(message) ? <Callout tone="danger">{read(message)}</Callout> : null}
    <Select label="Filter" value={view} onChange={(value) => set(filter, value)} options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }, { value: 'decision', label: 'Decisions' }, { value: 'report', label: 'Reports' }, { value: 'design', label: 'Designs' }, { value: 'past', label: '過去' }]} />
    {living.length ? <Stack gap="sm">
      <SectionHeader title="いつも見るページ" count={living.length} />
      <Box border radius="md" gap="none">
        {living.map((item, index) => <Stack key={item.id} gap="none">
          {index > 0 ? <Separator /> : null}
          <LivingEntry item={item} />
        </Stack>)}
      </Box>
    </Stack> : null}
    {living.length && showIncoming ? <Separator /> : null}
    {showIncoming ? <Stack gap="sm">
      <SectionHeader title={view === 'past' ? '過去' : '届いたもの'} count={visible.length} />
      {visible.length
        ? visible.map((item) => <Entry key={item.id} item={item} />)
        : <Text size="sm" muted>{view === 'all' ? 'いま届いているものはありません' : 'この絞り込みに当てはまるものはありません'}</Text>}
    </Stack> : null}
    {!visible.length && !living.length ? <Text muted>No items</Text> : null}
  </Stack>
}
