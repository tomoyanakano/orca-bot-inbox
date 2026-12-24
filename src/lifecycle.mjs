import { answerable } from './questions.mjs'

const HOUR = 3600_000, DAY = 24 * HOUR
const time = (value) => typeof value === 'string' ? Date.parse(value) : NaN

// automations: the result of `orca automations list`, or undefined when it could not be read.
export function staleReason(item, automations, t, now = Date.now()) {
  if (item.kind !== 'living' || item.status === 'done') return undefined
  const updated = time(item.updatedAt ?? item.createdAt)
  if (!item.automation) {
    return item.staleAfterHours && now - updated > item.staleAfterHours * HOUR ? t('staleHours', { hours: item.staleAfterHours }) : undefined
  }
  if (!automations) return undefined
  const automation = automations.find((entry) => entry.id === item.automation)
  if (!automation) return t('staleMissing')
  if (automation.enabled === false) return t('staleDisabled')
  if (automation.lastRunAt > updated && now - automation.lastRunAt > HOUR) return t('staleNotUpdated')
  if (automation.nextRunAt && now - automation.nextRunAt > 2 * HOUR) return t('staleNotRun')
  return undefined
}

// Past entries leave the default list; the files stay and the Past filter shows them.
export function isPast(item, now = Date.now()) {
  if (item.status === 'done') return true
  if (item.kind === 'living') return false
  const delivered = item.delivery ? item.delivery.ok : !item.item
  const created = time(item.updatedAt ?? item.createdAt)
  if (item.answeredAt) return delivered && now - Math.max(time(item.answeredAt), created) > DAY
  if (answerable(item.questions)) return false
  // Reading a page that already went past by age must not bring it back.
  if (item.read) { const readAt = time(item.readAt ?? item.updatedAt ?? item.createdAt); return now - readAt > 3 * DAY || readAt - created > 14 * DAY }
  return now - created > 14 * DAY
}
