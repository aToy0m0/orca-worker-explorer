// Actions called from the UI. They update the state with the worker's results.
// Expected failures show their reason in the status line, and so do failures to reach the worker.
import type { AppId, AppInfo } from '../apps'
import type { MessageKey, MessageParams } from '../i18n'
import type { DirEntry, EntryKind, FsFailure, ListResult } from '../protocol'
import { CHUNK_BYTES, readDropped, toBase64, type DroppedItem } from './drop'
import { t, tm } from './i18n'
import { getState, setState, type Theme } from './state'
import {
  activeTab, addTab, closeTab, goBy, moveTab, navigate, parsePins, pinsOf, selectTab, syncPins, type Pin
} from './tabs'
import { parentDir, relativePath, type Listing, type RequestFailure } from './tree'

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const failureText = (f: FsFailure | RequestFailure) => (f.path ? `${tm(f.msg)}: ${f.path}` : tm(f.msg))

export function showStatus(text: string, tone: 'info' | 'error' = 'error'): void {
  setState({ status: { text, tone } })
}

const say = (key: MessageKey, params?: MessageParams) => showStatus(t(key, params), 'info')

/** A request to the worker. Failing to reach it returns the same shape as an expected failure. */
async function call<T extends { ok: boolean }>(run: () => Promise<T>, target = ''): Promise<T | RequestFailure> {
  try {
    return await run()
  } catch (e) {
    return { ok: false, code: 'request_failed', msg: { key: 'workerUnreachable', params: { detail: errorText(e) } }, path: target }
  }
}

const tabId = () => getState().tabs.activeId
const currentPath = () => activeTab(getState().tabs).path

// ---- Loading and navigation ----

export async function load(path: string, force = false): Promise<Listing> {
  const known = getState().listings[path]
  if (!force && known !== undefined && known !== 'loading') return known
  if (known === undefined) setState((s) => ({ listings: { ...s.listings, [path]: 'loading' } }))
  const result: Listing = await call(() => orca.plugin.request('fs.list', { path }), path)
  setState((s) => ({ listings: { ...s.listings, [path]: result } }))
  return result
}

/** Reloads the current folder and its expanded subfolders. */
export function refresh(): void {
  const path = currentPath()
  if (path === null) return
  void load(path, true)
  for (const p of getState().expanded[tabId()] ?? []) void load(p, true)
}

function openListing(result: ListResult & { ok: true }, targetTab: string, select?: string): void {
  setState((s) => ({
    listings: { ...s.listings, [result.path]: result },
    tabs: selectTab(navigate(s.tabs, targetTab, result.path), targetTab),
    selected: select ? { ...s.selected, [targetTab]: select } : s.selected,
    addressDraft: null,
    editing: null,
    status: null
  }))
  for (const p of getState().expanded[targetTab] ?? []) void load(p)
}

/**
 * Goes to a path. For a file, opens its parent folder and selects the file.
 * If it cannot be read, stays put and shows the reason.
 */
export async function goTo(input: string, options: { newTab?: boolean } = {}): Promise<boolean> {
  let result = await call(() => orca.plugin.request('fs.list', { path: input }), input)
  let select: string | undefined
  if (!result.ok && result.code === 'not_directory') {
    select = result.path
    result = await call(() => orca.plugin.request('fs.list', { path: parentDir(result.path) }), input)
  }
  if (!result.ok) {
    showStatus(failureText(result))
    return false
  }
  let target = tabId()
  if (options.newTab) {
    setState((s) => ({ tabs: addTab(s.tabs, null, s.tabs.activeId) }))
    target = tabId()
  }
  openListing(result, target, select)
  return true
}

export function step(delta: -1 | 1): void {
  setState((s) => ({ tabs: goBy(s.tabs, s.tabs.activeId, delta), addressDraft: null }))
  const path = currentPath()
  if (path !== null) void load(path)
}

export function goUp(): void {
  const path = currentPath()
  const listing = path === null ? undefined : getState().listings[path]
  if (listing !== undefined && listing !== 'loading' && listing.ok && listing.parent !== null) {
    void goTo(listing.parent).then((ok) => ok && path !== null && select(path))
  }
}

