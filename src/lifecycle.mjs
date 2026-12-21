const HOUR = 3600_000, DAY = 24 * HOUR
const time = (value) => typeof value === 'string' ? Date.parse(value) : NaN

// automations: the result of `orca automations list`, or undefined when it could not be read.
export function staleReason(item, automations, now = Date.now()) {
  if (item.kind !== 'living' || item.status === 'done') return undefined
  const updated = time(item.updatedAt ?? item.createdAt)
  if (!item.automation) {
    return item.staleAfterHours && now - updated > item.staleAfterHours * HOUR ? `${item.staleAfterHours} 時間以上更新されていません` : undefined
  }
  if (!automations) return undefined
  const automation = automations.find((entry) => entry.id === item.automation)
  if (!automation) return '更新元の automation が見つかりません'
  if (automation.enabled === false) return '更新元の automation が止まっています'
  if (automation.lastRunAt > updated && now - automation.lastRunAt > HOUR) return '最後の実行で更新されていません'
  if (automation.nextRunAt && now - automation.nextRunAt > 2 * HOUR) return '予定の時刻をすぎても実行されていません'
  return undefined
}

// Past entries leave the default list; the files stay and the 過去 filter shows them.
export function isPast(item, now = Date.now()) {
  if (item.status === 'done') return true
  if (item.kind === 'living') return false
  const delivered = item.delivery ? item.delivery.ok : !item.item
  if (item.answeredAt) return delivered && now - time(item.answeredAt) > DAY
  if (Array.isArray(item.questions) && item.questions.length) return !item.read && now - time(item.createdAt) > 14 * DAY
  if (item.read) return now - time(item.readAt ?? item.createdAt) > 3 * DAY
  return now - time(item.createdAt) > 14 * DAY
}
