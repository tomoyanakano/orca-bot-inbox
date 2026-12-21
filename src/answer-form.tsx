import { atom, Button, Callout, Heading, plugin, RadioGroup, read, set, Stack, Text, Textarea } from 'orca'
import type { Answer, AnswerStatus, Item } from './protocol'

const drafts = atom<Record<string, Answer>>({})
const sending = atom(false)
const failure = atom('')

// Older entries stored { ask, options: [string] }; those are shown as-is elsewhere, not answered here.
export const answerable = (item: Item) => !!item.questions?.length && item.questions.every((q) => typeof q?.text === 'string' && Array.isArray(q.options) && q.options.every((o) => typeof o === 'object' && o !== null))

const empty: Answer = { choices: {}, notes: {}, note: '' }
const draftOf = (item: Item) => read(drafts)[item.id] ?? item.answer ?? empty
const edit = (item: Item, change: (answer: Answer) => Answer) => set(drafts, { ...read(drafts), [item.id]: change(draftOf(item)) })

async function send(item: Item, refresh: () => Promise<void>) {
  if (read(sending)) return
  set(sending, true)
  set(failure, '')
  try {
    await plugin.request('inbox.answer', { id: item.id, answer: draftOf(item) })
    const { [item.id]: _sent, ...rest } = read(drafts)
    set(drafts, rest)
    await refresh()
  } catch (error) { set(failure, String(error)) }
  finally { set(sending, false) }
}

export function deliveryText(item: Item, status: AnswerStatus): { tone: 'success' | 'warning'; text: string } | null {
  if (!status.answeredAt) return null
  if (status.delivery?.ok) return { tone: 'success', text: `送りました。項目 #${item.item} の bot に届いています。直して送り直すこともできます。` }
  if (status.delivery) return { tone: 'warning', text: `答えは保存しましたが、bot に届けられませんでした: ${status.delivery.error} もう一度「答えを送る」を押すと送り直します。` }
  return { tone: 'warning', text: '答えは保存しました。項目番号がないため bot には届きません。' }
}

export function AnswerForm({ item, refresh }: { item: Item; refresh: () => Promise<void> }) {
  const answer = draftOf(item)
  const delivered = deliveryText(item, item)
  return <Stack gap="md">
    <Heading level={3}>決めてほしいこと</Heading>
    {item.questions!.map((question, index) => <Stack key={question.id} gap="xs">
      <RadioGroup
        label={`問い ${index + 1}. ${question.text}`}
        value={answer.choices[question.id] ?? ''}
        options={question.options.map((option) => ({ value: option.id, label: `${option.id}: ${option.label}${option.recommended ? '（おすすめ）' : ''}`, description: option.description }))}
        onChange={(value) => edit(item, (a) => ({ ...a, choices: { ...a.choices, [question.id]: value } }))}
      />
      {question.reason ? <Text size="sm" muted>{'理由: ' + question.reason}</Text> : null}
      <Textarea label="質問・備考" rows={2} value={answer.notes[question.id] ?? ''} onChange={(value) => edit(item, (a) => ({ ...a, notes: { ...a.notes, [question.id]: value } }))} />
    </Stack>)}
    <Textarea label="全体の質問・備考" rows={3} value={answer.note ?? ''} onChange={(value) => edit(item, (a) => ({ ...a, note: value }))} />
    <Button tone="accent" disabled={read(sending)} onPress={() => send(item, refresh)}>答えを送る</Button>
    {read(failure) ? <Callout tone="danger">{'送れませんでした: ' + read(failure)}</Callout> : null}
    {delivered ? <Callout tone={delivered.tone}>{delivered.text}</Callout> : null}
  </Stack>
}