export function toggleFolder(path: string, open?: boolean): void {
  const id = tabId()
  const current = getState().expanded[id] ?? []
  const isOpen = current.includes(path)
  const next = open ?? !isOpen
  if (next === isOpen) return
  setState((s) => ({ expanded: { ...s.expanded, [id]: next ? [...current, path] : current.filter((p) => p !== path) } }))
  if (next) void load(path)
}

export function select(path: string | null): void {
  setState((s) => {
    const { [s.tabs.activeId]: _, ...rest } = s.selected
    return { selected: path === null ? rest : { ...s.selected, [s.tabs.activeId]: path } }
  })
}

// ---- Tabs ----

export function newTab(): void {
  setState((s) => ({ tabs: addTab(s.tabs, null, s.tabs.activeId), addressDraft: '', editing: null }))
}

export function closeTabById(id: string): void {
  const wasPinned = getState().tabs.tabs.some((tab) => tab.id === id && tab.pin !== null)
  setState((s) => {
    const { [id]: _e, ...expanded } = s.expanded
    const { [id]: _s, ...selected } = s.selected
    return { tabs: closeTab(s.tabs, id), expanded, selected, addressDraft: null, editing: null }
  })
  if (wasPinned) void changePins((pins) => pins.filter((p) => p.id !== id))
  const path = currentPath()
  if (path !== null) void load(path)
}

export function activate(id: string): void {
  if (id === tabId()) return
  setState((s) => ({ tabs: selectTab(s.tabs, id), addressDraft: null, editing: null }))
  const path = currentPath()
  if (path !== null) void load(path)
  for (const p of getState().expanded[id] ?? []) void load(p)
}

export function reorderTabs(fromId: string, toId: string): void {
  setState((s) => ({ tabs: moveTab(s.tabs, fromId, toId) }))
  if (getState().tabs.tabs.some((tab) => tab.id === fromId && tab.pin !== null)) {
    // Save the pinned order too. Pins known only to other screens go last.
    const order = pinsOf(getState().tabs).map((p) => p.id)
    const rank = (p: Pin) => (order.includes(p.id) ? order.indexOf(p.id) : order.length)
    void changePins((pins) => [...pins].sort((a, b) => rank(a) - rank(b)))
  }
}

export function setAddressDraft(value: string | null): void {
  setState({ addressDraft: value })
}

export function setTheme(theme: Theme): void {
  setState({ theme })
}

// ---- Pins ----
// Pins appear in every Worker Explorer, so they are saved under their own key, apart from the tabs.
// Changes re-read the saved value before writing, so changes made on other screens are kept.

const KEY_PINS = 'pins'

async function readPins(): Promise<Pin[] | null> {
  const pins = parsePins(await orca.storage.get(KEY_PINS))
  if (pins === null) showStatus(t('pinsUnreadable'))
  return pins
}

/** Reads the saved pins and applies them to this panel's tabs. */
export async function refreshPins(): Promise<void> {
  try {
    const pins = await readPins()
    if (pins !== null) setState((s) => ({ tabs: syncPins(s.tabs, pins) }))
  } catch (e) {
    showStatus(t('saveFailed', { detail: errorText(e) }))
  }
}

async function changePins(edit: (pins: Pin[]) => Pin[]): Promise<void> {
  try {
    const stored = await readPins()
    if (stored === null) return
    const next = edit(stored)
    await orca.storage.set(KEY_PINS, next)
    setState((s) => ({ tabs: syncPins(s.tabs, next) }))
  } catch (e) {
    showStatus(t('saveFailed', { detail: errorText(e) }))
  }
}

/** Pins or unpins a tab. A tab with no folder open cannot be pinned. */
export function togglePin(id: string): void {
  const tab = getState().tabs.tabs.find((x) => x.id === id)
  if (tab === undefined) return
  if (tab.pin !== null) return void changePins((pins) => pins.filter((p) => p.id !== id))
  const path = tab.path
  if (path !== null) void changePins((pins) => [...pins.filter((p) => p.id !== id), { id, path }])
}

