// Worker Explorer panel startup, persistence and keyboard handling.
import * as act from './actions'
import { errorText } from './actions'
import { t } from './i18n'
import { hideMenu, isMenuOpen } from './menus'
import { getState, setState, subscribe, type Theme } from './state'
import { css } from './styles'
import { activeTab, deserialize, initialState, serialize } from './tabs'
import { address, render, root, tree, visibleEntries } from './view'

const KEY_TABS = 'tabs'
const KEY_EXPANDED = 'expanded'
const KEY_THEME = 'theme'

function persist(key: string, value: Parameters<typeof orca.storage.set>[1]): void {
  orca.storage.set(key, value).catch((e: unknown) => act.showStatus(t('saveFailed', { detail: errorText(e) })))
}

function parseExpanded(value: unknown, tabIds: readonly string[]): Record<string, string[]> {
  if (typeof value !== 'object' || value === null) return {}
  const out: Record<string, string[]> = {}
  for (const [id, list] of Object.entries(value)) {
    if (tabIds.includes(id) && Array.isArray(list) && list.every((p) => typeof p === 'string')) out[id] = list
  }
  return out
}

const isTheme = (v: unknown): v is Theme => v === 'orca' || v === 'light' || v === 'dark'

// ---- Keyboard ----

function moveSelection(delta: number): void {
  const items = visibleEntries()
  if (items.length === 0) return
  const sel = getState().selected[getState().tabs.activeId]
  const at = items.findIndex((x) => x.entry.path === sel)
  const next = at < 0 ? (delta > 0 ? 0 : items.length - 1) : Math.max(0, Math.min(items.length - 1, at + delta))
  act.select(items[next].entry.path)
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape' && isMenuOpen()) return hideMenu()
  const s = getState()
  if (s.editing !== null || s.confirmTrash !== null || document.activeElement === address) return
  const items = visibleEntries()
  const sel = s.selected[s.tabs.activeId]
  const current = items.find((x) => x.entry.path === sel)
  const k = e.key.toLowerCase()
  const cmd = e.ctrlKey || e.metaKey
  let run: (() => void) | undefined
  if (e.altKey && e.key === 'ArrowLeft') run = () => act.step(-1)
  else if (e.altKey && e.key === 'ArrowRight') run = () => act.step(1)
  else if (e.altKey && e.key === 'ArrowUp') run = act.goUp
  else if (cmd && e.altKey && e.shiftKey && k === 'c') run = () => current && act.copyRelativePath(current.entry.path)
  else if ((e.altKey && e.shiftKey && k === 'c') || (e.metaKey && e.altKey && k === 'c')) run = () => current && act.copyPath(current.entry.path)
  else if (cmd && k === 'l') run = () => address.focus()
  else if (cmd && k === 't') run = act.newTab
  else if (cmd && k === 'w') run = () => act.closeTabById(s.tabs.activeId)
  else if (cmd && k === 'o') run = () => void act.pickFolder()
  else if (e.key === 'ArrowDown') run = () => moveSelection(1)
  else if (e.key === 'ArrowUp') run = () => moveSelection(-1)
  else if (e.key === 'Home') run = () => moveSelection(-Infinity)
  else if (e.key === 'End') run = () => moveSelection(Infinity)
  else if (e.key === 'ArrowRight') run = () => current?.entry.kind === 'folder' && act.toggleFolder(current.entry.path, true)
  else if (e.key === 'ArrowLeft') run = () => current?.entry.kind === 'folder' && current.expanded && act.toggleFolder(current.entry.path, false)
  else if (e.key === 'Enter') run = () => current && act.openEntry(current.entry)
  else if (e.key === 'F2') run = () => current && act.startRename(current.entry)
  else if (e.key === 'Delete' || (e.metaKey && e.key === 'Backspace')) run = () => current && act.askTrash(current.entry)
  else if (e.key === 'Backspace') run = act.goUp
  else if (e.key === 'F5') run = act.refresh
  if (run === undefined) return
  e.preventDefault()
  run()
}

// ---- Startup ----

async function start(): Promise<void> {
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  document.body.append(root)
  document.addEventListener('keydown', onKey)
  document.addEventListener('mousedown', (e) => {
    if (isMenuOpen() && !(e.target as HTMLElement).closest('.menu')) hideMenu()
  })
  window.addEventListener('blur', hideMenu)
  // Things may have changed elsewhere, so reload the folders and pins (changed on other screens) when the panel comes back.
  const resync = () => {
    if (!getState().ready) return
    void act.refreshPins()
    if (getState().editing === null) act.refresh()
  }
  window.addEventListener('focus', resync)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && resync())

  subscribe((next, prev) => {
    render(next, prev)
    if (!next.ready) return
    if (next.tabs !== prev.tabs) persist(KEY_TABS, serialize(next.tabs))
    if (next.expanded !== prev.expanded) persist(KEY_EXPANDED, next.expanded as Record<string, string[]>)
    if (next.theme !== prev.theme) persist(KEY_THEME, next.theme)
  })
  render(getState())

  const [savedTabs, savedExpanded, savedTheme] = await Promise.all([
    orca.storage.get(KEY_TABS), orca.storage.get(KEY_EXPANDED), orca.storage.get(KEY_THEME)
  ])
  let tabs = deserialize(savedTabs)
  if (tabs === null) tabs = initialState((await orca.plugin.request('fs.home')).path)
  setState({
    ready: true,
    tabs,
    expanded: parseExpanded(savedExpanded, tabs.tabs.map((tab) => tab.id)),
    theme: isTheme(savedTheme) ? savedTheme : 'orca',
    addressDraft: activeTab(tabs).path === null ? '' : null
  })
  await act.refreshPins()
  void act.loadApps()
  const path = activeTab(tabs).path
  if (path !== null) {
    void act.load(path)
    for (const p of getState().expanded[tabs.activeId] ?? []) void act.load(p)
    tree.focus()
  }
}

start().catch((e: unknown) => {
  document.body.textContent = t('startFailed', { detail: errorText(e) })
})
