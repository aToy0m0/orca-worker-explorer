import { assert, test } from 'orca/testing'
import type { DirEntry, ListResult } from '../protocol'
import { parentDir, relativePath, visibleRows, type Listing } from './tree'

const e = (dir: string, name: string, kind: 'folder' | 'file'): DirEntry =>
  ({ name, path: `${dir}\\${name}`, kind, size: null, mtime: null, statError: null })
const ok = (path: string, entries: DirEntry[]): ListResult => ({ ok: true, path, parent: null, entries, truncated: false })

test('visibleRows: indents expanded folders and adds notes for their state', () => {
  const listings = new Map<string, Listing>([
    ['C:\\r', ok('C:\\r', [e('C:\\r', 'b.txt', 'file'), e('C:\\r', 'a', 'folder'), e('C:\\r', 'z', 'folder')])],
    ['C:\\r\\a', ok('C:\\r\\a', [])],
    ['C:\\r\\z', 'loading']
  ])
  const rows = visibleRows('C:\\r', listings, new Set(['C:\\r\\a', 'C:\\r\\z']))
  assert.deepEqual(rows.map((r) => (r.type === 'entry' ? `${r.depth}:${r.entry.name}` : `${r.depth}:${r.type}:${r.type === 'note' ? r.msg.key : ''}`)), [
    '0:a', '1:note:subfolderEmpty', '0:z', '1:note:loading', '0:b.txt'
  ])
})

test('visibleRows: the new-item input row comes first in its folder', () => {
  const listings = new Map<string, Listing>([['C:\\r', ok('C:\\r', [e('C:\\r', 'x.md', 'file')])]])
  const rows = visibleRows('C:\\r', listings, new Set(), { parent: 'C:\\r', kind: 'folder' })
  assert.equal(rows[0].type, 'draft')
})

test('relativePath and parentDir', () => {
  assert.equal(relativePath('C:\\r', 'c:\\R\\a\\b.md'), 'a\\b.md')
  assert.equal(relativePath('C:\\r', 'C:\\other'), null)
  assert.equal(relativePath('/u/me', '/u/me/x'), 'x')
  assert.equal(parentDir('C:\\r\\a'), 'C:\\r')
  assert.equal(parentDir('C:\\r'), 'C:\\')
  assert.equal(parentDir('/u'), '/')
})