// ---- OS integration ----

/** Opens the folder chosen in the OS folder dialog. */
export async function pickFolder(options: { newTab?: boolean } = {}): Promise<void> {
  const result = await call(() =>
    orca.plugin.request('fs.pickFolder', { initial: currentPath(), title: t('pickerTitle') }, { timeoutMs: 120000 }))
  if (!result.ok) return showStatus(failureText(result))
  if (result.path !== null) await goTo(result.path, options)
}

async function action(run: () => Promise<{ ok: true } | FsFailure>, target: string): Promise<boolean> {
  const result = await call(run, target)
  if (!result.ok) showStatus(failureText(result))
  return result.ok
}

export const openWithApp = (path: string) => action(() => orca.plugin.request('fs.openDefault', { path }), path)

let apps: readonly AppInfo[] = []
/** Apps shown under "Open With", looked up once at start. */
export const knownApps = () => apps

export async function loadApps(): Promise<void> {
  try {
    apps = (await orca.plugin.request('fs.apps')).apps
  } catch (e) {
    showStatus(t('workerUnreachable', { detail: errorText(e) }))
  }
}

export const openWith = (path: string, app: AppId) => action(() => orca.plugin.request('fs.openWith', { path, app }), path)
export const reveal = (path: string) => action(() => orca.plugin.request('fs.reveal', { path }), path)
export const openInOrca = (path: string) => action(() => orca.plugin.request('orca.openInWorkspace', { path }), path)

export async function copyPath(path: string): Promise<void> {
  if (await action(() => orca.plugin.request('fs.copyText', { text: path }), path)) say('pathCopied', { path })
}

export async function copyRelativePath(path: string): Promise<void> {
  const root = currentPath()
  const rel = root === null ? null : relativePath(root, path)
  if (rel === null) return showStatus(t('noRelativePath'))
  if (await action(() => orca.plugin.request('fs.copyText', { text: rel }), path)) say('relativePathCopied', { path: rel })
}

/** Opens a file in its app, and a folder in this tab (or a new one). */
export function openEntry(entry: DirEntry, options: { newTab?: boolean } = {}): void {
  if (entry.kind === 'folder') void goTo(entry.path, options)
  else void openWithApp(entry.path)
}

/** Items from another app were dropped on the tab row. Their path is unknown, so explain why and open the folder dialog. */
export function explainExternalOpen(names: readonly string[]): void {
  showStatus(t('dropOpenUnavailable', { name: names.join(', ') }))
  void pickFolder({ newTab: true })
}

// ---- Create, rename, duplicate, delete ----

/** After a change, reloads the parent folder and selects the resulting item. */
async function afterChange(parent: string, selectPath: string | null): Promise<void> {
  await load(parent, true)
  if (selectPath !== null) select(selectPath)
}

export function startCreate(parent: string, type: 'file' | 'folder'): void {
  if (parent !== currentPath()) toggleFolder(parent, true)
  setState({ editing: { kind: 'create', parent, type, value: '' } })
}

export function startRename(entry: DirEntry): void {
  setState({ editing: { kind: 'rename', path: entry.path, value: entry.name } })
}

export function updateEditing(value: string): void {
  setState((s) => (s.editing === null ? {} : { editing: { ...s.editing, value } }))
}

export function cancelEditing(): void {
  setState({ editing: null })
}

export async function commitEditing(): Promise<void> {
  const editing = getState().editing
  if (editing === null) return
  const name = editing.value.trim()
  if (editing.kind === 'create') {
    if (name === '') return cancelEditing()
    const request = editing.type === 'file' ? 'fs.createFile' : 'fs.createFolder'
    const result = await call(() => orca.plugin.request(request, { parent: editing.parent, name }), editing.parent)
    if (!result.ok) return showStatus(failureText(result))
    setState({ editing: null, status: null })
    return afterChange(editing.parent, result.path)
  }
  const oldName = editing.path.split(/[\\/]/).pop()
  if (name === '' || name === oldName) return cancelEditing()
  const result = await call(() => orca.plugin.request('fs.rename', { path: editing.path, name }), editing.path)
  if (!result.ok) return showStatus(failureText(result))
  // Drop the expanded state inside a renamed folder.
  setState((s) => ({
    editing: null,
    status: null,
    expanded: Object.fromEntries(
      Object.entries(s.expanded).map(([id, list]) => [id, list.filter((p) => p !== editing.path && !p.startsWith(editing.path + '\\') && !p.startsWith(editing.path + '/'))])
    )
  }))
  return afterChange(parentDir(editing.path), result.path)
}

