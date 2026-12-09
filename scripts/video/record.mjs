// Records the promo video: node scripts/video/record.mjs
// Drives the real panel code against the stand-in Orca (demo data), inside a mock Bot screen
// that floats at an angle, and records it with Playwright. Writes promo/worker-explorer.webm;
// promo/ is not committed.
import { build } from 'esbuild'
import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const shots = path.join(root, 'scripts/screenshots')
const out = path.join(root, 'promo')
const raw = path.join(out, 'raw')
const SIZE = { width: 1280, height: 720 }
const DESIGN = 'D:\\Shared\\design-assets'
const SCREENSHOTS = 'C:\\Users\\demo\\Pictures\\screenshots'
const DOCS = 'C:\\Users\\demo\\projects\\acme-web\\docs'

await build({
  entryPoints: [path.join(shots, 'entry.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  outfile: path.join(shots, 'panel.bundle.js'),
  logLevel: 'warning'
})
await rm(raw, { recursive: true, force: true })
await mkdir(raw, { recursive: true })

const browser = await chromium.launch({ channel: process.env.CHROMIUM_CHANNEL ?? 'msedge' })
const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir: raw, size: SIZE } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

const pause = (ms) => page.waitForTimeout(ms)
const stage = (fn, ...args) => page.evaluate(([f, a]) => window.stage[f](...a), [fn, args])
const panel = () => page.frameLocator('#panel')
const panelFrame = () => page.frame({ url: /frame\.html/ })
const row = (name) => panel().locator('.row', { hasText: new RegExp(`^${name.replace('.', '\\.')}$`) }).first()
const tab = (label) => panel().locator('.tab', { hasText: label }).first()
const button = (label) => panel().locator(`button[aria-label="${label}"]`)
const menuItem = (label) => panel().locator('.menu .item', { hasText: label }).first()

/** A point on an element inside the panel, mapped through the tilted window; or on the page itself. */
async function pointOf(target, dx, dy, onPage) {
  if (onPage) {
    const box = await target.boundingBox()
    return { x: box.x + box.width * dx, y: box.y + box.height * dy }
  }
  const p = await target.evaluate((el, [dx, dy]) => {
    const r = el.getBoundingClientRect()
    return { x: r.x + r.width * dx, y: r.y + r.height * dy }
  }, [dx, dy])
  return stage('mapPoint', p.x, p.y)
}

let cursor = { x: 640, y: 640 }
async function moveTo(target, { dx = 0.5, dy = 0.5, onPage = false } = {}) {
  cursor = await pointOf(target, dx, dy, onPage)
  await stage('cursorTo', cursor.x, cursor.y)
  await pause(750)
  await page.mouse.move(cursor.x, cursor.y)
}
async function click(target, options = {}) {
  await moveTo(target, options)
  await stage('ring', cursor.x, cursor.y)
  await page.mouse.click(cursor.x, cursor.y, { button: options.button ?? 'left', clickCount: options.clickCount ?? 1 })
  await pause(options.after ?? 600)
}
const caption = (c) => stage('caption', c)
async function waitForPanel() {
  await panel().locator('.row').first().waitFor()
  await pause(200)
}
async function camera(name, settle = 1500) {
  await stage('camera', name)
  await pause(settle)
}

await page.goto(`${pathToFileURL(path.join(here, 'stage.html')).href}`)
await waitForPanel()
await stage('cursorTo', cursor.x, cursor.y)

// 1. Intro: the Bot screen floats in.
await caption({
  eyebrow: 'Orca plugin',
  title: 'Worker Explorer',
  lead: 'A file explorer in the sidebar\nof Orca’s Bot screen.'
})
await pause(400)
await camera('drift', 2600)

// 2. Add folders from the Bot screen.
await caption({ eyebrow: 'Open any folder', title: 'Add folders\nwithout leaving\nthe chat', lead: 'Open a tab with ＋, then pick\na folder or type its path.' })
await camera('work', 1500)
await click(button('New tab (Ctrl+T)'), { after: 700 })
await click(panel().getByRole('button', { name: 'Choose Folder…' }), { after: 300 })
await stage('dialog', true)
await pause(700)
await click(page.locator('#pick-target'), { onPage: true, after: 200 })
await stage('selectInDialog')
await pause(400)
await click(page.locator('#pick-ok'), { onPage: true, after: 100 })
await stage('dialog', false)
await panelFrame().evaluate((p) => window.__demo.pick(p), DESIGN)
await pause(900)
await click(row('icons'), { after: 900 })

await click(button('New tab (Ctrl+T)'), { after: 500 })
await click(panel().locator('input.address'), { after: 200 })
await page.keyboard.type(SCREENSHOTS, { delay: 35 })
await pause(300)
await page.keyboard.press('Enter')
await pause(1400)

// 3. Browse in place.
await caption({ eyebrow: 'Browse', title: 'Expand folders\nin place', lead: 'Tabs keep each folder\none click away.' })
await click(tab('acme-web'), { after: 600 })
await click(row('src'))
await click(row('components'))
await click(row('App.tsx'), { after: 900 })

// 4. Pins
await caption({ eyebrow: 'Pins', title: 'Double-click\nto pin a tab', lead: 'Pinned folders show a pin and\nappear in every Worker Explorer.' })
await click(tab('design-assets'), { clickCount: 2, after: 1600 })
await click(tab('acme-web'), { after: 500 })

// 5. Right-click menu
await caption({ eyebrow: 'Right-click menu', title: 'Open files\nin your apps', lead: 'Default app or VS Code, reveal in\nFile Explorer, copy path, rename…' })
await click(row('README.md'), { after: 300 })
await click(row('README.md'), { button: 'right', after: 700 })
await moveTo(menuItem('Open With'))
await pause(700)
await moveTo(menuItem('VS Code'))
await pause(1100)
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await pause(300)

// 6. Drop to copy
await caption({ eyebrow: 'Drag & drop', title: 'Drop files in\nto copy them', lead: 'From File Explorer or Finder.\nNothing is ever overwritten.' })
const ghost = '<span>📄 report.pdf</span><span class="n">2</span>'
cursor = { x: 220, y: 650 }
await stage('cursorTo', cursor.x, cursor.y)
await stage('ghost', cursor.x, cursor.y, ghost)
await pause(500)
const docs = row('docs')
cursor = await pointOf(docs, 0.45, 0.5, false)
await stage('cursorTo', cursor.x, cursor.y)
await stage('ghost', cursor.x, cursor.y, ghost)
await pause(900)
await docs.evaluate((el) => {
  const dt = new DataTransfer()
  dt.items.add(new File(['demo'], 'report.pdf'))
  el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
})
await pause(1000)
await docs.evaluate((el) => el.closest('.tree').dispatchEvent(new DragEvent('dragleave', { bubbles: true })))
await stage('ghost', cursor.x, cursor.y, null)
await panelFrame().evaluate((p) => window.__demo.addFiles(p, ['report.pdf', 'roadmap.xlsx']), DOCS)
await pause(500)
await click(docs, { after: 1300 })

// 7. Theme
await caption({ eyebrow: 'Themes', title: 'Light, dark,\nor match Orca', lead: 'Pick it from the gear menu.' })
await click(button('Settings'), { after: 700 })
await click(menuItem('Dark'), { after: 100 })
await stage('setStageTheme', 'dark')
await pause(1600)

// 8. Languages
await caption({ eyebrow: '11 languages', title: 'Speaks\nyour language', lead: 'Follows Orca’s language setting.' })
for (const lang of ['ja', 'de', 'zh-CN', 'ko']) {
  await stage('reloadPanel', { theme: 'dark', lang })
  await waitForPanel()
  await click(row('README.md'), { button: 'right', after: 1200 })
  await page.keyboard.press('Escape')
}

// 9. Outro
await stage('cursorTo', 1400, 900)
await camera('far', 1200)
await stage('card', `
  <img src="../../assets/icon.png" alt="">
  <h1>Worker Explorer</h1>
  <p class="lead">Free and open source · Windows and macOS</p>
  <code>orca.dev/plugins/atoy0m0/orca-worker-explorer</code>`)
await pause(3800)

await context.close()
await browser.close()
if (errors.length) throw new Error(errors.join('\n'))

const [video] = await readdir(raw)
const target = path.join(out, 'worker-explorer.webm')
await rm(target, { force: true })
await rename(path.join(raw, video), target)
await rm(raw, { recursive: true, force: true })
console.log(`wrote ${path.relative(root, target)}`)
