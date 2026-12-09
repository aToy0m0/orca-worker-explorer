import { assert, test } from 'orca/testing'
import type { DirEntry } from '../protocol'
import { sortEntries } from './sort'
import {
  activeTab, addTab, canGoBack, canGoForward, closeTab, deserialize, folderName, goBy,
  initialState, moveTab, navigate, parsePins, pinsOf, serialize, syncPins
} from './tabs'

test('navigate and goBy: back and forward, and navigating drops forward history', () => {
  let s = initialState('C:\\a')
  const id = s.activeId
  s = navigate(s, id, 'C:\\a\\b')
  s = navigate(s, id, 'C:\\a\\b\\c')
  s = goBy(s, id, -1)
  assert.equal(activeTab(s).path, 'C:\\a\\b')
  assert.equal(canGoForward(activeTab(s)), true)
  s = navigate(s, id, 'C:\\x')
  assert.deepEqual(activeTab(s).history, ['C:\\a', 'C:\\a\\b', 'C:\\x'])
  assert.equal(canGoForward(activeTab(s)), false)
  assert.deepEqual(goBy(goBy(goBy(s, id, -1), id, -1), id, -1), goBy(goBy(s, id, -1), id, -1))
  assert.equal(navigate(s, id, 'C:\\x'), s)
})

test('addTab and closeTab: adds to the right, and the last tab becomes an empty tab', () => {
  let s = initialState('C:\\a')
  const first = s.activeId
  s = addTab(s, 'C:\\c')
  s = addTab(s, 'C:\\b', first)
  assert.deepEqual(s.tabs.map((t) => t.path), ['C:\\a', 'C:\\b', 'C:\\c'])
  assert.equal(activeTab(s).path, 'C:\\b')
  s = closeTab(s, s.activeId)
  assert.equal(activeTab(s).path, 'C:\\c')
  s = closeTab(closeTab(s, s.activeId), s.tabs[0].id)
  assert.equal(s.tabs.length, 1)
  assert.equal(activeTab(s).path, null)
  assert.equal(canGoBack(activeTab(s)), false)
})

test('moveTab: reorders', () => {
  let s = addTab(addTab(initialState('1'), '2'), '3')
  s = moveTab(s, s.tabs[2].id, s.tabs[0].id)
  assert.deepEqual(s.tabs.map((t) => t.path), ['3', '1', '2'])
})

test('serialize/deserialize: round-trips, and broken values give null', () => {
  const s = navigate(addTab(initialState('C:\\a'), null), initialState('x').activeId, 'y')
  assert.deepEqual(deserialize(serialize(s)), s)
  assert.equal(deserialize(null), null)
  assert.equal(deserialize({ version: 99, tabs: [], activeId: 'x' }), null)
  assert.equal(deserialize({ version: 1, tabs: [{ id: 'a', history: ['p'], index: 5 }], activeId: 'a' }), null)
})

test('folderName', () => {
  assert.equal(folderName('C:\\Users\\me\\'), 'me')
  assert.equal(folderName('C:\\'), 'C:')
  assert.equal(folderName('/'), '/')
})

const entry = (name: string, kind: 'folder' | 'file'): DirEntry =>
  ({ name, path: name, kind, mtime: null, size: null, statError: null })

test('sortEntries: folders first, numbers in names compared as numbers', () => {
  const items = [entry('file10', 'file'), entry('file2', 'file'), entry('b', 'folder'), entry('A', 'folder')]
  assert.deepEqual(sortEntries(items).map((e) => e.name), ['A', 'b', 'file2', 'file10'])
})

test('syncPins: pinned tabs gather on the left in saved order; unpinned tabs go right after them', () => {
  let s = addTab(addTab(initialState('A'), 'B'), 'C')
  const [a, b, c] = s.tabs.map((t) => t.id)
  s = syncPins(s, [{ id: c, path: 'C' }, { id: b, path: 'B' }])
  assert.deepEqual(s.tabs.map((t) => t.path), ['C', 'B', 'A'])
  assert.deepEqual(pinsOf(s), [{ id: c, path: 'C' }, { id: b, path: 'B' }])
  // Navigating in a pinned tab does not change its pinned folder.
  s = navigate(s, c, 'C/sub')
  assert.deepEqual(pinsOf(s)[0], { id: c, path: 'C' })
  // Moving a normal tab into the pinned group does not cross groups.
  s = moveTab(s, a, c)
  assert.deepEqual(s.tabs.map((t) => t.id), [c, b, a])
  s = syncPins(s, [{ id: b, path: 'B' }])
  assert.deepEqual(s.tabs.map((t) => t.id), [b, c, a])
})

test('syncPins: picks up pins from other screens and turns unpinned tabs back into normal tabs', () => {
  let s = addTab(initialState('A'), 'B')
  const [a, b] = s.tabs.map((t) => t.id)
  s = syncPins(s, [{ id: b, path: 'B' }])
  const synced = syncPins(s, [{ id: 'other', path: 'D:/Downloads' }, { id: a, path: 'A' }])
  assert.deepEqual(synced.tabs.map((t) => [t.id, t.pin]), [['other', 'D:/Downloads'], [a, 'A'], [b, null]])
  assert.equal(synced.tabs[0].path, 'D:/Downloads')
  assert.equal(synced.activeId, s.activeId)
  assert.equal(syncPins(synced, pinsOf(synced)), synced)
})

test('parsePins: broken values give null, nothing saved gives empty', () => {
  assert.deepEqual(parsePins(undefined), [])
  assert.deepEqual(parsePins([{ id: 'x', path: 'C:/' }, { id: 'x', path: 'D:/' }]), [{ id: 'x', path: 'C:/' }])
  assert.equal(parsePins([{ id: 1, path: 'x' }]), null)
  assert.equal(parsePins('x'), null)
})
