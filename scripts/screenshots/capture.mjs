// Builds the images for the plugin page: node scripts/screenshots/capture.mjs
// Runs the real panel code against a stand-in Orca (demo data) and captures it with Playwright.
import { build } from 'esbuild'
import { mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const assets = path.join(root, 'assets')

await build({
  entryPoints: [path.join(here, 'entry.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  outfile: path.join(here, 'panel.bundle.js'),
  logLevel: 'warning'
})
await mkdir(assets, { recursive: true })

const stage = (q) => `${pathToFileURL(path.join(here, 'stage.html')).href}?${new URLSearchParams(q)}`
const LIMITS = { 'cover.png': 1024 * 1024, 'icon.png': 256 * 1024 }
const SHOT_LIMIT = 1536 * 1024

// Uses the Edge that ships with Windows to avoid extra downloads (set CHROMIUM_CHANNEL on other systems).
const browser = await chromium.launch({ channel: process.env.CHROMIUM_CHANNEL ?? 'msedge' })
try {
  async function shoot(file, q, size, scale, act) {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: scale })
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(stage(q))
    const panel = page.frameLocator('#panel')
    await panel.locator('.row').first().waitFor()
    if (act) await act(panel, page)
    await page.waitForTimeout(250)
    const out = path.join(assets, file)
    await page.screenshot({ path: out })
    await page.close()
    if (errors.length) throw new Error(`${file}: ${errors.join('\n')}`)
    const bytes = (await stat(out)).size
    const limit = LIMITS[file] ?? SHOT_LIMIT
    console.log(`${file}  ${size.width * scale}x${size.height * scale}  ${(bytes / 1024).toFixed(0)} KB${bytes > limit ? '  <- over the limit' : ''}`)
    if (bytes > limit) throw new Error(`${file} is larger than the ${limit / 1024} KB limit`)
  }
  const row = (panel, name) => panel.locator('.row', { hasText: new RegExp(`^${name.replace('.', '\\.')}$`) }).first()

  await shoot('cover.png', { scene: 'cover', theme: 'light' }, { width: 1600, height: 1000 }, 1,
    (p) => row(p, 'App.tsx').click())
  await shoot('screenshot-tabs.png', { scene: 'tabs', theme: 'light' }, { width: 1280, height: 800 }, 1.5,
    (p) => row(p, 'Header.tsx').click())
  await shoot('screenshot-menu.png', { scene: 'menu', theme: 'dark' }, { width: 1280, height: 800 }, 1.5,
    async (p) => {
      const r = row(p, 'README.md')
      await r.click()
      await r.click({ button: 'right' })
      await p.locator('.menu .item', { hasText: 'Open With' }).hover()
    })
  await shoot('screenshot-drop.png', { scene: 'drop', theme: 'light', expand: 'none' }, { width: 1280, height: 800 }, 1.5,
    async (p) => {
      // A drag in progress (a folder row lit up as the copy target) and the gear's theme menu.
      await row(p, 'docs').evaluate((el) => el.classList.add('drop-target'))
      await p.locator('button[aria-label="Settings"]').click()
    })
  await shoot('screenshot-pin.png', { scene: 'pin', theme: 'dark' }, { width: 1280, height: 800 }, 1.5,
    (p) => p.locator('.tab.pinned').click({ button: 'right' }))

  // Icon: a folder with tabs on a rounded square.
  const icon = await browser.newPage({ viewport: { width: 256, height: 256 } })
  await icon.setContent(`<body style="margin:0;background:transparent">
    <svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs>
      <rect x="8" y="8" width="240" height="240" rx="56" fill="url(#g)"/>
      <path d="M58 92a14 14 0 0 1 14-14h34l14 16h64a14 14 0 0 1 14 14v68a14 14 0 0 1-14 14H72a14 14 0 0 1-14-14z" fill="#fde68a"/>
      <path d="M58 112h140v64a14 14 0 0 1-14 14H72a14 14 0 0 1-14-14z" fill="#fbbf24"/>
      <rect x="146" y="60" width="52" height="22" rx="7" fill="#ffffff" opacity=".9"/>
      <rect x="88" y="60" width="52" height="22" rx="7" fill="#ffffff" opacity=".55"/>
    </svg></body>`)
  await icon.screenshot({ path: path.join(assets, 'icon.png'), omitBackground: true })
  await icon.close()
  console.log(`icon.png  256x256  ${((await stat(path.join(assets, 'icon.png'))).size / 1024).toFixed(0)} KB`)
} finally {
  await browser.close()
}
