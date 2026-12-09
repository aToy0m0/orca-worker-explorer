import { assert, test } from 'orca/testing'
import { copyText, moveToTrash, pickFolder, type Runner } from './os-tools'

type Call = { command: string; args: string[]; env?: Record<string, string>; stdin?: string }

function fakeRunner(result: { code: number; stdout?: string; stderr?: string }) {
  const calls: Call[] = []
  const run: Runner = async (command, args, options) => {
    calls.push({ command, args, ...options })
    return { code: result.code, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
  }
  return { run, calls }
}

test('pickFolder: on Windows, returns the chosen path; empty output means cancelled', async () => {
  const picked = fakeRunner({ code: 0, stdout: 'C:\\Users\\me\\docs' })
  assert.deepEqual(await pickFolder('win32', 'C:\\Users', 'Pick', picked.run), { ok: true, path: 'C:\\Users\\me\\docs' })
  assert.equal(picked.calls[0].command, 'powershell.exe')
  assert.equal(picked.calls[0].env?.WX_INITIAL, 'C:\\Users')
  assert.equal(picked.calls[0].env?.WX_TITLE, 'Pick')

  const cancelled = fakeRunner({ code: 0, stdout: '' })
  assert.deepEqual(await pickFolder('win32', null, 'Pick', cancelled.run), { ok: true, path: null })

  const failed = fakeRunner({ code: 1, stderr: 'boom' })
  const r = await pickFolder('win32', null, 'Pick', failed.run)
  assert.equal(!r.ok && r.code, 'io_error')
})

test('pickFolder: on macOS, strips the trailing / and passes paths as arguments', async () => {
  const picked = fakeRunner({ code: 0, stdout: '/Users/me/docs/\n' })
  assert.deepEqual(await pickFolder('darwin', '/Users/me', 'Pick', picked.run), { ok: true, path: '/Users/me/docs' })
  assert.equal(picked.calls[0].command, 'osascript')
  assert.deepEqual(picked.calls[0].args.slice(-2), ['/Users/me', 'Pick'])
})

test('copyText and moveToTrash: never put text or paths into the command', async () => {
  const evil = `C:\\a'; Remove-Item -Recurse C:\\ #`
  const copy = fakeRunner({ code: 0 })
  assert.deepEqual(await copyText('win32', evil, copy.run), { ok: true })
  assert.equal(copy.calls[0].stdin, evil)
  assert.ok(!copy.calls[0].args.join(' ').includes('Remove-Item'))

  const trash = fakeRunner({ code: 0 })
  assert.deepEqual(await moveToTrash('win32', evil, trash.run), { ok: true })
  assert.equal(trash.calls[0].env?.WX_TARGET, evil)
  assert.ok(!trash.calls[0].args.join(' ').includes('Remove-Item'))

  const mac = fakeRunner({ code: 0 })
  await moveToTrash('darwin', '/x/y', mac.run)
  assert.equal(mac.calls[0].args.at(-1), '/x/y')
})

test('Linux reports that it is not supported', async () => {
  const r = await copyText('linux', 'x', fakeRunner({ code: 0 }).run)
  assert.equal(!r.ok && r.code, 'unsupported')
})
