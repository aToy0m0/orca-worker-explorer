// Sorting the list: folders first, then by name, like Orca's file tree.
import type { DirEntry } from '../protocol'

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' })

export function sortEntries(entries: readonly DirEntry[]): DirEntry[] {
  return [...entries].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
    return collator.compare(a.name, b.name)
  })
}
