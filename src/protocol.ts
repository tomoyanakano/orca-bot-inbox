export type Question = { ask: string; options: string[]; recommended?: string }
export type Item = { id: string; bot: string; kind: string; title: string; createdAt: string; url?: string; htmlPath?: string; item?: number; questions?: Question[]; status: string; read?: boolean; answers?: Record<string, string>; delivery?: string }
declare module 'orca' {
  interface PluginRequests {
    'inbox.list': { output: { items: Item[]; errors: string[] } }
    'inbox.change': { input: { id: string; read?: boolean; status?: string; index?: number; answer?: string }; output: { item: Item } }
    'inbox.open': { input: { id: string }; output: Record<string, never> }
    'inbox.send': { input: { id: string }; output: { item: Item } }
  }
  interface PluginPanelEvents { 'inbox.changed': Record<string, never> }
}
