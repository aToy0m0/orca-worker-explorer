// Rendering. Rebuilds the DOM from the state and hands user actions to actions.
import type { DirEntry } from '../protocol'
import * as act from './actions'
import { h, iconButton } from './dom'
import { droppedEntries, INTERNAL_PATH, isExternalDrag, isInternalDrag } from './drop'
import { t, tm } from './i18n'
import { fileIcon, icons } from './icons'
import { renderConfirm, showEntryMenu, showFolderMenu, showSettingsMenu, showTabMenu } from './menus'
import { getState, type AppState } from './state'
import { activeTab, canGoBack, canGoForward, folderName } from './tabs'
import { visibleRows, type Row } from './tree'

export const root = h('div', { class: 'app' })
const header = h('div', { class: 'header' })
const tabrow = h('div', { class: 'tabrow' })
const tabs = h('div', { class: 'tabs' })
const toolbar = h('div', { class: 'toolbar' })
export const tree = h('div', { class: 'tree', attrs: { tabindex: '0' } })
const status = h('div', { class: 'status' })

const back = iconButton('ghost', icons.back, t('back'), () => act.step(-1))
const forward = iconButton('ghost', icons.forward, t('forward'), () => act.step(1))
const up = iconButton('ghost', icons.up, t('up'), act.goUp)
const reload = iconButton('ghost', icons.refresh, t('refresh'), act.refresh)
export const address = h('input', {
  class: 'address',
  attrs: { spellcheck: 'false', 'aria-label': t('pathLabel'), placeholder: t('pathPlaceholder') }
})
const browse = iconButton('ghost', icons.browse, t('chooseFolder'), () => void act.pickFolder())
const gear = iconButton('ghost', icons.settings, t('settings'), () => showSettingsMenu(gear))

toolbar.append(back, forward, up, reload, address, browse)
tabrow.append(tabs, iconButton('ghost', icons.plus, t('newTab'), act.newTab), h('span', { class: 'spacer' }), gear)
header.append(tabrow, toolbar)
root.append(header, tree, status)

address.addEventListener('input', () => act.setAddressDraft(address.value))
address.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Enter') void act.goTo(address.value)
  if (e.key === 'Escape') {
    act.setAddressDraft(null)
    tree.focus()
  }
})
address.addEventListener('focus', () => address.select())

// ---- Drag and drop ----
// Top rows (tabs and path bar): open a folder in a new tab.
// The list: copy items from other apps into the current folder (or the folder row under the pointer).

const TAB_DRAG = 'application/x-wx-tab'

function leaveOnExit(el: HTMLElement, clear: () => void): void {
  el.addEventListener('dragleave', (e) => {
    if (!el.contains(e.relatedTarget as Node | null)) clear()
  })
}

header.addEventListener('dragover', (e) => {
  if (e.dataTransfer === null || e.dataTransfer.types.includes(TAB_DRAG)) return
  if (!isInternalDrag(e.dataTransfer) && !isExternalDrag(e.dataTransfer)) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'link'
  header.classList.add('drop-target')
})
leaveOnExit(header, () => header.classList.remove('drop-target'))
header.addEventListener('drop', (e) => {
  header.classList.remove('drop-target')
  const dt = e.dataTransfer
  if (dt === null || dt.types.includes(TAB_DRAG)) return
  e.preventDefault()
  if (isInternalDrag(dt)) return void act.goTo(dt.getData(INTERNAL_PATH), { newTab: true })
  act.explainExternalOpen(Array.from(dt.files, (f) => f.name))
})

let dropRow: HTMLElement | null = null

function setDropRow(row: HTMLElement | null): void {
  if (row === dropRow) return
  dropRow?.classList.remove('drop-target')
  row?.classList.add('drop-target')
  dropRow = row
}

/** The folder row under the pointer, or null over a file or empty space (use the current folder). */
const folderRowAt = (target: EventTarget | null) =>
  (target as HTMLElement | null)?.closest<HTMLElement>('.row[data-kind="folder"]') ?? null

tree.addEventListener('dragover', (e) => {
  if (!isExternalDrag(e.dataTransfer) || activeTab(getState().tabs).path === null || e.dataTransfer === null) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  const row = folderRowAt(e.target)
  setDropRow(row)
  tree.classList.toggle('drop-target', row === null)
})
leaveOnExit(tree, () => {
  setDropRow(null)
  tree.classList.remove('drop-target')
})
tree.addEventListener('drop', (e) => {
  const row = folderRowAt(e.target)
  setDropRow(null)
  tree.classList.remove('drop-target')
  const current = activeTab(getState().tabs).path
  if (!isExternalDrag(e.dataTransfer) || current === null || e.dataTransfer === null) return
  e.preventDefault()
  const entries = droppedEntries(e.dataTransfer)
  if (entries === null) return act.showStatus(t('dropNoEntries'))
  void act.copyDropped(entries, row?.dataset.path ?? current)
})

