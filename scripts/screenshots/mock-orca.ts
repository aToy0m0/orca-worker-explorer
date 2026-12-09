// A stand-in for Orca used for screenshots. It returns made-up folders (demo data)
// and never touches the real file system. Set the UI language with ?lang= (English by default).
import type { DirEntry, ListResult } from '../../src/protocol'

const params = new URLSearchParams(location.search)
const theme = params.get('theme') === 'dark' ? 'dark' : 'light'

const ROOT = 'C:\\Users\\demo\\projects\\acme-web'
const DOCS = 'C:\\Users\\demo\\Documents\\notes'
const DOWNLOADS = 'C:\\Users\\demo\\Downloads'
const DESIGN = 'D:\\Shared\\design-assets'
const SCREENSHOTS = 'C:\\Users\\demo\\Pictures\\screenshots'
// ?tabs=two starts with fewer tabs, so the promo video can add folders.
const twoTabs = params.get('tabs') === 'two'
const day = (d: number, h = 10, m = 0) => new Date(2026, 10, d, h, m).getTime()

type Node = { [name: string]: Node | number }
const tree: Record<string, Node> = {
  [ROOT]: {
    '.github': { workflows: { 'ci.yml': 1 } },
    docs: { 'architecture.md': 1, 'setup.md': 1 },
    public: { 'favicon.svg': 1, 'og-image.png': 1 },
    src: {
      components: { 'Button.tsx': 1, 'Header.tsx': 1, 'Sidebar.tsx': 1 },
      pages: { 'Home.tsx': 1, 'Settings.tsx': 1 },
      'App.tsx': 1,
      'main.tsx': 1,
      'styles.css': 1
    },
    '.gitignore': 1,
    'package.json': 1,
    'README.md': 1,
    'tsconfig.json': 1,
    'vite.config.ts': 1
  },
  [DOCS]: { 'meeting-2026-11-20.md': 1, 'ideas.md': 1, 'screenshots': { 'draft.png': 1 } },
  [DOWNLOADS]: { 'brand-kit': { 'logo.svg': 1 }, 'invoice-2026-11.pdf': 1, 'release-notes.md': 1, 'wallpaper.png': 1 },
  [DESIGN]: { icons: { 'app.svg': 1, 'tray.svg': 1 }, mockups: { 'home.fig': 1 }, 'brand-guide.pdf': 1, 'palette.json': 1 },
  [SCREENSHOTS]: { 'bot-chat.png': 1, 'release-1.png': 1, 'release-2.png': 1, 'settings.png': 1 }
}

function find(path: string): Node | null {
  for (const [base, node] of Object.entries(tree)) {
    if (path === base) return node
    if (path.startsWith(base + '\\')) {
      let cur: Node | number = node
      for (const part of path.slice(base.length + 1).split('\\')) {
        if (typeof cur === 'number' || !(part in cur)) return null
        cur = cur[part]
      }
      return typeof cur === 'number' ? null : cur
    }
  }
  return null
}

function list(path: string): ListResult {
  const node = find(path)
  if (node === null) return { ok: false, code: 'not_found', msg: { key: 'errNotFound' }, path }
  let i = 0
  const entries = Object.entries(node).map(([name, v]): DirEntry => ({
    name,
    path: `${path}\\${name}`,
    kind: typeof v === 'number' ? 'file' : 'folder',
    size: typeof v === 'number' ? 2048 : null,
    mtime: day(20 - (i++ % 9), 9 + i),
    statError: null
  }))
  return { ok: true, path, parent: path.slice(0, path.lastIndexOf('\\')), entries, truncated: false }
}

const storage: Record<string, unknown> = {
  tabs: {
    version: 1,
    activeId: 'a',
    tabs: [
      { id: 'c', history: [DOWNLOADS], index: 0 },
      { id: 'a', history: ['C:\\Users\\demo\\projects', ROOT], index: 1 },
      ...(twoTabs ? [] : [{ id: 'b', history: [DOCS], index: 0 }])
    ]
  },
  pins: [{ id: 'c', path: DOWNLOADS }],
  expanded: { a: params.get('expand') === 'none' ? [] : [`${ROOT}\\src`, `${ROOT}\\src\\components`] },
  theme: 'orca'
}

const ok = { ok: true }
const answers: Record<string, (input: { path?: string; parent?: string; name?: string }) => unknown> = {
  'fs.list': ({ path }) => list(path ?? ''),
  'fs.home': () => ({ path: 'C:\\Users\\demo' }),
  // Waits for the promo video to choose a folder in its stand-in dialog.
  'fs.pickFolder': () => new Promise((resolve) => { demo.pick = (path: string | null) => resolve({ ok: true, path }) }),
  'fs.openDefault': () => ok,
  'fs.openWith': () => ok,
  'fs.apps': () => ({ apps: [{ id: 'vscode', name: 'VS Code' }] }),
  'fs.reveal': () => ok,
  'fs.copyText': () => ok,
  'orca.openInWorkspace': () => ok
}

const orca = {
  locale: params.get('lang') ?? 'en',
  plugin: {
    request: async (name: string, input: never) => {
      const answer = answers[name]
      if (!answer) throw new Error(`demo: ${name} is not mocked`)
      return answer(input)
    },
    on: () => ({ dispose() {} })
  },
  storage: {
    get: async (key: string) => storage[key] ?? null,
    set: async (key: string, value: unknown) => void (storage[key] = value),
    delete: async (key: string) => void delete storage[key],
    keys: async () => Object.keys(storage),
    onDidChange: () => ({ dispose() {} })
  }
}
Object.assign(globalThis, { orca })

// Used by the promo video: puts files into a demo folder, as a drop from another app would,
// then lets the panel reload (it reloads when its window gets focus).
const demo = {
  pick: (_path: string | null) => {},
  addFiles(folder: string, names: string[]) {
    const node = find(folder)
    if (node === null) throw new Error(`demo: no folder ${folder}`)
    for (const name of names) node[name] = 1
    window.dispatchEvent(new Event('focus'))
  }
}
Object.assign(globalThis, { __demo: demo })

// Stands in for the theme variables Orca passes to the frame.
const palette = theme === 'dark'
  ? { background: '#18181b', foreground: '#ececef', 'muted-foreground': '#a1a1aa', accent: '#2a2a30', 'accent-foreground': '#fafafa', border: '#2f2f35', popover: '#222226', 'popover-foreground': '#ececef', ring: '#71717a', destructive: '#f87171' }
  : { background: '#fafafa', foreground: '#18181b', 'muted-foreground': '#71717a', accent: '#e9e9ec', 'accent-foreground': '#18181b', border: '#e4e4e7', popover: '#ffffff', 'popover-foreground': '#18181b', ring: '#a1a1aa', destructive: '#dc2626' }
const rootStyle = document.documentElement.style
for (const [k, v] of Object.entries(palette)) rootStyle.setProperty(`--orca-${k}`, v)
rootStyle.setProperty('--orca-font-sans', '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif')
rootStyle.setProperty('--orca-font-mono', 'Consolas, monospace')
document.documentElement.classList.add(theme)
