import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { assert, test } from 'orca/testing'
import {
  checkName, createFile, createFolder, duplicateEntry, duplicateName, importPut, importStart, renameEntry, resolveInside
} from './file-ops'

test('checkName: rejects names Windows cannot use, with a reason', () => {
  for (const bad of ['', '  ', '.', '..', 'a/b', 'a:b', 'a?', 'end.', 'end ', 'CON', 'nul.txt']) {
    assert.equal(checkName(bad)?.code, 'invalid_name', bad)
  }
  assert.deepEqual(checkName('a?')?.msg, { key: 'errBadChars' })
  assert.equal(checkName('ok name.md'), null)
})

test('duplicateName: names copies like File Explorer, in the UI language', () => {
  assert.equal(duplicateName('a.md', false, 1, 'Copy'), 'a - Copy.md')
  assert.equal(duplicateName('a.md', false, 2, 'コピー'), 'a - コピー (2).md')
  assert.equal(duplicateName('.gitignore', false, 1, 'Copy'), '.gitignore - Copy')
  assert.equal(duplicateName('v1.2', true, 1, 'Copy'), 'v1.2 - Copy')
})

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'wx-ops-'))
  try {
    await run(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('create, rename and duplicate never overwrite', () => withTempDir(async (dir) => {
  const f = await createFile(dir, 'a.txt')
  assert.equal(f.ok, true)
  assert.equal((await createFile(dir, 'a.txt')).ok === false && 'already_exists', 'already_exists')
  assert.equal((await createFolder(dir, 'sub')).ok, true)
  assert.equal((await createFolder(dir, 'sub')).ok === false && 'already_exists', 'already_exists')

  await writeFile(path.join(dir, 'b.txt'), 'x')
  const clash = await renameEntry(path.join(dir, 'a.txt'), 'b.txt')
  assert.equal(!clash.ok && clash.code, 'already_exists')
  const renamed = await renameEntry(path.join(dir, 'a.txt'), 'c.txt')
  assert.deepEqual(renamed, { ok: true, path: path.join(dir, 'c.txt') })

  await mkdir(path.join(dir, 'sub', 'inner'))
  const d1 = await duplicateEntry(path.join(dir, 'sub'), 'Copy')
  const d2 = await duplicateEntry(path.join(dir, 'sub'), 'Copy')
  assert.deepEqual([d1, d2], [
    { ok: true, path: path.join(dir, 'sub - Copy') },
    { ok: true, path: path.join(dir, 'sub - Copy (2)') }
  ])
  assert.deepEqual(await readdir(path.join(dir, 'sub - Copy')), ['inner'])
}))

test('resolveInside: rejects paths that leave the target folder', () => {
  assert.deepEqual(resolveInside('C:\\r', ''), { ok: true, path: path.join('C:\\r') })
  assert.deepEqual(resolveInside('C:\\r', 'a/b.txt'), { ok: true, path: path.join('C:\\r', 'a', 'b.txt') })
  for (const bad of ['..', 'a/../../x', 'a//b', 'C:x']) {
    const r = resolveInside('C:\\r', bad)
    assert.equal(!r.ok && r.msg.key, 'errBadRelative', bad)
  }
})

test('importStart and importPut: copy dropped items without overwriting existing ones', () => withTempDir(async (dir) => {
  await writeFile(path.join(dir, 'note.md'), 'old')
  const file = await importStart(dir, 'note.md', 'file', 'Copy')
  assert.deepEqual(file, { ok: true, path: path.join(dir, 'note - Copy.md') })
  if (!file.ok) return
  await importPut(file.path, '', 'file', Buffer.from('he').toString('base64'))
  await importPut(file.path, '', 'file', Buffer.from('llo').toString('base64'))
  assert.equal(await readFile(file.path, 'utf8'), 'hello')
  assert.equal(await readFile(path.join(dir, 'note.md'), 'utf8'), 'old')

  const folder = await importStart(dir, 'proj', 'folder', 'Copy')
  assert.deepEqual(folder, { ok: true, path: path.join(dir, 'proj') })
  if (!folder.ok) return
  assert.deepEqual(await importPut(folder.path, 'empty', 'folder', ''), { ok: true })
  assert.deepEqual(await importPut(folder.path, 'src/a.ts', 'file', Buffer.from('x').toString('base64')), { ok: true })
  assert.deepEqual((await readdir(folder.path)).sort(), ['empty', 'src'])
  assert.equal(await readFile(path.join(folder.path, 'src', 'a.ts'), 'utf8'), 'x')
  const escape = await importPut(folder.path, '../evil.txt', 'file', '')
  assert.equal(!escape.ok && escape.code, 'invalid_name')
}))
