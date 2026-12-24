import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

// Tests choose a language so that they pass on a computer in any language.
export async function inboxDir(language = 'ja') {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  await writeFile(path.join(dir, '.language'), language)
  return dir
}
export const settings = (dir, language = 'ja') => ({ get: async (key) => key === 'language' ? language : dir })
