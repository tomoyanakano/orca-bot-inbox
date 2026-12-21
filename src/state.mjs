import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)
export const entryPath = (dir, id) => {
  if (!validId(id)) throw new Error('Invalid item ID')
  return path.join(dir, `${id}.json`)
}
export const statePath = (dir) => path.join(dir, '.state')

export async function load(dir, id) {
  const item = JSON.parse(await fs.readFile(entryPath(dir, id), 'utf8'))
  if (item.id !== id) throw new Error('ID does not match filename')
  const stateDir = statePath(dir)
  const files = await fs.readdir(stateDir).catch((error) => error.code === 'ENOENT' ? [] : Promise.reject(error))
  for (const name of files.filter((name) => name.startsWith(`${id}.`) && name.endsWith('.json')).sort()) {
    const event = JSON.parse(await fs.readFile(path.join(stateDir, name), 'utf8'))
    if (event.read !== undefined) { item.read = event.read; delete item.readAt; if (event.read && event.readAt) item.readAt = event.readAt }
    if (event.status !== undefined) item.status = event.status
    if (event.answer !== undefined) { item.answer = event.answer; item.answeredAt = event.answeredAt; item.answerId = event.answerId; delete item.delivery }
    if (event.delivery !== undefined && event.delivery.answerId === item.answerId) item.delivery = event.delivery
    if (event.content !== undefined) Object.assign(item, event.content, { version: (item.version ?? 1) + 1 })
  }
  return item
}

export async function append(dir, id, event) {
  const stateDir = statePath(dir)
  await fs.mkdir(stateDir, { recursive: true })
  const name = `${id}.${String(Date.now()).padStart(16, '0')}.${randomUUID()}`
  const temp = path.join(stateDir, `${name}.tmp`)
  await fs.writeFile(temp, JSON.stringify(event) + '\n', { flag: 'wx' })
  await fs.rename(temp, path.join(stateDir, `${name}.json`))
}
