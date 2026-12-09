// Create, rename, duplicate and copy dropped items. Nothing is ever overwritten: an existing name fails with already_exists or gets a new name.
import { appendFile, cp, mkdir, rename, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { failure, toFailure } from './fs-service'
import type { ActionResult, EntryKind, FsFailure, PathResult } from './protocol'

const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f]/
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

/** Whether the name also works on Windows. Returns a failure with the reason when it does not. */
export function checkName(name: string): FsFailure | null {
  if (name.trim() === '') return failure('invalid_name', name, 'errEmptyName')
  if (name === '.' || name === '..') return failure('invalid_name', name, 'errDotName')
  if (FORBIDDEN.test(name)) return failure('invalid_name', name, 'errBadChars')
  if (/[. ]$/.test(name)) return failure('invalid_name', name, 'errTrailing')
  if (RESERVED.test(name)) return failure('invalid_name', name, 'errReserved')
  return null
}

const exists = async (p: string) => stat(p).then(() => true, () => false)
const isExists = (error: unknown) => (error as NodeJS.ErrnoException).code === 'EEXIST'
const alreadyExists = (target: string): FsFailure => failure('already_exists', target, 'errExists')

export async function createFile(parent: string, name: string): Promise<PathResult> {
  const bad = checkName(name)
  if (bad) return bad
  const target = path.join(parent, name)
  try {
    await writeFile(target, '', { flag: 'wx' })
    return { ok: true, path: target }
  } catch (error) {
    return isExists(error) ? alreadyExists(target) : toFailure(error, target)
  }
}

export async function createFolder(parent: string, name: string): Promise<PathResult> {
  const bad = checkName(name)
  if (bad) return bad
  const target = path.join(parent, name)
  try {
    await mkdir(target)
    return { ok: true, path: target }
  } catch (error) {
    return isExists(error) ? alreadyExists(target) : toFailure(error, target)
  }
}

/** Changes only the name, inside the same folder. */
export async function renameEntry(source: string, name: string): Promise<PathResult> {
  const bad = checkName(name)
  if (bad) return bad
  const target = path.join(path.dirname(source), name)
  if (target === source) return { ok: true, path: source }
  // Allow case-only renames: on Windows the target looks like it already exists because it is the same item.
  const caseOnly = target.toLowerCase() === source.toLowerCase()
  if (!caseOnly && (await exists(target))) return alreadyExists(target)
  try {
    await rename(source, target)
    return { ok: true, path: target }
  } catch (error) {
    return toFailure(error, source)
  }
}

/** "name - Copy.ext", "name - Copy (2).ext", as File Explorer does. copyWord is "Copy" in the UI language. */
export function duplicateName(name: string, isFolder: boolean, attempt: number, copyWord: string): string {
  const ext = isFolder ? '' : path.extname(name)
  const base = ext === '' || ext === name ? name : name.slice(0, -ext.length)
  const suffix = attempt === 1 ? ` - ${copyWord}` : ` - ${copyWord} (${attempt})`
  return `${base}${suffix}${ext === name ? '' : ext}`
}

const MAX_DUPLICATE_ATTEMPTS = 100
const namesTaken = (target: string): FsFailure =>
  failure('already_exists', target, 'errCopyNamesTaken', { count: MAX_DUPLICATE_ATTEMPTS })

export async function duplicateEntry(source: string, copyWord: string): Promise<PathResult> {
  let isFolder: boolean
  try {
    isFolder = (await stat(source)).isDirectory()
  } catch (error) {
    return toFailure(error, source)
  }
  for (let attempt = 1; attempt <= MAX_DUPLICATE_ATTEMPTS; attempt++) {
    const target = path.join(path.dirname(source), duplicateName(path.basename(source), isFolder, attempt, copyWord))
    if (await exists(target)) continue
    try {
      await cp(source, target, { recursive: true, errorOnExist: true, force: false })
      return { ok: true, path: target }
    } catch (error) {
      return toFailure(error, source)
    }
  }
  return namesTaken(source)
}

// ---- Copying dropped items ----
// The panel can read only the contents of dropped items (not their original paths), so
// create the target first, then write the folders and files inside it one by one.

/** Creates the copy target inside parent. If the name is taken, uses "name - Copy". */
export async function importStart(parent: string, name: string, kind: EntryKind, copyWord: string): Promise<PathResult> {
  const bad = checkName(name)
  if (bad) return bad
  for (let attempt = 0; attempt <= MAX_DUPLICATE_ATTEMPTS; attempt++) {
    const target = path.join(parent, attempt === 0 ? name : duplicateName(name, kind === 'folder', attempt, copyWord))
    try {
      if (kind === 'folder') await mkdir(target)
      else await writeFile(target, '', { flag: 'wx' })
      return { ok: true, path: target }
    } catch (error) {
      if (!isExists(error)) return toFailure(error, target)
    }
  }
  return namesTaken(path.join(parent, name))
}

/** Resolves rel inside root. Fails on parts that are not valid names (such as ..). '' is root itself. */
export function resolveInside(root: string, rel: string): { ok: true; path: string } | FsFailure {
  const parts = rel === '' ? [] : rel.split(/[\\/]/)
  if (parts.some((part) => checkName(part) !== null)) return failure('invalid_name', rel, 'errBadRelative')
  return { ok: true, path: path.join(root, ...parts) }
}

/** Creates a folder, or appends base64 data to a file (creating the file if needed). */
export async function importPut(root: string, rel: string, kind: EntryKind, data: string): Promise<ActionResult> {
  const inside = resolveInside(root, rel)
  if (!inside.ok) return inside
  try {
    if (kind === 'folder') {
      await mkdir(inside.path, { recursive: true })
    } else {
      await mkdir(path.dirname(inside.path), { recursive: true })
      await appendFile(inside.path, Buffer.from(data, 'base64'))
    }
    return { ok: true }
  } catch (error) {
    return toFailure(error, inside.path)
  }
}
