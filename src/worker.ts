// The plugin worker. It answers the panel's plugin.request calls. To work with folders
// without leaving the Bot screen, all file operations and OS integration happen here with Node APIs.
// Failures are returned as keys, untranslated (the worker does not know Orca's UI language).
import { stat } from 'node:fs/promises'
import os from 'node:os'
import type { OrcaWorkerApi } from 'orca/worker'
import { availableApps, vscodeLauncher } from './apps'
import { createFile, createFolder, duplicateEntry, importPut, importStart, renameEntry } from './file-ops'
import { expandInput, failure, launch, launchSpec, listDir, toFailure, workspaceFor, type PathEnv } from './fs-service'
import { copyText, moveToTrash, pickFolder } from './os-tools'
import type { ActionResult, FsFailure } from './protocol'

const pathEnv = (): PathEnv => ({ platform: process.platform, home: os.homedir(), env: process.env })

/** Expands the input to an absolute path before running. Returns the failure if it cannot. */
async function withPath<T>(input: string, run: (path: string) => Promise<T>): Promise<T | FsFailure> {
  const expanded = expandInput(input, pathEnv())
  return expanded.ok ? run(expanded.path) : expanded
}

async function runLaunch(orca: OrcaWorkerApi, mode: 'open' | 'reveal', target: string): Promise<ActionResult> {
  try {
    await stat(target)
    await launch(launchSpec(process.platform, mode, target))
    return { ok: true }
  } catch (error) {
    orca.log(`${mode} failed for ${target}: ${String(error)}`)
    return toFailure(error, target)
  }
}

/** Opens in VS Code (the only app for now). Fails with a reason when it is not found. */
async function openWithVsCode(orca: OrcaWorkerApi, target: string): Promise<ActionResult> {
  const launcher = await vscodeLauncher(pathEnv())
  if (launcher === null) return failure('not_found', target, 'errAppMissing', { app: 'VS Code' })
  try {
    await stat(target)
    await launch(launcher(target))
    return { ok: true }
  } catch (error) {
    orca.log(`open with VS Code failed for ${target}: ${String(error)}`)
    return toFailure(error, target)
  }
}

async function openInWorkspace(orca: OrcaWorkerApi, target: string): Promise<ActionResult> {
  let isFile: boolean
  try {
    isFile = (await stat(target)).isFile()
  } catch (error) {
    return toFailure(error, target)
  }
  const { workspaces } = await orca.host.call('workspace.list')
  const ws = workspaceFor(target, workspaces, process.platform)
  if (ws === null) return failure('outside_workspace', target, 'errOutsideWorkspace')
  await orca.host.call('workspace.open', { workspaceId: ws.id })
  if (isFile) await orca.host.call('editor.open', { workspaceId: ws.id, path: target })
  return { ok: true }
}

/** Turns a failure to start an OS command (command not found and so on) into a failure with the cause. */
async function guarded<T>(orca: OrcaWorkerApi, feature: string, run: () => Promise<T>): Promise<T | FsFailure> {
  try {
    return await run()
  } catch (error) {
    orca.log(`${feature} failed: ${String(error)}`)
    return failure('io_error', '', 'errLaunch', { detail: String(error) })
  }
}

export default function activate(orca: OrcaWorkerApi): void {
  const platform = process.platform
  const handle = orca.panels.handle.bind(orca.panels)

  handle('fs.home', () => ({ path: os.homedir() }))
  handle('fs.list', ({ path }) => withPath(path, (p) => listDir(p, platform)))
  handle('fs.pickFolder', ({ initial, title }) => guarded(orca, 'pick folder', () => pickFolder(platform, initial, title)))
  handle('fs.openDefault', ({ path }) => withPath(path, (p) => runLaunch(orca, 'open', p)))
  handle('fs.reveal', ({ path }) => withPath(path, (p) => runLaunch(orca, 'reveal', p)))
  handle('fs.apps', async () => ({ apps: await availableApps(pathEnv()) }))
  handle('fs.openWith', ({ path }) => withPath(path, (p) => openWithVsCode(orca, p)))
  handle('fs.copyText', ({ text }) => guarded(orca, 'copy text', () => copyText(platform, text)))
  handle('fs.createFile', ({ parent, name }) => withPath(parent, (p) => createFile(p, name)))
  handle('fs.createFolder', ({ parent, name }) => withPath(parent, (p) => createFolder(p, name)))
  handle('fs.rename', ({ path, name }) => withPath(path, (p) => renameEntry(p, name)))
  handle('fs.duplicate', ({ path, copyWord }) => withPath(path, (p) => duplicateEntry(p, copyWord)))
  handle('fs.importStart', ({ parent, name, kind, copyWord }) => withPath(parent, (p) => importStart(p, name, kind, copyWord)))
  handle('fs.importPut', ({ root, rel, kind, data }) => withPath(root, (p) => importPut(p, rel, kind, data)))
  handle('fs.trash', ({ path }) => withPath(path, (p) => guarded(orca, 'move to trash', () => moveToTrash(platform, p))))
  handle('orca.openInWorkspace', ({ path }) => withPath(path, (p) => openInWorkspace(orca, p)))
}