export async function duplicate(path: string): Promise<void> {
  const result = await call(() => orca.plugin.request('fs.duplicate', { path, copyWord: t('copyWord') }), path)
  if (!result.ok) return showStatus(failureText(result))
  await afterChange(parentDir(path), result.path)
}

export function askTrash(entry: DirEntry): void {
  setState({ confirmTrash: entry })
}

export function cancelTrash(): void {
  setState({ confirmTrash: null })
}

export async function confirmTrash(): Promise<void> {
  const entry = getState().confirmTrash
  if (entry === null) return
  setState({ confirmTrash: null })
  if (!(await action(() => orca.plugin.request('fs.trash', { path: entry.path }), entry.path))) return
  await afterChange(parentDir(entry.path), null)
  say('trashed', { name: entry.name })
}

// ---- Copying dropped items ----

type Failed = FsFailure | RequestFailure

const put = async (root: string, rel: string, kind: EntryKind, data: string): Promise<Failed | null> => {
  const r = await call(() => orca.plugin.request('fs.importPut', { root, rel, kind, data }), root)
  return r.ok ? null : r
}

/** Reads a file in chunks and appends each chunk to the copy. */
async function putFile(root: string, rel: string, file: File): Promise<Failed | null> {
  if (file.size === 0) return rel === '' ? null : put(root, rel, 'file', '')
  for (let at = 0; at < file.size; at += CHUNK_BYTES) {
    const bytes = new Uint8Array(await file.slice(at, at + CHUNK_BYTES).arrayBuffer())
    const failed = await put(root, rel, 'file', toBase64(bytes))
    if (failed) return failed
  }
  return null
}

/** Copies one item, reporting progress through onStep. */
async function copyItem(item: DroppedItem, dest: string, onStep: (name: string) => void): Promise<{ path: string } | Failed> {
  onStep(item.name)
  const start = await call(() =>
    orca.plugin.request('fs.importStart', { parent: dest, name: item.name, kind: item.kind, copyWord: t('copyWord') }), dest)
  if (!start.ok) return start
  const failed = item.file === null ? null : await putFile(start.path, '', item.file)
  if (failed) return failed
  for (const child of item.children) {
    onStep(child.rel)
    const r = child.kind === 'folder' ? await put(start.path, child.rel, 'folder', '') : await putFile(start.path, child.rel, child.file)
    if (r) return r
  }
  return { path: start.path }
}

/** Copies items dropped from another app into dest. Taken names get "- Copy"; nothing is overwritten. */
export async function copyDropped(entries: readonly FileSystemEntry[], dest: string): Promise<void> {
  const names = entries.map((e) => e.name).join(', ')
  let items: DroppedItem[]
  try {
    items = await Promise.all(entries.map(readDropped))
  } catch (e) {
    return showStatus(t('readFailed', { name: names, detail: errorText(e) }))
  }
  const total = items.reduce((n, item) => n + 1 + item.children.length, 0)
  let done = 0
  let last: string | null = null
  const onStep = (name: string) => say('copying', { done: ++done, total, name })
  try {
    for (const item of items) {
      const r = await copyItem(item, dest, onStep)
      if ('ok' in r) {
        await afterChange(dest, last)
        return showStatus(failureText(r))
      }
      last = r.path
    }
  } catch (e) {
    await afterChange(dest, last)
    return showStatus(t('readFailed', { name: names, detail: errorText(e) }))
  }
  await afterChange(dest, last)
  say('copied', { count: items.length, folder: dest })
}
