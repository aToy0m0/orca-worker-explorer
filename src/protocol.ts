// The contract between the panel and the worker. Both src/panel/*.ts and src/worker.ts read these declarations.
// The worker returns failures as a key and placeholders (Msg); the panel shows them in Orca's language.
import type { AppId, AppInfo } from './apps'
import type { Msg } from './i18n'

export type EntryKind = 'folder' | 'file'

/** One item in a folder. */
export type DirEntry = {
  name: string
  path: string
  kind: EntryKind
  /** Size in bytes. null for folders and items whose stat failed. */
  size: number | null
  /** Modified time (epoch ms). null for items whose stat failed. */
  mtime: number | null
  /** Why stat failed, or null on success. */
  statError: Msg | null
}

export type FsErrorCode =
  | 'invalid_path'
  | 'invalid_name'
  | 'not_found'
  | 'not_directory'
  | 'already_exists'
  | 'access_denied'
  | 'outside_workspace'
  | 'unsupported'
  | 'io_error'

/** An expected failure (not found, no permission and so on). The panel shows it. */
export type FsFailure = { ok: false; code: FsErrorCode; msg: Msg; path: string }

export type ListSuccess = {
  ok: true
  path: string
  /** The parent folder. null at a drive or file system root. */
  parent: string | null
  entries: DirEntry[]
  /** true when the list was cut at the item limit. */
  truncated: boolean
}

export type ListResult = ListSuccess | FsFailure
export type ActionResult = { ok: true } | FsFailure
/** The result of create, rename or duplicate. path is the resulting item. */
export type PathResult = { ok: true; path: string } | FsFailure
/** The folder dialog result. path is null when cancelled. */
export type PickResult = { ok: true; path: string | null } | FsFailure

declare module 'orca' {
  interface PluginRequests {
    /** Expands the typed path (including ~ and %VAR%) and returns the folder's contents. */
    'fs.list': { input: { path: string }; output: ListResult }
    /** The home folder, shown at first start. */
    'fs.home': { output: { path: string } }
    /** The OS folder dialog. */
    'fs.pickFolder': { input: { initial: string | null; title: string }; output: PickResult }
    /** Opens in the OS default app. */
    'fs.openDefault': { input: { path: string }; output: ActionResult }
    /** Apps found on this computer that can appear under "Open With". */
    'fs.apps': { output: { apps: AppInfo[] } }
    /** Opens with the given app. */
    'fs.openWith': { input: { path: string; app: AppId }; output: ActionResult }
    /** Reveals and selects the item in the OS file manager. */
    'fs.reveal': { input: { path: string }; output: ActionResult }
    /** Puts text on the OS clipboard. */
    'fs.copyText': { input: { text: string }; output: ActionResult }
    'fs.createFile': { input: { parent: string; name: string }; output: PathResult }
    'fs.createFolder': { input: { parent: string; name: string }; output: PathResult }
    'fs.rename': { input: { path: string; name: string }; output: PathResult }
    /** Creates "name - Copy" in the same folder. copyWord is "Copy" in the UI language. */
    'fs.duplicate': { input: { path: string; copyWord: string }; output: PathResult }
    /**
     * Creates the target for a dropped item inside parent (an empty file or folder).
     * A taken name becomes "name - Copy"; nothing is ever overwritten.
     */
    'fs.importStart': { input: { parent: string; name: string; kind: EntryKind; copyWord: string }; output: PathResult }
    /** Inside a root made by importStart, creates the folder rel or appends base64 data to the file rel. */
    'fs.importPut': { input: { root: string; rel: string; kind: EntryKind; data: string }; output: ActionResult }
    /** Moves to the trash. */
    'fs.trash': { input: { path: string }; output: ActionResult }
    /** Switches to the Orca workspace containing the path and opens a file in the editor. This leaves the Bot screen. */
    'orca.openInWorkspace': { input: { path: string }; output: ActionResult }
  }
}