// ---- Rendering ----

export function render(s: AppState, prev?: AppState): void {
  document.documentElement.classList.toggle('wx-light', s.theme === 'light')
  document.documentElement.classList.toggle('wx-dark', s.theme === 'dark')
  renderTabs(s)
  renderToolbar(s)
  if (!prev || prev.listings !== s.listings || prev.expanded !== s.expanded || prev.selected !== s.selected ||
      prev.tabs !== s.tabs || prev.editing !== s.editing || prev.ready !== s.ready) {
    renderTree(s, prev?.editing ?? null)
  }
  status.className = `status${s.status ? ' show' : ''}${s.status?.tone === 'error' ? ' error' : ''}`
  status.textContent = s.status?.text ?? ''
  if (!prev || prev.confirmTrash !== s.confirmTrash) renderConfirm(root)
}

let dragTabId: string | null = null

function renderTabs(s: AppState): void {
  tabs.replaceChildren(...s.tabs.tabs.map((tab) => {
    const active = tab.id === s.tabs.activeId
    const pinned = tab.pin !== null
    const path = tab.path ?? t('newTabTitle')
    const el = h('div', {
      class: `tab${active ? ' active' : ''}${pinned ? ' pinned' : ''}`,
      title: tab.path === null ? path : t(pinned ? 'pinnedTip' : 'unpinnedTip', { path }),
      attrs: { draggable: 'true' }
    },
      h('span', { class: 'ico', html: pinned ? icons.folderPinned : icons.folder }),
      h('span', { class: 'label', text: tab.path === null ? t('newTabTitle') : folderName(tab.path) }),
      // Pinned tabs have no × (close them from the right-click menu).
      pinned ? null : iconButton('x', icons.close, t('closeTab'), () => act.closeTabById(tab.id)))
    el.addEventListener('click', () => act.activate(tab.id))
    el.addEventListener('dblclick', (e) => !(e.target as HTMLElement).closest('.x') && act.togglePin(tab.id))
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      showTabMenu(e.clientX, e.clientY, tab)
    })
    el.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault())
    el.addEventListener('auxclick', (e) => e.button === 1 && !pinned && act.closeTabById(tab.id))
    el.addEventListener('dragstart', (e) => {
      dragTabId = tab.id
      e.dataTransfer?.setData(TAB_DRAG, tab.id)
      el.classList.add('dragging')
    })
    el.addEventListener('dragend', () => {
      dragTabId = null
      el.classList.remove('dragging')
    })
    el.addEventListener('dragover', (e) => {
      if (dragTabId !== null) e.preventDefault()
    })
    el.addEventListener('drop', (e) => {
      if (dragTabId === null) return
      e.preventDefault()
      e.stopPropagation()
      act.reorderTabs(dragTabId, tab.id)
    })
    return el
  }))
}

function renderToolbar(s: AppState): void {
  const tab = activeTab(s.tabs)
  const listing = tab.path === null ? undefined : s.listings[tab.path]
  back.disabled = !canGoBack(tab)
  forward.disabled = !canGoForward(tab)
  up.disabled = !(listing !== undefined && listing !== 'loading' && listing.ok && listing.parent !== null)
  reload.disabled = tab.path === null
  const value = s.addressDraft ?? tab.path ?? ''
  if (document.activeElement !== address || s.addressDraft === null) {
    if (address.value !== value) address.value = value
  }
  if (tab.path === null && s.addressDraft === '' && document.activeElement !== address) queueMicrotask(() => address.focus())
}

function empty(title: string, opts: { detail?: string; path?: string; error?: boolean; pick?: boolean } = {}): HTMLElement {
  const el = h('div', { class: `empty${opts.error ? ' error' : ''}` },
    h('div', { class: 'ico', html: icons.folder.replace('width="16" height="16"', 'width="28" height="28"') }),
    h('div', { class: 'title', text: title }),
    opts.detail ? h('div', { text: opts.detail }) : null,
    opts.path ? h('div', { class: 'path', text: opts.path }) : null)
  if (opts.pick) {
    const b = h('button', { text: t('chooseFolderButton'), attrs: { type: 'button' } })
    b.addEventListener('click', () => void act.pickFolder())
    el.append(b)
  }
  return el
}

