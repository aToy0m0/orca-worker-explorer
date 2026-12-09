// OS features (folder dialog, clipboard, trash) on Windows and macOS.
// Paths and text are never put into the command; they go through environment variables or stdin.
import { spawn } from 'node:child_process'
import { failure } from './fs-service'
import type { ActionResult, FsFailure, PickResult } from './protocol'

type RunResult = { code: number | null; stdout: string; stderr: string }

export type Runner = (
  command: string,
  args: string[],
  options: { env?: Record<string, string>; stdin?: string }
) => Promise<RunResult>

/** Runs a command, waits for it to exit and returns its output. */
export const runCommand: Runner = (command, args, options) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...options.env },
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (d: string) => (stdout += d))
    child.stderr.setEncoding('utf8').on('data', (d: string) => (stderr += d))
    child.once('error', reject)
    child.once('close', (code) => resolve({ code, stdout, stderr }))
    child.stdin.end(options.stdin ?? '')
  })

const unsupported = (): FsFailure => failure('unsupported', '', 'errUnsupported')

function commandFailed(r: RunResult, target = ''): FsFailure {
  const detail = (r.stderr || r.stdout).trim().split(/\r?\n/).slice(-3).join(' ')
  return failure('io_error', target, 'errCommandFailed', { code: String(r.code), detail: detail ? `: ${detail}` : '' })
}

const powershell = (script: string, env: Record<string, string> = {}, stdin?: string) =>
  ({ command: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', script], env, stdin })

// ---- Folder dialog ----

/** The modern Windows folder dialog (IFileOpenDialog + FOS_PICKFOLDERS). */
const WINDOWS_PICKER = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Language CSharp -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
public static class WxPicker {
  [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")] class FileOpenDialogRcw {}
  [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IFileDialog {
    [PreserveSig] int Show(IntPtr parent);
    void SetFileTypes(uint c, IntPtr f); void SetFileTypeIndex(uint i); void GetFileTypeIndex(out uint i);
    void Advise(IntPtr p, out uint c); void Unadvise(uint c);
    void SetOptions(uint fos); void GetOptions(out uint fos);
    void SetDefaultFolder(IShellItem psi); void SetFolder(IShellItem psi);
    void GetFolder(out IShellItem ppsi); void GetCurrentSelection(out IShellItem ppsi);
    void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string n); void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string n);
    void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string t); void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string t);
    void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string t); void GetResult(out IShellItem ppsi);
  }
  [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItem {
    void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv); void GetParent(out IShellItem ppsi);
    void GetDisplayName(uint sigdn, [MarshalAs(UnmanagedType.LPWStr)] out string name);
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, ref Guid riid, out IShellItem item);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  public static string Pick(string initial, string title) {
    IFileDialog dlg = (IFileDialog)new FileOpenDialogRcw();
    dlg.SetOptions(0x20 | 0x40 | 0x800); // PICKFOLDERS | FORCEFILESYSTEM | PATHMUSTEXIST
    dlg.SetTitle(title);
    if (!String.IsNullOrEmpty(initial) && Directory.Exists(initial)) {
      Guid iid = typeof(IShellItem).GUID; IShellItem item;
      SHCreateItemFromParsingName(initial, IntPtr.Zero, ref iid, out item);
      dlg.SetFolder(item);
    }
    int hr = dlg.Show(GetForegroundWindow());
    if (hr == unchecked((int)0x800704C7)) return null; // cancelled
    Marshal.ThrowExceptionForHR(hr);
    IShellItem result; dlg.GetResult(out result);
    string picked; result.GetDisplayName(0x80058000, out picked); // SIGDN_FILESYSPATH
    return picked;
  }
}
'@
$picked = [WxPicker]::Pick($env:WX_INITIAL, $env:WX_TITLE)
if ($null -ne $picked) { [Console]::Out.Write($picked) }
`

/** macOS choose folder. Cancelling is osascript error -128. */
const MAC_PICKER = `
on run argv
  set prompt to item 2 of argv
  try
    if (count of argv) > 0 and item 1 of argv is not "" then
      set picked to choose folder with prompt prompt default location (POSIX file (item 1 of argv))
    else
      set picked to choose folder with prompt prompt
    end if
  on error number -128
    return ""
  end try
  return POSIX path of picked
end run`

export async function pickFolder(platform: NodeJS.Platform, initial: string | null, title: string, run: Runner = runCommand): Promise<PickResult> {
  if (platform === 'win32') {
    const spec = powershell(WINDOWS_PICKER, { WX_INITIAL: initial ?? '', WX_TITLE: title })
    const r = await run(spec.command, spec.args, { env: spec.env })
    if (r.code !== 0) return commandFailed(r)
    return { ok: true, path: r.stdout.trim() === '' ? null : r.stdout.trim() }
  }
  if (platform === 'darwin') {
    const r = await run('osascript', ['-e', MAC_PICKER, initial ?? '', title], {})
    if (r.code !== 0) return commandFailed(r)
    // POSIX path of ends folders with /, so strip it (but keep the root).
    const picked = r.stdout.trim().replace(/(.)\/$/, '$1')
    return { ok: true, path: picked === '' ? null : picked }
  }
  return unsupported()
}

// ---- Clipboard ----

export async function copyText(platform: NodeJS.Platform, text: string, run: Runner = runCommand): Promise<ActionResult> {
  if (platform === 'win32') {
    const spec = powershell(
      '[Console]::InputEncoding = [Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())',
      {},
      text
    )
    const r = await run(spec.command, spec.args, { env: spec.env, stdin: spec.stdin })
    return r.code === 0 ? { ok: true } : commandFailed(r)
  }
  if (platform === 'darwin') {
    const r = await run('pbcopy', [], { stdin: text, env: { LANG: 'en_US.UTF-8' } })
    return r.code === 0 ? { ok: true } : commandFailed(r)
  }
  return unsupported()
}

// ---- Trash ----

const WINDOWS_TRASH = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic
$p = $env:WX_TARGET
if (Test-Path -LiteralPath $p -PathType Container) {
  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin')
} else {
  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin')
}`

const MAC_TRASH = `
on run argv
  tell application "Finder" to delete (POSIX file (item 1 of argv) as alias)
end run`

export async function moveToTrash(platform: NodeJS.Platform, target: string, run: Runner = runCommand): Promise<ActionResult> {
  if (platform === 'win32') {
    const spec = powershell(WINDOWS_TRASH, { WX_TARGET: target })
    const r = await run(spec.command, spec.args, { env: spec.env })
    return r.code === 0 ? { ok: true } : commandFailed(r, target)
  }
  if (platform === 'darwin') {
    const r = await run('osascript', ['-e', MAC_TRASH, target], {})
    return r.code === 0 ? { ok: true } : commandFailed(r, target)
  }
  return unsupported()
}
