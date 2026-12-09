// Reading dropped items.
// Orca panels run in an isolated frame, so they do not receive the original paths of items
// dropped from other apps (only names and contents). Drops from outside therefore copy the contents instead of opening.

/** The item path carried when a Worker Explorer row is dragged. */
export const INTERNAL_PATH = 'application/x-worker-explorer-path'

export type DroppedFile = { kind: 'file'; rel: string; file: File }
export type DroppedFolder = { kind: 'folder'; rel: string }
/** One dropped item and its contents (for a folder, the folders and files inside, by rel path). */
export type DroppedItem = { name: string; kind: 'file' | 'folder'; file: File | null; children: (DroppedFile | DroppedFolder)[] }

export const isInternalDrag = (dt: DataTransfer | null) => dt?.types.includes(INTERNAL_PATH) === true
export const isExternalDrag = (dt: DataTransfer | null) => dt?.types.includes('Files') === true && !isInternalDrag(dt)

/**
 * Call synchronously inside the drop event (the DataTransfer is unreadable after it).
 * Returns null, failing the whole drop, if any item cannot be read.
 */
export function droppedEntries(dt: DataTransfer): FileSystemEntry[] | null {
  const entries = Array.from(dt.items, (item) => (item.kind === 'file' ? item.webkitGetAsEntry() : null))
  return entries.length > 0 && entries.every((e) => e !== null) ? (entries as FileSystemEntry[]) : null
}

const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject))

/** Reads all of a folder (readEntries may not return everything in one call). */
async function readAll(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader()
  const out: FileSystemEntry[] = []
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
    if (batch.length === 0) return out
    out.push(...batch)
  }
}

async function walk(dir: FileSystemDirectoryEntry, prefix: string, out: (DroppedFile | DroppedFolder)[]): Promise<void> {
  for (const entry of await readAll(dir)) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory) {
      out.push({ kind: 'folder', rel })
      await walk(entry as FileSystemDirectoryEntry, rel, out)
    } else {
      out.push({ kind: 'file', rel, file: await fileOf(entry as FileSystemFileEntry) })
    }
  }
}

export async function readDropped(entry: FileSystemEntry): Promise<DroppedItem> {
  if (!entry.isDirectory) return { name: entry.name, kind: 'file', file: await fileOf(entry as FileSystemFileEntry), children: [] }
  const children: (DroppedFile | DroppedFolder)[] = []
  await walk(entry as FileSystemDirectoryEntry, '', children)
  return { name: entry.name, kind: 'folder', file: null, children }
}

/** How much of a file goes to the worker per request (before base64). */
export const CHUNK_BYTES = 256 * 1024

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}