function renderTree(s: AppState, prevEditing: AppState['editing']): void {
  const scroll = tree.scrollTop
  const tab = activeTab(s.tabs)
  if (!s.ready) return void tree.replaceChildren(empty(t('loading')))
  if (tab.path === null) {
    return void tree.replaceChildren(empty(t('noFolder'), { detail: t('noFolderDetail'), pick: true }))
  }
  const listing = s.listings[tab.path]
  if (listing === undefined || listing === 'loading') return void tree.replaceChildren(empty(t('loading')))
  if (!listing.ok) return void tree.replaceChildren(empty(tm(listing.msg), { path: listing.path, error: true, pick: true }))
  const creating = s.editing?.kind === 'create' ? { parent: s.editing.parent, kind: s.editing.type } : null
  const rows = visibleRows(tab.path, new Map(Object.entries(s.listings)), new Set(s.expanded[tab.id] ?? []), creating)
  if (rows.length === 0) return void tree.replaceChildren(empty(t('folderEmpty')))
  const sel = s.selected[tab.id]
  tree.replaceChildren(...rows.map((r) => rowElement(r, sel, s.editing)))
  tree.scrollTop = scroll
  // Focus the input only when editing starts, and select the name before its extension.
  const input = tree.querySelector<HTMLInputElement>('.row input')
  if (input && prevEditing === null) {
    queueMicrotask(() => {
      input.focus()
      const dot = s.editing?.kind === 'rename' && !input.dataset.folder ? input.value.lastIndexOf('.') : -1
      input.setSelectionRange(0, dot > 0 ? dot : input.value.length)
    })
  }
  tree.querySelector('.row.selected')?.scrollIntoView({ block: 'nearest' })
}

const indent = (depth: number) => `${8 + depth * 14}px`

function nameInput(value: string, isFolder: boolean): HTMLInputElement {
  const input = h('input', { attrs: { spellcheck: 'false', 'aria-label': t('nameLabel') } })
  input.value = value
  if (isFolder) input.dataset.folder = '1'
  input.addEventListener('input', () => act.updateEditing(input.value))
  input.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') void act.commitEditing()
    if (e.key === 'Escape') act.cancelEditing()
  })
  input.addEventListener('blur', () => void act.commitEditing())
  input.addEventListener('click', (e) => e.stopPropagation())
  input.addEventListener('dblclick', (e) => e.stopPropagation())
  return input
}

function rowElement(r: Row, selected: string | undefined, editing: AppState['editing']): HTMLElement {
  if (r.type === 'note') {
    const el = h('div', { class: `row note${r.tone === 'error' ? ' error' : ''}`, text: tm(r.msg) })
    el.style.paddingLeft = indent(r.depth + 1)
    return el
  }
  if (r.type === 'draft') {
    const el = h('div', { class: 'row' },
      h('span', { class: 'twisty none', html: icons.chevron }),
      h('span', { class: 'ico', html: r.kind === 'folder' ? icons.folder : icons.file }),
      nameInput(editing?.value ?? '', r.kind === 'folder'))
    el.style.paddingLeft = indent(r.depth)
    return el
  }
  const { entry } = r
  const folder = entry.kind === 'folder'
  const renaming = editing?.kind === 'rename' && editing.path === entry.path
  const el = h('div', {
    class: `row${entry.path === selected ? ' selected' : ''}`,
    title: entry.statError ? `${entry.path}\n${tm(entry.statError)}` : entry.path,
    attrs: { 'data-path': entry.path, 'data-kind': entry.kind, draggable: renaming ? 'false' : 'true' }
  },
    h('span', { class: `twisty${folder ? (r.expanded ? ' open' : '') : ' none'}`, html: icons.chevron }),
    h('span', { class: 'ico', html: folder ? (r.expanded ? icons.folderOpen : icons.folder) : fileIcon(entry.name) }),
    renaming ? nameInput(editing.value, folder) : h('span', { class: 'name', text: entry.name }))
  el.style.paddingLeft = indent(r.depth)
  el.addEventListener('click', () => {
    act.select(entry.path)
    if (folder) act.toggleFolder(entry.path)
    tree.focus()
  })
  el.addEventListener('dblclick', () => !folder && void act.openWithApp(entry.path))
  el.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault())
  el.addEventListener('auxclick', (e) => e.button === 1 && folder && act.openEntry(entry, { newTab: true }))
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    e.stopPropagation()
    act.select(entry.path)
    showEntryMenu(e.clientX, e.clientY, entry)
  })
  // Dragging onto the top rows opens a new tab. The path also goes as text, so it can be dropped into a chat box.
  el.addEventListener('dragstart', (e) => {
    e.dataTransfer?.setData(INTERNAL_PATH, entry.path)
    e.dataTransfer?.setData('text/plain', entry.path)
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyLink'
  })
  return el
}

tree.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  showFolderMenu(e.clientX, e.clientY)
})
tree.addEventListener('click', (e) => {
  if (e.target === tree) act.select(null)
})

/** Items in display order (for keyboard navigation). */
export function visibleEntries(): { entry: DirEntry; expanded: boolean; depth: number }[] {
  const s = getState()
  const tab = activeTab(s.tabs)
  if (tab.path === null) return []
  return visibleRows(tab.path, new Map(Object.entries(s.listings)), new Set(s.expanded[tab.id] ?? []))
    .flatMap((r) => (r.type === 'entry' ? [{ entry: r.entry, expanded: r.expanded, depth: r.depth }] : []))
}
