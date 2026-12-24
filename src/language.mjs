import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { isLanguage, languageOf } from './messages.mjs'

// On macOS, LANG and Intl do not follow the language chosen in System Settings.
function osLocale() {
  if (process.platform === 'darwin') {
    try { return execFileSync('/usr/bin/defaults', ['read', '-g', 'AppleLanguages'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch { /* not set: use Intl */ }
  }
  return Intl.DateTimeFormat().resolvedOptions().locale
}
let osLanguage
export const resolveLanguage = (setting) => isLanguage(setting) ? setting : (osLanguage ??= languageOf(osLocale()))

// The CLI cannot read Orca's plugin settings, so the worker keeps a copy of the choice in the inbox directory.
const copyPath = (dir) => path.join(dir, '.language')
const savedChoice = (dir) => fs.readFile(copyPath(dir), 'utf8').then((text) => text.trim(), () => 'auto')
export const cliLanguage = async (dir) => resolveLanguage(await savedChoice(dir))
export async function saveChoice(dir, setting) {
  const choice = isLanguage(setting) ? setting : 'auto'
  if (await savedChoice(dir) === choice) return
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(copyPath(dir), choice + '\n')
}
