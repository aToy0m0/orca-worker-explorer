// File system and OS integration. Used only by the worker (it needs Node APIs).
import { spawn } from 'node:child_process'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import type { MessageKey, MessageParams } from './i18n'
import type { DirEntry, FsErrorCode, FsFailure, ListResult } from './protocol'

/** The most items returned for one folder, to stay within the panel's data limit (512 KiB). */
export const MAX_ENTRIES = 1000

export type PathEnv = {
  platform: NodeJS.Platform
  home: string
  env: Record<string, string | undefined>
}

const pathApi = (platform: NodeJS.Platform) => (platform === 'win32' ? path.win32 : path.posix)

export function failure(code: FsErrorCode, target: string, key: MessageKey, params?: MessageParams): FsFailure {
  return { ok: false, code, path: target, msg: params === undefined ? { key } : { key, params } }
}

/**
 * Turns the path bar text into an absolute path. Trims spaces and quotes and expands `~`, `%VAR%` (Windows) and `$VAR`.
 * Relative paths are rejected because their base is unclear.
 */
export function expandInput(input: string, pe: PathEnv): { ok: true; path: string } | FsFailure {
  const p = pathApi(pe.platform)
  let text = input.trim().replace(/^"(.*)"$/, '$1').trim()
  if (text === '') return failure('invalid_path', input, 'errEmptyPath')

  if (text === '~' || text.startsWith('~/') || text.startsWith('~\\')) {
    text = pe.home + text.slice(1)
  }
  const missing: string[] = []
  const lookup = (name: string): string => {
    const key = pe.platform === 'win32'
      ? Object.keys(pe.env).find((k) => k.toLowerCase() === name.toLowerCase())
      : name
    const value = key === undefined ? undefined : pe.env[key]
    if (value === undefined) missing.push(name)
    return value ?? ''
  }
  if (pe.platform === 'win32') text = text.replace(/%([^%]+)%/g, (_, name: string) => lookup(name))
  text = text.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (_, name: string) => lookup(name))
  if (missing.length > 0) {
    return failure('invalid_path', input, 'errEnvMissing', { names: missing.join(', ') })
  }
  // "C:" alone means the current directory on that drive, so use the drive root.
  if (pe.platform === 'win32' && /^[A-Za-z]:$/.test(text)) text += '\\'
  if (!p.isAbsolute(text) || (pe.platform === 'win32' && /^[\\/](?![\\/])/.test(text))) {
    return failure('invalid_path', input, 'errNotAbsolute', { example: pe.platform === 'win32' ? 'C:\\Users' : '/Users' })
  }
  return { ok: true, path: p.normalize(text) }
}

/** null at the root. */
export function parentOf(target: string, platform: NodeJS.Platform): string | null {
  const parent = pathApi(platform).dirname(target)
  return parent === target ? null : parent
}

export function toFailure(error: unknown, target: string): FsFailure {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  switch (code) {
    case 'ENOENT':
      return failure('not_found', target, 'errNotFound')
    case 'ENOTDIR':
      return failure('not_directory', target, 'errNotDirectory')
    case 'EACCES':
    case 'EPERM':
      return failure('access_denied', target, 'errAccessDenied')
    default:
      return failure('io_error', target, 'errIo', { detail: error instanceof Error ? error.message : String(error) })
  }
}

async function describe(dir: string, name: string, isDir: boolean, isLink: boolean): Promise<DirEntry> {
  const full = path.join(dir, name)
  try {
    // Symbolic links and junctions take the kind of their target.
    const info = await stat(full)
    const folder = isLink ? info.isDirectory() : isDir
    return {
      name,
      path: full,
      kind: folder ? 'folder' : 'file',
      size: folder ? null : info.size,
      mtime: info.mtimeMs,
      statError: null
    }
  } catch (error) {
    return {
      name,
      path: full,
      kind: isDir ? 'folder' : 'file',
      size: null,
      mtime: null,
      statError: toFailure(error, full).msg
    }
  }
}

export async function listDir(target: string, platform: NodeJS.Platform, limit = MAX_ENTRIES): Promise<ListResult> {
  try {
    const info = await stat(target)
    if (!info.isDirectory()) return failure('not_directory', target, 'errNotDirectory')
    const dirents = await readdir(target, { withFileTypes: true })
    const kept = dirents.slice(0, limit)
    const entries = await Promise.all(
      kept.map((d) => describe(target, d.name, d.isDirectory(), d.isSymbolicLink()))
    )
    return {
      ok: true,
      path: target,
      parent: parentOf(target, platform),
      entries,
      truncated: dirents.length > limit
    }
  } catch (error) {
    return toFailure(error, target)
  }
}

export type LaunchSpec = { command: string; args: string[] }

/** The command that opens in the default app or reveals in the file manager. */
export function launchSpec(platform: NodeJS.Platform, mode: 'open' | 'reveal', target: string): LaunchSpec {
  if (platform === 'win32') {
    return mode === 'open'
      ? { command: 'explorer.exe', args: [target] }
      : { command: 'explorer.exe', args: [`/select,${target}`] }
  }
  if (platform === 'darwin') {
    return mode === 'open' ? { command: 'open', args: [target] } : { command: 'open', args: ['-R', target] }
  }
  // Linux file managers have no common "reveal", so open the parent folder.
  return { command: 'xdg-open', args: [mode === 'open' ? target : path.posix.dirname(target)] }
}

/**
 * Starts a detached command and reports only failures to start it.
 * The exit code is ignored because explorer.exe returns 1 even on success.
 */
export function launch(spec: LaunchSpec): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(spec.command, spec.args, { detached: true, stdio: 'ignore', windowsHide: false })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

export type WorkspaceRow = { id: string; path: string; hostId: string | null }

/** The deepest workspace that contains target. Case-insensitive on Windows. */
export function workspaceFor(
  target: string,
  workspaces: readonly WorkspaceRow[],
  platform: NodeJS.Platform
): WorkspaceRow | null {
  const p = pathApi(platform)
  const norm = (s: string) => {
    const n = p.normalize(s).replace(/[\\/]+$/, '')
    return platform === 'win32' ? n.toLowerCase() : n
  }
  const t = norm(target)
  let best: WorkspaceRow | null = null
  for (const ws of workspaces) {
    if (ws.hostId !== null && ws.hostId !== 'local') continue
    const w = norm(ws.path)
    if (w === '' || !(t === w || t.startsWith(w + p.sep))) continue
    if (best === null || w.length > norm(best.path).length) best = ws
  }
  return best
}
