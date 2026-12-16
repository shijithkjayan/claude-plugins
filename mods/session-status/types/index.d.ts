export type SessionRow = {
  id: string
  title: string
  label?: string
  repo?: string
  branch?: string
  state: string
  isLive: boolean
  lastActivityAt: string
  prNumber?: number
  prState?: string
  summary?: string
  archiveHint?: string
}

export type HiddenSession = { id: string; title: string }

export type Snapshot = {
  rows: SessionRow[]
  hidden?: HiddenSession[]
  fetchedAt: number
  roast?: string
  error?: string
}

declare module 'claude-code' {
  interface PluginState {
    'session-status': { snapshot: Shaped<Snapshot>; expanded: string[] }
  }
}
