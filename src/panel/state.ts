// The panel state. setState replaces it with a new object and notifies subscribers (rendering).
import type { DirEntry } from '../protocol'
import { initialState, type TabsState } from './tabs'
import type { Listing } from './tree'

export type Theme = 'orca' | 'light' | 'dark'

export type Editing =
  | { kind: 'rename'; path: string; value: string }
  | { kind: 'create'; parent: string; type: 'file' | 'folder'; value: string }
  | null

export type Status = { text: string; tone: 'info' | 'error' } | null

export type AppState = {
  ready: boolean
  tabs: TabsState
  /** Folder path -> load result. */
  listings: Readonly<Record<string, Listing>>
  /** Tab ID -> expanded folders. */
  expanded: Readonly<Record<string, readonly string[]>>
  /** Tab ID -> selected item. */
  selected: Readonly<Record<string, string>>
  /** Text being typed in the path bar. null shows the current folder. */
  addressDraft: string | null
  editing: Editing
  confirmTrash: DirEntry | null
  status: Status
  theme: Theme
}

let state: AppState = {
  ready: false,
  tabs: initialState(null),
  listings: {},
  expanded: {},
  selected: {},
  addressDraft: null,
  editing: null,
  confirmTrash: null,
  status: null,
  theme: 'orca'
}

const listeners = new Set<(next: AppState, prev: AppState) => void>()

export const getState = (): AppState => state

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)): void {
  const prev = state
  state = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }
  for (const fn of listeners) fn(state, prev)
}

export function subscribe(fn: (next: AppState, prev: AppState) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
