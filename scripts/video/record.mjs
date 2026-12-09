// Records the promo video: node scripts/video/record.mjs
// Drives the real panel code against the stand-in Orca (demo data) and records it with Playwright.
// Writes promo/worker-explorer.webm; promo/ is not committed.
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
const row = (name) => panel().locator('.row', { hasText: new RegExp(`^${name.replace('.', '\\.')}$`) }).first()
const tab = (label) => panel().locator('.tab', { hasText: label }).first()

let cursor = { x: 640, y: 600 }
async function moveTo(target, { dx = 0.5, dy = 0.5 } = {}) {
  const box = await target.boundingBox()
  if (box === null) throw new Error('target is not visible')
  cursor = { x: box.x + box.width * dx, y: box.y + box.height * dy }
  await stage('cursorTo', cursor.x, cursor.y)
  await pause(750)
  await page.mouse.move(cursor.x, cursor.y)
  return cursor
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

await page.goto(`${pathToFileURL(path.join(here, 'stage.html')).href}`)
await waitForPanel()
await stage('cursorTo', cursor.x, cursor.y)

// 1. Intro
await caption({
  eyebrow: 'Orca plugin',
  title: 'Worker Explorer',
  lead: 'Browse any folder on your computer\nwithout leaving the Bot screen.'
})
await pause(2600)

// 2. Browse
await caption({ eyebrow: 'Browse', title: 'Expand folders\nin place', lead: 'Like Orca’s file tree, for any folder.' })
await click(row('components'))
await click(row('docs'))
await click(row('architecture.md'), { after: 900 })

// 3. Tabs
await caption({ eyebrow: 'Tabs', title: 'Keep folders\nin tabs', lead: 'Switch between projects, notes\nand downloads in one click.' })
await click(tab('notes'), { after: 900 })
await click(tab('Downloads'), { after: 900 })
await click(tab('acme-web'), { after: 700 })

// 4. Pins
await caption({ eyebrow: 'Pins', title: 'Double-click\nto pin a tab', lead: 'Pinned folders show a pin and\nappear in every Worker Explorer.' })
await click(tab('notes'), { clickCount: 2, after: 1600 })
await click(tab('acme-web'), { after: 600 })

// 5. Right-click menu
await caption({ eyebrow: 'Right-click menu', title: 'Open with\nyour apps', lead: 'Default app or VS Code, reveal in\nFile Explorer, copy path, rename…' })
await click(row('README.md'), { after: 400 })
await click(row('README.md'), { button: 'right', after: 700 })
await moveTo(panel().locator('.menu .item', { hasText: 'Open With' }))
await pause(700)
await moveTo(panel().locator('.menu .item', { hasText: 'VS Code' }))
await pause(1100)
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await pause(400)

// 6. Drop to copy
await caption({ eyebrow: 'Drag & drop', title: 'Drop files in\nto copy them', lead: 'From File Explorer or Finder.\nNothing is ever overwritten.' })
const ghost = '<span>📄 report.pdf</span><span class="n">2</span>'
cursor = { x: 260, y: 620 }
await stage('cursorTo', cursor.x, cursor.y)
await stage('ghost', cursor.x, cursor.y, ghost)
await pause(500)
const docs = row('docs')
const box = await docs.boundingBox()
cursor = { x: box.x + box.width * 0.4, y: box.y + box.height / 2 }
await stage('cursorTo', cursor.x, cursor.y)
await stage('ghost', cursor.x, cursor.y, ghost)
await pause(900)
await docs.evaluate((el) => {
  const dt = new DataTransfer()
  dt.items.add(new File(['demo'], 'report.pdf'))
  el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
})
await pause(1100)
await docs.evaluate((el) => el.closest('.tree').dispatchEvent(new DragEvent('dragleave', { bubbles: true })))
await stage('ghost', cursor.x, cursor.y, null)
await page.frame({ url: /frame\.html/ }).evaluate(() =>
  window.__demo.addFiles('C:\\Users\\demo\\projects\\acme-web\\docs', ['report.pdf', 'roadmap.xlsx']))
await pause(1800)

// 7. Theme
await caption({ eyebrow: 'Themes', title: 'Light, dark,\nor match Orca', lead: 'Pick it from the gear menu.' })
await click(panel().locator('button[aria-label="Settings"]'), { after: 700 })
await click(panel().locator('.menu .item', { hasText: 'Dark' }), { after: 200 })
await stage('setStageTheme', 'dark')
await pause(1600)

// 8. Languages
await caption({ eyebrow: '11 languages', title: 'Speaks\nyour language', lead: 'Follows Orca’s language setting.' })
for (const lang of ['ja', 'de', 'zh-CN', 'ko']) {
  await stage('reloadPanel', { theme: 'dark', lang })
  await waitForPanel()
  await click(row('README.md'), { button: 'right', after: 1300 })
  await page.keyboard.press('Escape')
}

// 9. Outro
await stage('cursorTo', 1400, 900)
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
