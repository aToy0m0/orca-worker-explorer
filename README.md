# Worker Explorer for Orca

[Plugin page](https://orca.dev/plugins/atoy0m0/orca-worker-explorer) ·
[Get Orca](https://orca.dev) ·
[All Orca plugins](https://orca.dev/plugins)

![Worker Explorer in the Orca Bot sidebar](assets/cover.png)

An Explorer-style file browser for the right sidebar of Orca's Bot screen. Open any folder on your
computer, keep the folders you use as tabs, and work with files without leaving the Bot screen.

## Highlights

- **Folder tabs side by side.** Close a tab with its ×, add one with ＋, drag tabs to reorder.
  Tabs and expanded folders are kept after Orca restarts.
- **Pinned tabs.** Double-click a tab, or right-click it and choose **Pin tab**. A pinned tab shows
  a pin inside its folder icon and appears in every Worker Explorer, on every Bot screen. Double-click
  again, or choose **Unpin tab**, to unpin it.
- **Back, forward, up and refresh**, plus a path bar that accepts `~`, `%APPDATA%` and `$HOME`.
- **Open folders** by typing a path, picking one in the OS folder dialog, or dragging a folder
  row from the tree onto the tab row (opens it in a new tab).
- **Drag-and-drop copying.** Drop files or folders from File Explorer or Finder onto the list to
  copy them into the open folder, or onto a folder row to copy them into that folder. Existing items
  are never overwritten: copies get a "- Copy" name.
- **Right-click menu** modelled on Orca's own file tree: new file, new folder, copy path, copy
  relative path, duplicate, **Open With** (default app or VS Code), reveal in File Explorer / Finder,
  open in an Orca workspace, rename and delete (to the Recycle Bin / Trash, after a confirmation).
- **Follows Orca's language:** English, 简体中文, 繁體中文, 한국어, 日本語, Español, Français,
  Português (Brasil), Русский, Türkçe and Deutsch. Other languages fall back to English.
- **Theme:** follow Orca, or pick light or dark from the gear.
- **Windows and macOS.**

## Screenshots

![Folder tabs, pins, navigation and the tree](assets/screenshot-tabs.png)
*Folder tabs, pins, navigation and the tree (demo data).*

![Right-click menu with Open With](assets/screenshot-menu.png)
*Right-click menu with Open With (dark theme, demo data).*

![Drag-and-drop copying, theme and the folder picker](assets/screenshot-drop.png)
*Drag-and-drop copying, theme and the OS folder picker (demo data).*

![Tab menu](assets/screenshot-pin.png)
*Pin, unpin or close tabs from the tab menu (dark theme, demo data).*

## Install

Requires [Orca](https://orca.dev) on Windows or macOS.

- **From the plugin page:** open the
  [Worker Explorer page](https://orca.dev/plugins/atoy0m0/orca-worker-explorer) and follow its
  install steps.
- **In Orca:** open **Settings → Plugins**, choose **Add plugin → From a Git URL…**, and paste
  `https://github.com/aToy0m0/orca-worker-explorer`.
- **From a terminal:**

  ```sh
  orca plugin install aToy0m0/orca-worker-explorer
  ```

Orca shows the access below and asks you to approve it. Then open the right sidebar on the Bot
screen and choose **Worker Explorer**.

## Using it

| Action | How |
| --- | --- |
| Expand or collapse a folder | Click it, or press → / ← |
| Open a file | Double-click it (opens in the OS default app) |
| Open a file in VS Code | Right-click → Open With → VS Code |
| Open a folder in a new tab | Middle-click it, right-click → Open in New Tab, or drag it onto the tab row |
| Pin or unpin a tab | Double-click the tab, or right-click it |
| Copy files into a folder | Drop them from File Explorer / Finder onto the list or a folder row |
| Go to a path | Type it in the path bar and press Enter (Ctrl+L focuses it) |
| Pick a folder | The folder button right of the path bar, or Ctrl+O |
| Rename / delete | F2 / Delete (macOS: Enter / ⌘⌫) |
| Copy path / relative path | Alt+Shift+C / Ctrl+Alt+Shift+C |
| New tab / close tab | Ctrl+T / Ctrl+W |

"Open in Orca" is the only action that leaves the Bot screen: it switches to the Orca workspace
that contains the item and opens a file in Orca's editor.

## Access and safety

Worker Explorer runs as a `trusted-worker` plugin: a small Node.js worker reads folders and runs
the OS tools for you, with your user account's access. It asks Orca for:

- `storage:own` — remember tabs, pinned tabs, expanded folders and the theme
- `workspace:read` — find which Orca workspace contains a path (for "Open in Orca")
- `workspace:write` — open that workspace and the file in Orca

It makes no network requests. New files and folders, renames, duplicates and dropped copies never
overwrite existing items; delete moves items to the Recycle Bin / Trash. Paths are passed to OS
tools as arguments or environment variables, never pasted into a command line.

On Windows it uses PowerShell for the folder dialog, the clipboard and the Recycle Bin. On macOS
it uses `osascript` (`choose folder`, Finder for the Trash) and `pbcopy`; the first move to the
Trash may ask you to allow controlling Finder. VS Code is found through `code` on your `PATH`
(Windows) or in `/Applications` (macOS). Linux is not supported yet: those actions say so.

## Limits

- Orca's panels receive only the names and contents of items dragged in from other apps, not
  their paths. That is why dropping from File Explorer or Finder copies, and dropping onto the tab
  row explains this and opens the folder dialog instead.
- Orca's built-in editor and browser tabs on the Bot screen cannot be opened by plugins, so files
  open in the default app, in VS Code, or in an Orca workspace.
- One folder lists at most 1,000 items.

## Develop

```sh
npm install
orca plugin types          # writes the Orca API types to .orca/ (needed by typecheck)
npm run typecheck
orca plugin test .
orca plugin dev load .     # Orca reloads it when files change
npm run screenshots        # rebuilds assets/*.png from demo data (uses Edge; set CHROMIUM_CHANNEL elsewhere)
npm run promo              # records promo/worker-explorer.webm from the same demo data
```

Translations live in `src/i18n/`. `en.ts` holds the keys; a test checks that every language has
the same keys and placeholders.

## License

MIT
