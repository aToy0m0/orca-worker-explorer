import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { assert, test } from 'orca/testing'
import { expandInput, launchSpec, listDir, parentOf, workspaceFor, type PathEnv } from './fs-service'

const win: PathEnv = { platform: 'win32', home: 'C:\\Users\\me', env: { USERPROFILE: 'C:\\Users\\me', AppData: 'C:\\Users\\me\\AppData\\Roaming' } }
const posix: PathEnv = { platform: 'linux', home: '/home/me', env: { HOME: '/home/me' } }

test('expandInput: expands and normalizes Windows paths', () => {
  assert.deepEqual(expandInput('  "C:/Users/me/Documents/" ', win), { ok: true, path: 'C:\\Users\\me\\Documents\\' })
  assert.deepEqual(expandInput('~\\Desktop', win), { ok: true, path: 'C:\\Users\\me\\Desktop' })
  assert.deepEqual(expandInput('%appdata%\\orca', win), { ok: true, path: 'C:\\Users\\me\\AppData\\Roaming\\orca' })
  assert.deepEqual(expandInput('d:', win), { ok: true, path: 'd:\\' })
  assert.deepEqual(expandInput('\\\\server\\share\\x', win), { ok: true, path: '\\\\server\\share\\x' })
})

test('expandInput: rejects relative paths, unset variables and empty input, with a reason', () => {
  for (const input of ['Documents', '\\Windows', '']) {
    const r = expandInput(input, win)
    assert.equal(r.ok, false)
    if (!r.ok) assert.equal(r.code, 'invalid_path')
  }
  const r = expandInput('%NOPE%\\x', win)
  assert.equal(r.ok, false)
  if (!r.ok) assert.deepEqual(r.msg, { key: 'errEnvMissing', params: { names: 'NOPE' } })
})

test('expandInput: POSIX ~ and $HOME', () => {
  assert.deepEqual(expandInput('~/src', posix), { ok: true, path: '/home/me/src' })
  assert.deepEqual(expandInput('$HOME/x', posix), { ok: true, path: '/home/me/x' })
})

test('parentOf: null at the root', () => {
  assert.equal(parentOf('C:\\', 'win32'), null)
  assert.equal(parentOf('C:\\Users', 'win32'), 'C:\\')
  assert.equal(parentOf('/', 'linux'), null)
})

test('listDir: tells folders from files and classifies failures', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'wx-'))
  try {
    await mkdir(path.join(dir, 'sub'))
    await writeFile(path.join(dir, 'a.txt'), 'hello')
    await writeFile(path.join(dir, 'b.txt'), '')
    const r = await listDir(dir, process.platform)
    assert.equal(r.ok, true)
    if (!r.ok) return
    const byName = Object.fromEntries(r.entries.map((e) => [e.name, e]))
    assert.equal(byName.sub.kind, 'folder')
    assert.equal(byName.sub.size, null)
    assert.equal(byName['a.txt'].kind, 'file')
    assert.equal(byName['a.txt'].size, 5)
    assert.equal(typeof byName['a.txt'].mtime, 'number')
    assert.equal(r.truncated, false)

    const limited = await listDir(dir, process.platform, 2)
    assert.equal(limited.ok && limited.entries.length, 2)
    assert.equal(limited.ok && limited.truncated, true)

    const missing = await listDir(path.join(dir, 'nope'), process.platform)
    assert.equal(!missing.ok && missing.code, 'not_found')
    const notDir = await listDir(path.join(dir, 'a.txt'), process.platform)
    assert.equal(!notDir.ok && notDir.code, 'not_directory')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('workspaceFor: picks the deepest local workspace', () => {
  const rows = [
    { id: 'a', path: 'C:\\dev', hostId: 'local' },
    { id: 'b', path: 'C:\\dev\\blog', hostId: null },
    { id: 'c', path: 'C:\\dev\\blog\\deep', hostId: 'ssh:box' },
    { id: 'd', path: 'C:\\dev\\blogger', hostId: 'local' }
  ]
  assert.equal(workspaceFor('c:\\DEV\\Blog\\deep\\x.md', rows, 'win32')?.id, 'b')
  assert.equal(workspaceFor('C:\\dev\\blog', rows, 'win32')?.id, 'b')
  assert.equal(workspaceFor('C:\\dev\\other', rows, 'win32')?.id, 'a')
  assert.equal(workspaceFor('D:\\x', rows, 'win32'), null)
})

test('launchSpec: commands per OS', () => {
  assert.deepEqual(launchSpec('win32', 'reveal', 'C:\\a b\\c.txt'), { command: 'explorer.exe', args: ['/select,C:\\a b\\c.txt'] })
  assert.deepEqual(launchSpec('darwin', 'open', '/x'), { command: 'open', args: ['/x'] })
  assert.deepEqual(launchSpec('linux', 'reveal', '/a/b.txt'), { command: 'xdg-open', args: ['/a'] })
})
