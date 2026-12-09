// Tab and history state. Pure functions that always return new objects.

export type Tab = {
  id: string
  /** The folder shown. null for a new tab with nothing open yet. */
  path: string | null
  /** The folders visited and the current position in them. */
  history: string[]
  index: number
  /** The pinned folder, or null when not pinned. Other screens show the tab at this folder. */
  pin: string | null
}

/** How a pin is saved. Every Worker Explorer shows it as the same tab. */
export type Pin = { id: string; path: string }

export type TabsState = { tabs: Tab[]; activeId: string }

/** Version of the saved format. Bump it when the shape changes. */
export const STATE_VERSION = 1
export const MAX_HISTORY = 100

let counter = 0
export const newTabId = (): string => `t${Date.now().toString(36)}${(counter++).toString(36)}`

export function makeTab(path: string | null, id: string = newTabId()): Tab {
  return { id, path, history: path === null ? [] : [path], index: path === null ? -1 : 0, pin: null }
}

export function initialState(path: string | null): TabsState {
  const tab = makeTab(path)
  return { tabs: [tab], activeId: tab.id }
}

export const activeTab = (s: TabsState): Tab => s.tabs.find((t) => t.id === s.activeId) ?? s.tabs[0]

const replaceTab = (s: TabsState, tab: Tab): TabsState => ({
  ...s,
  tabs: s.tabs.map((t) => (t.id === tab.id ? tab : t))
})

/** Moves to a new folder and drops forward history. Does nothing for the same folder. */
export function navigate(s: TabsState, tabId: string, path: string): TabsState {
  const tab = s.tabs.find((t) => t.id === tabId)
  if (tab === undefined || tab.path === path) return s
  const kept = tab.history.slice(0, tab.index + 1)
  const history = [...kept, path].slice(-MAX_HISTORY)
  return replaceTab(s, { ...tab, path, history, index: history.length - 1 })
}

export const canGoBack = (t: Tab): boolean => t.index > 0
export const canGoForward = (t: Tab): boolean => t.index >= 0 && t.index < t.history.length - 1

export function goBy(s: TabsState, tabId: string, delta: -1 | 1): TabsState {
  const tab = s.tabs.find((t) => t.id === tabId)
  if (tab === undefined) return s
  const index = tab.index + delta
  if (index < 0 || index >= tab.history.length) return s
  return replaceTab(s, { ...tab, index, path: tab.history[index] })
}

/** Adds and selects a new tab right of afterId (or at the end). */
export function addTab(s: TabsState, path: string | null, afterId?: string): TabsState {
  const tab = makeTab(path)
  const at = afterId === undefined ? -1 : s.tabs.findIndex((t) => t.id === afterId)
  const tabs = at < 0 ? [...s.tabs, tab] : [...s.tabs.slice(0, at + 1), tab, ...s.tabs.slice(at + 1)]
  return { tabs, activeId: tab.id }
}

/** Closes a tab. The last tab is replaced with an empty new tab instead. */
export function closeTab(s: TabsState, tabId: string): TabsState {
  const at = s.tabs.findIndex((t) => t.id === tabId)
  if (at < 0) return s
  if (s.tabs.length === 1) return initialState(null)
  const tabs = s.tabs.filter((t) => t.id !== tabId)
  const activeId = s.activeId === tabId ? tabs[Math.min(at, tabs.length - 1)].id : s.activeId
  return { tabs, activeId }
}

export function selectTab(s: TabsState, tabId: string): TabsState {
  return s.tabs.some((t) => t.id === tabId) ? { ...s, activeId: tabId } : s
}

/** Gathers pinned tabs on the left (keeping the order within each group). */
const pinnedFirst = (tabs: Tab[]): Tab[] => [...tabs.filter((t) => t.pin !== null), ...tabs.filter((t) => t.pin === null)]

/** Moves the tab at from to the position of to (drag to reorder). Pinned and normal groups stay apart. */
export function moveTab(s: TabsState, fromId: string, toId: string): TabsState {
  const from = s.tabs.findIndex((t) => t.id === fromId)
  const to = s.tabs.findIndex((t) => t.id === toId)
  if (from < 0 || to < 0 || from === to) return s
  const tabs = [...s.tabs]
  const [moved] = tabs.splice(from, 1)
  tabs.splice(to, 0, moved)
  return { ...s, tabs: pinnedFirst(tabs) }
}

export const pinsOf = (s: TabsState): Pin[] =>
  s.tabs.flatMap((t) => (t.pin === null ? [] : [{ id: t.id, path: t.pin }]))

/**
 * Matches the saved pins (including changes made on other screens).
 * Missing pinned tabs are added and unpinned ones become normal tabs. Pinned tabs follow the saved order.
 */
export function syncPins(s: TabsState, pins: readonly Pin[]): TabsState {
  const byId = new Map(pins.map((p) => [p.id, p.path]))
  const tabs = s.tabs.map((t) => ({ ...t, pin: byId.get(t.id) ?? null }))
  const pinned = pins.map((p) => tabs.find((t) => t.id === p.id) ?? { ...makeTab(p.path, p.id), pin: p.path })
  const next = [...pinned, ...tabs.filter((t) => t.pin === null)]
  const same = next.length === s.tabs.length && next.every((t, i) => t.id === s.tabs[i].id && t.pin === s.tabs[i].pin)
  return same ? s : { ...s, tabs: next }
}

/** Validates the saved value as a list of pins. Any malformed item makes the whole result null. */
export function parsePins(value: unknown): Pin[] | null {
  if (value === null || value === undefined) return []
  if (!Array.isArray(value)) return null
  const pins: Pin[] = []
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) return null
    const { id, path } = raw as Partial<Pin>
    if (typeof id !== 'string' || typeof path !== 'string' || path === '') return null
    if (!pins.some((p) => p.id === id)) pins.push({ id, path })
  }
  return pins
}

/** The last name in a folder path. A drive root returns "C:". */
export function folderName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '')
  if (trimmed === '') return path
  const parts = trimmed.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

type Saved = { version: number; tabs: { id: string; history: string[]; index: number }[]; activeId: string }

export function serialize(s: TabsState): Saved {
  return {
    version: STATE_VERSION,
    tabs: s.tabs.map((t) => ({ id: t.id, history: t.history, index: t.index })),
    activeId: s.activeId
  }
}

/** Validates and restores the saved value. null if malformed (the caller starts fresh). */
export function deserialize(value: unknown): TabsState | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Partial<Saved>
  if (v.version !== STATE_VERSION || !Array.isArray(v.tabs) || typeof v.activeId !== 'string') return null
  const tabs: Tab[] = []
  for (const raw of v.tabs) {
    if (typeof raw !== 'object' || raw === null) return null
    const { id, history, index } = raw as Saved['tabs'][number]
    if (typeof id !== 'string' || !Array.isArray(history) || !history.every((h) => typeof h === 'string')) return null
    if (!Number.isInteger(index) || index < -1 || index >= history.length) return null
    if (history.length > 0 && index < 0) return null
    tabs.push({ id, history, index, path: index < 0 ? null : history[index], pin: null })
  }
  if (tabs.length === 0) return null
  const activeId = tabs.some((t) => t.id === v.activeId) ? v.activeId : tabs[0].id
  return { tabs, activeId }
}
