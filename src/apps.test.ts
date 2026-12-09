import { assert, test } from 'orca/testing'
import { availableApps, vscodeLauncher } from './apps'

const existsIn = (files: string[]) => async (p: string) => files.includes(p)

test('vscodeLauncher: on Windows, starts the Code.exe next to code.cmd on PATH without a shell', async () => {
  const pe = { platform: 'win32' as const, home: 'C:\\Users\\me', env: { Path: 'C:\\Windows;C:\\VS\\bin' } }
  const launch = await vscodeLauncher(pe, existsIn(['C:\\VS\\bin\\code.cmd', 'C:\\VS\\Code.exe']))
  assert.deepEqual(launch?.('C:\\a b\\x.md'), { command: 'C:\\VS\\Code.exe', args: ['C:\\a b\\x.md'] })
  assert.equal(await vscodeLauncher(pe, existsIn([])), null)
  assert.deepEqual(await availableApps(pe, existsIn([])), [])
})

test('vscodeLauncher: on macOS, opens the app with open -a', async () => {
  const pe = { platform: 'darwin' as const, home: '/Users/me', env: {} }
  const launch = await vscodeLauncher(pe, existsIn(['/Users/me/Applications/Visual Studio Code.app']))
  assert.deepEqual(launch?.('/x.md'), { command: 'open', args: ['-a', '/Users/me/Applications/Visual Studio Code.app', '/x.md'] })
  assert.deepEqual(await availableApps(pe, existsIn(['/Applications/Visual Studio Code.app'])), [{ id: 'vscode', name: 'VS Code' }])
})
