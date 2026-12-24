import type { Language } from './messages.mjs'

export type Option = { id: string; label: string; description?: string; recommended?: boolean }
export type Question = { id: string; text: string; options: Option[]; reason?: string }
export type Answer = { choices: Record<string, string>; notes: Record<string, string>; note?: string }
export type Delivery = { ok: boolean; at: string; error?: string; answerId?: string }
export type AnswerStatus = { answer?: Answer; answeredAt?: string; delivery?: Delivery }
export type Item = { id: string; bot: string; kind: string; title: string; summary?: string; createdAt: string; url?: string; htmlPath?: string; item?: number; status: string; read?: boolean; readAt?: string; questions?: Question[]; updatedAt?: string; version?: number; automation?: string; automationName?: string; staleAfterHours?: number; stale?: string; past?: boolean } & AnswerStatus
declare module 'orca' {
  interface PluginRequests {
    'inbox.list': { output: { items: Item[]; errors: string[]; language: Language } }
    'inbox.change': { input: { id: string; read?: boolean; status?: string; }; output: { item: Item } }
    'inbox.open': { input: { id: string }; output: Record<string, never> }
  }
  interface PluginPanelEvents { 'inbox.changed': Record<string, never> }
}
