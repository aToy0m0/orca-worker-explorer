// Right-click menus, the settings (gear) menu and the delete confirmation.
import type { DirEntry } from '../protocol'
import * as act from './actions'
import { h } from './dom'
import { t } from './i18n'
import { icons } from './icons'
import { getState, type Theme } from './state'
import { activeTab, type Tab } from './tabs'
import { parentDir } from './tree'

const isMac = /Mac/i.test(navigator.userAgent)
const revealLabel = () => t(isMac ? 'revealFinder' : 'revealExplorer')
const mod = isMac ? '⌥⌘' : 'Ctrl+Alt+'

type Action = { label: string; icon?: string; key?: string; danger?: boolean; checked?: boolean; disabled?: boolean; run: () => void }
/** A submenu that opens to the side ("Open With ›"). */
type Submenu = { label: string; icon?: string; submenu: Action[] }
type Item = Action | Submenu
type Entry = Item | 'separator' | { heading: string }

let open: HTMLElement | null = null
let sub: HTMLElement | null = null

function hideSub(): void {
  sub?.remove()
  sub = null
}

export function hideMenu(): void {
  hideSub()
  open?.remove()
  open = null
}

export const isMenuOpen = () => open !== null

function itemButton(e: Item): HTMLButtonElement {
  const isSub = 'submenu' in e
  const lead = !isSub && e.checked !== undefined
    ? h('span', { class: 'check', html: e.checked ? icons.check : '' })
    : h('span', { class: 'ico', html: e.icon ?? '' })
  const tail = isSub ? h('span', { class: 'key', html: icons.chevron }) : e.key ? h('span', { class: 'key', text: e.key }) : null
  const b = h('button', { class: `item${!isSub && e.danger ? ' danger' : ''}`, attrs: { role: 'menuitem', type: 'button' } },
    lead, h('span', { class: 'text', text: e.label }), tail)
  b.disabled = !isSub && e.disabled === true
  return b
}

function place(menu: HTMLElement, x: number, y: number): void {
  const r = menu.getBoundingClientRect()
  menu.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 4))}px`
  menu.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 4))}px`
}

/** Shows a submenu right of its item, or left of it when it does not fit. */
function showSub(anchor: HTMLElement, items: Action[]): void {
  hideSub()
  const menu = h('div', { class: 'menu', attrs: { role: 'menu' } })
  for (const e of items) {
    const b = itemButton(e)
    b.addEventListener('click', () => {
      hideMenu()
      e.run()
    })
    menu.append(b)
  }
  document.body.append(menu)
  const a = anchor.getBoundingClientRect()
  const width = menu.getBoundingClientRect().width
  place(menu, a.right + width + 4 <= innerWidth ? a.right + 2 : a.left - width - 2, a.top - 4)
  sub = menu
}

function showAt(x: number, y: number, entries: Entry[]): HTMLElement {
  hideMenu()
  const menu = h('div', { class: 'menu', attrs: { role: 'menu' } })
  for (const e of entries) {
    if (e === 'separator') {
      menu.append(h('hr'))
      continue
    }
    if ('heading' in e) {
      menu.append(h('div', { class: 'heading', text: e.heading }))
      continue
    }
    const b = itemButton(e)
    if ('submenu' in e) {
      b.addEventListener('mouseenter', () => showSub(b, e.submenu))
      b.addEventListener('click', () => showSub(b, e.submenu))
    } else {
      b.addEventListener('mouseenter', hideSub)
      b.addEventListener('click', () => {
        hideMenu()
        e.run()
      })
    }
    menu.append(b)
  }
  document.body.append(menu)
  place(menu, x, y)
  open = menu
  return menu
}

/** The tab's right-click menu: pin or unpin, and close. */
export function showTabMenu(x: number, y: number, tab: Tab): void {
  const pinned = tab.pin !== null
  showAt(x, y, [
    pinned
      ? { label: t('unpinTab'), icon: icons.unpin, run: () => act.togglePin(tab.id) }
      : { label: t('pinTab'), icon: icons.pin, disabled: tab.path === null, run: () => act.togglePin(tab.id) },
    ...(tab.path === null ? [] : [{ label: t('copyPath'), icon: icons.copy, run: () => void act.copyPath(tab.path as string) }]),
    'separator',
    { label: t('closeTab'), icon: icons.close, key: isMac ? '⌘W' : 'Ctrl+W', run: () => act.closeTabById(tab.id) }
  ])
}

/** "Open With ›": the default app and the apps found on this computer (VS Code). */
function openWithMenu(path: string): Submenu {
  return {
    label: t('openWith'),
    icon: icons.appOpen,
    submenu: [
      { label: t('defaultApp'), icon: icons.external, run: () => void act.openWithApp(path) },
      ...act.knownApps().map((app) => ({ label: app.name, icon: icons.fileCode, run: () => void act.openWith(path, app.id) }))
    ]
  }
}

