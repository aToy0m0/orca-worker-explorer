// English text. This file defines the keys; every other language must have the same keys.
// Placeholders such as {name} must use the same names in every language.

export const en = {
  // Toolbar and tabs
  back: 'Back (Alt+←)',
  forward: 'Forward (Alt+→)',
  up: 'Up one level (Alt+↑)',
  refresh: 'Refresh (F5)',
  pathLabel: 'Folder path',
  pathPlaceholder: 'Type a folder path and press Enter',
  chooseFolder: 'Choose a folder to open',
  settings: 'Settings',
  newTab: 'New tab (Ctrl+T)',
  newTabTitle: 'New tab',
  closeTab: 'Close tab',
  pinTab: 'Pin tab',
  unpinTab: 'Unpin tab',
  pinnedTip: '{path}\nPinned: shown in every Worker Explorer. Double-click to unpin.',
  unpinnedTip: '{path}\nDouble-click to pin.',

  // Right-click menu
  open: 'Open',
  openInNewTab: 'Open in New Tab',
  newFile: 'New File',
  newFolder: 'New Folder',
  copyPath: 'Copy Path',
  copyRelativePath: 'Copy Relative Path',
  duplicate: 'Duplicate',
  openWithApp: 'Open with Default App',
  openWith: 'Open With',
  defaultApp: 'Default App',
  revealExplorer: 'Reveal in File Explorer',
  revealFinder: 'Reveal in Finder',
  openInOrca: 'Open in Orca (switches screens)',
  rename: 'Rename',
  delete: 'Delete',
  refreshMenu: 'Refresh',

  // Gear menu
  theme: 'Theme',
  themeOrca: 'Match Orca',
  themeLight: 'Light',
  themeDark: 'Dark',
  openFolderHeading: 'Open folder',
  chooseFolderMenu: 'Choose Folder…',
  chooseFolderNewTab: 'Choose Folder in New Tab…',

  // Delete confirmation
  cancel: 'Cancel',
  trashButtonWin: 'Move to Recycle Bin',
  trashButtonMac: 'Move to Trash',
  trashConfirmWin: 'Move “{name}” to the Recycle Bin?',
  trashConfirmMac: 'Move “{name}” to the Trash?',

  // Tree
  loading: 'Loading…',
  noFolder: 'No folder open',
  noFolderDetail: 'Type a path above or choose a folder.',
  chooseFolderButton: 'Choose Folder…',
  folderEmpty: 'This folder is empty',
  subfolderEmpty: 'Empty folder',
  truncated: 'Showing only the first {count} items',
  nameLabel: 'Name',

  // Status line
  pathCopied: 'Copied path: {path}',
  relativePathCopied: 'Copied relative path: {path}',
  noRelativePath: 'This item is outside the tab’s folder, so there is no relative path.',
  trashed: 'Moved to trash: {name}',
  saveFailed: 'Could not save settings: {detail}',
  startFailed: 'Worker Explorer could not start: {detail}',
  workerUnreachable: 'Could not reach the plugin worker ({detail})',
  dropOpenUnavailable: 'Orca does not give plugins the path of items dragged in from other apps, so “{name}” cannot be opened this way. Choose the folder in the dialog instead.',
  dropNoEntries: 'The dropped items could not be read.',
  copying: 'Copying {done}/{total}: {name}',
  copied: 'Copied {count} item(s) to {folder}',
  readFailed: 'Could not read “{name}”: {detail}',
  pinsUnreadable: 'The saved pinned tabs could not be read, so they were not loaded.',

  // Failures from the worker
  errEmptyPath: 'Enter a path',
  errEnvMissing: 'Environment variable not set: {names}',
  errNotAbsolute: 'Enter a full path (for example {example})',
  errNotFound: 'Not found',
  errNotDirectory: 'Not a folder',
  errAccessDenied: 'Access denied',
  errIo: 'Operation failed: {detail}',
  errEmptyName: 'Enter a name',
  errDotName: 'This name cannot be used',
  errBadChars: 'Names cannot contain any of these characters: \\ / : * ? " < > |',
  errTrailing: 'Names cannot end with a period or a space',
  errReserved: 'This name is reserved by Windows',
  errExists: 'An item with this name already exists',
  errCopyNamesTaken: 'All {count} copy names are already taken',
  errBadRelative: 'A dropped item has a path that leaves the target folder',
  errUnsupported: 'This feature is available only on Windows and macOS',
  errCommandFailed: 'The command failed (exit code {code}){detail}',
  errLaunch: 'Could not run the command: {detail}',
  errAppMissing: '{app} was not found on this computer',
  errOutsideWorkspace: 'Not inside a workspace registered in Orca',

  // Text passed to the worker
  copyWord: 'Copy',
  pickerTitle: 'Choose a folder to open in Worker Explorer'
}

export type MessageKey = keyof typeof en
export type Messages = Record<MessageKey, string>
