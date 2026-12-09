// Apps offered under "Open With" (VS Code for now). Only apps that are found are shown.
// Commands start without a shell, and paths are passed as arguments.
import { stat } from 'node:fs/promises'
import path from 'node:path'
import type { LaunchSpec, PathEnv } from './fs-service'

export type AppId = 'vscode'
export type AppInfo = { id: AppId; name: string }

type Exists = (p: string) => Promise<boolean>
export const fileExists: Exists = (p) => stat(p).then(() => true, () => false)

const pathDirs = (pe: PathEnv) => {
  const key = Object.keys(pe.env).find((k) => k.toLowerCase() === 'path')
  const sep = pe.platform === 'win32' ? ';' : ':'
  return (key === undefined ? '' : pe.env[key] ?? '').split(sep).filter((d) => d !== '')
}

/** How to start VS Code, or null when it is not installed. */
export async function vscodeLauncher(pe: PathEnv, exists: Exists = fileExists): Promise<((target: string) => LaunchSpec) | null> {
  if (pe.platform === 'win32') {
    // From …\Microsoft VS Code\bin\code.cmd on PATH, start the Code.exe next to it directly (a .cmd needs a shell).
    const p = path.win32
    for (const dir of pathDirs(pe)) {
      if (!(await exists(p.join(dir, 'code.cmd')))) continue
      const exe = p.join(dir, '..', 'Code.exe')
      if (await exists(exe)) return (target) => ({ command: exe, args: [target] })
    }
    return null
  }
  if (pe.platform === 'darwin') {
    for (const app of ['/Applications/Visual Studio Code.app', path.posix.join(pe.home, 'Applications/Visual Studio Code.app')]) {
      if (await exists(app)) return (target) => ({ command: 'open', args: ['-a', app, target] })
    }
    return null
  }
  for (const dir of pathDirs(pe)) {
    const bin = path.posix.join(dir, 'code')
    if (await exists(bin)) return (target) => ({ command: bin, args: [target] })
  }
  return null
}

export async function availableApps(pe: PathEnv, exists: Exists = fileExists): Promise<AppInfo[]> {
  return (await vscodeLauncher(pe, exists)) === null ? [] : [{ id: 'vscode', name: 'VS Code' }]
}