/** The item's right-click menu, in the same order as Orca's file tree. */
export function showEntryMenu(x: number, y: number, entry: DirEntry): void {
  const folder = entry.kind === 'folder'
  const createIn = folder ? entry.path : parentDir(entry.path)
  showAt(x, y, [
    ...(folder
      ? [
          { label: t('open'), icon: icons.folderOpen, key: 'Enter', run: () => act.openEntry(entry) },
          { label: t('openInNewTab'), icon: icons.openTab, run: () => act.openEntry(entry, { newTab: true }) },
          'separator' as const
        ]
      : []),
    { label: t('newFile'), icon: icons.newFile, run: () => act.startCreate(createIn, 'file') },
    { label: t('newFolder'), icon: icons.newFolder, run: () => act.startCreate(createIn, 'folder') },
    'separator',
    { label: t('copyPath'), icon: icons.copy, key: isMac ? '⌥⌘C' : 'Alt+Shift+C', run: () => void act.copyPath(entry.path) },
    { label: t('copyRelativePath'), icon: icons.copy, key: `${mod}Shift+C`, run: () => void act.copyRelativePath(entry.path) },
    { label: t('duplicate'), icon: icons.duplicate, run: () => void act.duplicate(entry.path) },
    'separator',
    ...(folder ? [] : [openWithMenu(entry.path)]),
    { label: revealLabel(), icon: icons.external, run: () => void act.reveal(entry.path) },
    { label: t('openInOrca'), icon: icons.orca, run: () => void act.openInOrca(entry.path) },
    'separator',
    { label: t('rename'), icon: icons.rename, key: isMac ? 'Enter' : 'F2', run: () => act.startRename(entry) },
    { label: t('delete'), icon: icons.trash, key: isMac ? '⌘⌫' : 'Delete', danger: true, run: () => act.askTrash(entry) }
  ])
}

/** The right-click menu on empty space (for the current folder). */
export function showFolderMenu(x: number, y: number): void {
  const path = activeTab(getState().tabs).path
  if (path === null) return
  showAt(x, y, [
    { label: t('newFile'), icon: icons.newFile, run: () => act.startCreate(path, 'file') },
    { label: t('newFolder'), icon: icons.newFolder, run: () => act.startCreate(path, 'folder') },
    'separator',
    { label: t('copyPath'), icon: icons.copy, run: () => void act.copyPath(path) },
    { label: revealLabel(), icon: icons.external, run: () => void act.reveal(path) },
    { label: t('refreshMenu'), icon: icons.refresh, key: 'F5', run: act.refresh }
  ])
}

const THEMES = [
  { value: 'orca', key: 'themeOrca' },
  { value: 'light', key: 'themeLight' },
  { value: 'dark', key: 'themeDark' }
] as const satisfies readonly { value: Theme; key: string }[]

/** The gear's settings menu, shown below anchor and aligned to its right edge. */
export function showSettingsMenu(anchor: HTMLElement): void {
  if (open !== null) return hideMenu()
  const r = anchor.getBoundingClientRect()
  const theme = getState().theme
  const menu = showAt(r.right, r.bottom + 4, [
    { heading: t('theme') },
    ...THEMES.map((x) => ({ label: t(x.key), checked: theme === x.value, run: () => act.setTheme(x.value) })),
    'separator',
    { heading: t('openFolderHeading') },
    { label: t('chooseFolderMenu'), icon: icons.browse, run: () => void act.pickFolder() },
    { label: t('chooseFolderNewTab'), icon: icons.openTab, run: () => void act.pickFolder({ newTab: true }) }
  ])
  // Align the right edge with the gear.
  menu.style.left = `${Math.max(4, r.right - menu.getBoundingClientRect().width)}px`
}

/** Confirmation before moving to the trash. */
export function renderConfirm(root: HTMLElement): void {
  root.querySelector('.backdrop')?.remove()
  const entry = getState().confirmTrash
  if (entry === null) return
  const cancel = h('button', { text: t('cancel'), attrs: { type: 'button' } })
  const ok = h('button', { class: 'primary', text: t(isMac ? 'trashButtonMac' : 'trashButtonWin'), attrs: { type: 'button' } })
  cancel.addEventListener('click', act.cancelTrash)
  ok.addEventListener('click', () => void act.confirmTrash())
  const backdrop = h('div', { class: 'backdrop' },
    h('div', { class: 'dialog', attrs: { role: 'dialog', 'aria-modal': 'true' } },
      h('div', { class: 'title', text: t(isMac ? 'trashConfirmMac' : 'trashConfirmWin', { name: entry.name }) }),
      h('div', { class: 'body', text: entry.path }),
      h('div', { class: 'actions' }, cancel, ok)))
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) act.cancelTrash()
  })
  root.append(backdrop)
  queueMicrotask(() => ok.focus())
}
