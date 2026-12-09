// Builds the tree rows from load results and expanded state (pure functions).
import type { Msg } from '../i18n'
import type { DirEntry, ListResult } from '../protocol'
import { sortEntries } from './sort'

/** A failure to reach the worker. */
export type RequestFailure = { ok: false; code: 'request_failed'; msg: Msg; path: string }
export type Listing = 'loading' | ListResult | RequestFailure

export type EntryRow = { type: 'entry'; entry: DirEntry; depth: number; expanded: boolean }
export type NoteRow = { type: 'note'; depth: number; msg: Msg; tone: 'muted' | 'error' }
/** The name input row for a new item. */
export type DraftRow = { type: 'draft'; depth: number; parent: string; kind: 'file' | 'folder' }
export type Row = EntryRow | NoteRow | DraftRow

export type Creating = { parent: string; kind: 'file' | 'folder' } | null

const MAX_DEPTH = 40

export function visibleRows(
  root: string,
  listings: ReadonlyMap<string, Listing>,
  expanded: ReadonlySet<string>,
  creating: Creating = null
): Row[] {
  const rows: Row[] = []
  const walk = (dir: string, depth: number) => {
    if (creating?.parent === dir) rows.push({ type: 'draft', depth, parent: dir, kind: creating.kind })
    const listing = listings.get(dir)
    if (listing === undefined || listing === 'loading') {
      if (depth > 0) rows.push({ type: 'note', depth, msg: { key: 'loading' }, tone: 'muted' })
      return
    }
    if (!listing.ok) {
      if (depth > 0) rows.push({ type: 'note', depth, msg: listing.msg, tone: 'error' })
      return
    }
    if (listing.entries.length === 0 && depth > 0 && creating?.parent !== dir) {
      rows.push({ type: 'note', depth, msg: { key: 'subfolderEmpty' }, tone: 'muted' })
    }
    for (const entry of sortEntries(listing.entries)) {
      const open = entry.kind === 'folder' && expanded.has(entry.path) && depth < MAX_DEPTH
      rows.push({ type: 'entry', entry, depth, expanded: open })
      if (open) walk(entry.path, depth + 1)
    }
    if (listing.truncated) {
      rows.push({ type: 'note', depth, msg: { key: 'truncated', params: { count: listing.entries.length } }, tone: 'muted' })
    }
  }
  walk(root, 0)
  return rows
}

/** The path relative to base, or null outside base. */
export function relativePath(base: string, target: string): string | null {
  const sep = base.includes('\\') ? '\\' : '/'
  const norm = (s: string) => s.replace(/[\\/]+$/, '')
  const b = norm(base)
  const t = norm(target)
  const fold = sep === '\\' ? (s: string) => s.toLowerCase() : (s: string) => s
  if (fold(t) === fold(b)) return '.'
  if (!fold(t).startsWith(fold(b) + sep)) return null
  return t.slice(b.length + 1)
}

/** The parent folder path. */
export function parentDir(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '')
  const at = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'))
  if (at < 0) return path
  const parent = trimmed.slice(0, at)
  // "C:" becomes the drive root "C:\".
  if (/^[A-Za-z]:$/.test(parent)) return `${parent}\\`
  return parent === '' ? '/' : parent
}
