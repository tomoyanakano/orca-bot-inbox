export type Item = { id: string; bot: string; kind: string; title: string; summary?: string; createdAt: string; url?: string; htmlPath?: string; item?: number; status: string; read?: boolean; }
declare module 'orca' {
  interface PluginRequests {
    'inbox.list': { output: { items: Item[]; errors: string[] } }
    'inbox.change': { input: { id: string; read?: boolean; status?: string; }; output: { item: Item } }
    'inbox.open': { input: { id: string }; output: Record<string, never> }
  }
  interface PluginPanelEvents { 'inbox.changed': Record<string, never> }
}
