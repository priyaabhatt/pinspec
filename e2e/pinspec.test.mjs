// End-to-end tests: load the built extension into Chromium and drive it on
// the dev pages. Run with `npm run test:e2e` (builds first).
//
// Uses the Chromium that Playwright installs (`npx playwright-core install
// chromium`), or the one at PINSPEC_CHROMIUM if set.

import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const root = fileURLToPath(new URL('..', import.meta.url))
let server, origin, ctx, worker, tmp

before(async () => {
  // Serve dev/ over http.
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' }
  server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '') || 'index.html'
    try {
      const body = readFileSync(join(root, 'dev', path))
      res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  origin = `http://127.0.0.1:${server.address().port}`

  // A copy of the build with host access, so tests can inject without
  // clicking the toolbar icon (which activeTab needs).
  tmp = mkdtempSync(join(tmpdir(), 'pinspec-e2e-'))
  const ext = join(tmp, 'ext')
  cpSync(join(root, 'dist'), ext, { recursive: true })
  const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'))
  manifest.host_permissions = ['<all_urls>']
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest))

  const exe = process.env.PINSPEC_CHROMIUM
  ctx = await chromium.launchPersistentContext(join(tmp, 'profile'), {
    ...(exe ? { executablePath: exe } : { channel: 'chromium' }),
    headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--headless=new'],
    viewport: { width: 1100, height: 700 },
  })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
  worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'))
})

after(async () => {
  await ctx?.close()
  server?.close()
  if (tmp) rmSync(tmp, { recursive: true, force: true })
})

async function open(path = '/', init) {
  const page = await ctx.newPage()
  if (init) await page.addInitScript(init)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (d) => {
    errors.push(`page dialog: ${d.message()}`)
    d.dismiss()
  })
  await page.goto(origin + path)
  // Inject into this page's tab: the newest one on the test server.
  await worker.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({ url: url + '/*' })
    const tab = tabs.sort((a, b) => b.id - a.id)[0]
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
  }, origin)
  await page.waitForTimeout(300)
  const ui = (sel) => page.locator('pinspec-ui').locator(sel)
  return { page, ui, errors }
}

async function hoverAt(page, x, y) {
  await page.mouse.move(x - 4, y - 4)
  await page.mouse.move(x, y)
  await page.waitForTimeout(120)
}

async function pick(page, ui, selector, dx = 0.5, dy = 0.5) {
  const b = await page.locator(selector).first().boundingBox()
  const x = b.x + b.width * dx
  const y = b.y + b.height * dy
  await hoverAt(page, x, y)
  await page.mouse.click(x, y)
  await ui('img[alt=Before]').waitFor({ timeout: 20_000 })
}

/** Tick a property in the { } picker, close it, and type its after value. */
async function addRow(page, ui, prop, value) {
  await ui('button[aria-label="Add CSS property"]').click()
  await page.waitForTimeout(200)
  await page.keyboard.type(prop)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  await page.keyboard.type(value)
  await page.waitForTimeout(100)
}

/** The Copy button, found by its visible name; it's aria-disabled (still focusable) until there's something to copy. */
const copyButton = (page) => page.locator('pinspec-ui').getByRole('button', { name: 'Copy', exact: true })
const copyDisabled = async (page) => (await copyButton(page).getAttribute('aria-disabled')) === 'true'

async function key(page, k) {
  await page.keyboard.press(k)
  await page.waitForTimeout(120)
}

/** The selected element in the hover label's breadcrumb, e.g. "button.btn". */
async function selected(page) {
  return page.evaluate(() => document.querySelector('pinspec-ui').shadowRoot.querySelector('.font-mono .font-semibold')?.textContent)
}

describe('pin flow', () => {
  test('select, annotate, add CSS, copy, and restore the page', async () => {
    const { page, ui, errors } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await page.keyboard.type('make it wider')

    await addRow(page, ui, 'width', '350px')
    await addRow(page, ui, 'border-radius', '8px')
    await addRow(page, ui, 'color', '#6b7280')

    // Tailwind and shadcn tokens read from the page.
    assert.deepEqual(await ui('.text-highlight').allTextContents(), ['w-88 (352px)', 'rounded-lg', 'text-muted-foreground'])
    // Before values are written the way the image writes them: the element's
    // class for its radius, the token class for its colour, raw for a width
    // no class sets.
    const befores = await ui('input[placeholder=after]').evaluateAll((inputs) =>
      inputs.map((i) => i.parentElement.querySelectorAll('span')[1].textContent),
    )
    assert.deepEqual(befores, ['232px', 'rounded-sm', 'text-background'])
    // Live preview applies the snapped value.
    assert.equal(await page.locator('button.btn').evaluate((e) => getComputedStyle(e).width), '352px')

    await copyButton(page).click()
    await page.waitForTimeout(2500)
    const png = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read()
      const bytes = new Uint8Array(await (await item.getType('image/png')).arrayBuffer())
      return Array.from(bytes.slice(0, 24))
    })
    assert.deepEqual(png.slice(0, 8), [137, 80, 78, 71, 13, 10, 26, 10], 'clipboard holds a PNG')
    const width = (png[16] << 24) | (png[17] << 16) | (png[18] << 8) | png[19]
    assert.equal(width, 2400, 'composed image is 1200px at 2x')

    // The pin is gone and the page is back as it was.
    assert.equal(await ui('textarea').count(), 0)
    assert.equal(await page.locator('button.btn').evaluate((e) => getComputedStyle(e).width), '232px')
    assert.equal(await page.locator('button.btn').getAttribute('style'), null)
    assert.deepEqual(errors, [])
    await page.close()
  })

  test('picker lists non-default styles with token names and the class list', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await ui('button[aria-label="Add CSS property"]').click()
    await page.waitForTimeout(300)
    const entries = await ui('[role=checkbox]').allTextContents()
    assert.ok(entries.includes('width232px'))
    assert.ok(entries.includes('background-color' + 'bg-primary'), 'colour shown as its class, same as the image')
    assert.ok(entries.includes('border-radius' + 'rounded-sm'), "the element's own class names its radius")
    assert.ok(!entries.some((e) => e.startsWith('outline-color')), 'outline colour hidden without an outline')
    assert.deepEqual(await ui('.rounded.bg-muted').allTextContents(), ['btn', 'inline-flex', 'items-center', 'rounded-sm'])
    await page.close()
  })

  test('a typo is flagged in the card and kept out of the live preview', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await page.keyboard.type('wider')
    await addRow(page, ui, 'width', '350pz')
    // The problem is linked to the input it describes, and announced politely as you type.
    const input = ui('input[aria-label="width after"]')
    assert.equal(await input.getAttribute('aria-invalid'), 'true')
    assert.equal(await ui(`[id="${await input.getAttribute('aria-describedby')}"]`).textContent(), 'Not a valid width')
    assert.equal(await page.locator('button.btn').evaluate((e) => getComputedStyle(e).width), '232px')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    await page.keyboard.type('px')
    await page.waitForTimeout(100)
    assert.equal(await input.getAttribute('aria-invalid'), null)
    assert.equal(await page.locator('button.btn').evaluate((e) => getComputedStyle(e).width), '352px')
    await page.close()
  })

  test('cancelling selection keeps the draft for the next element', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await page.keyboard.type('keep me')
    await ui('button[aria-label="Select an element"]').click() // Remove: back to selecting
    await key(page, 'Escape') // cancel selecting
    assert.equal(await ui('textarea').count(), 0)
    await ui('button[aria-label="Select an element"]').click()
    await pick(page, ui, 'button.btn-ghost')
    assert.equal(await ui('textarea').inputValue(), 'keep me')
    await page.close()
  })

  test('copy waits for something to hand off, and a comment is optional', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    assert.equal(await copyDisabled(page), true)
    await page.keyboard.type('x')
    assert.equal(await copyDisabled(page), false)
    await page.keyboard.press('Backspace')
    assert.equal(await copyDisabled(page), true)
    await addRow(page, ui, 'width', '350px')
    assert.equal(await copyDisabled(page), false, 'a CSS change is enough without a comment')
    await page.close()
  })
})

describe('pasting', () => {
  // Dictation apps paste with ⌘V. Many web apps cancel or swallow every paste
  // for their own editor; pinspec must still get it. Each script runs before
  // pinspec is injected, as a page's own handlers would.
  const pageHandlers = {
    'a page that cancels pastes': `document.addEventListener('paste', (e) => e.preventDefault(), true)`,
    'a page that swallows pastes': `document.addEventListener('paste', (e) => { e.preventDefault(); e.stopImmediatePropagation() }, true)`,
    'a page that cancels pastes on the window first': `window.addEventListener('paste', (e) => e.preventDefault(), true)`,
  }

  /** Wait until `fn` returns `want`, failing with the last value after 3s. */
  async function until(fn, want) {
    let got
    for (const end = Date.now() + 3000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) {
      got = await fn()
      if (got === want) return
    }
    assert.equal(got, want)
  }

  async function copyImage(page) {
    await page.evaluate(async () => {
      const c = document.createElement('canvas')
      c.width = c.height = 8
      const png = await new Promise((r) => c.toBlob(r, 'image/png'))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    })
  }

  for (const [name, script] of Object.entries(pageHandlers)) {
    test(`dictated text lands in the comment on ${name}`, async () => {
      const { page, ui } = await open('/', script)
      await pick(page, ui, 'button.btn', 0.25)
      await page.evaluate(() => navigator.clipboard.writeText('make it wider'))
      await page.keyboard.press('ControlOrMeta+V')
      await until(() => ui('textarea').inputValue(), 'make it wider')
      await page.close()
    })
  }

  test('a pasted image goes to the After slot on a page that swallows pastes', async () => {
    const { page, ui } = await open('/', pageHandlers['a page that swallows pastes'])
    await pick(page, ui, 'button.btn', 0.25)
    await copyImage(page)
    await page.keyboard.press('ControlOrMeta+V')
    await ui('img[alt=After]').waitFor({ timeout: 5000 })
    assert.equal(await ui('textarea').inputValue(), '')
    await page.close()
  })

  test('a pasted image goes to the After slot while the { } picker is open', async () => {
    const { page, ui } = await open('/', pageHandlers['a page that swallows pastes'])
    await pick(page, ui, 'button.btn', 0.25)
    await ui('button[aria-label="Add CSS property"]').click()
    await page.waitForTimeout(200)
    await copyImage(page)
    await page.keyboard.press('ControlOrMeta+V')
    await ui('img[alt=After]').waitFor({ timeout: 5000 })
    await page.close()
  })
})

describe('styles', () => {
  // Tailwind utilities that set --tw-* variables (shadows, rings, translate)
  // must survive the shadow-root build step, and border colours the base rule.
  test('the toolbar and card float on a shadow, and the toolbar is dark', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    const style = (sel) =>
      page.evaluate((sel) => {
        const cs = getComputedStyle(document.querySelector('pinspec-ui').shadowRoot.querySelector(sel))
        return { shadow: cs.boxShadow, bg: cs.backgroundColor, border: cs.borderTopColor }
      }, sel)
    const toolbar = await style('.cursor-grab')
    const card = await style('[tabindex="-1"].shadow-float')
    for (const s of [toolbar, card]) assert.match(s.shadow, /0px 16px 40px -8px/)
    assert.match(toolbar.bg, /oklch\(0\.205/)
    assert.doesNotMatch(toolbar.border, /oklch\(0\.922/, 'the toolbar border is not the light theme border')
    await page.close()
  })
})

describe('slots', () => {
  test('✕ empties Before, a paste fills it, and Select on page fills After', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await page.keyboard.type('x')
    await ui('img[alt=Before]').hover()
    await ui('button[aria-label="Clear before image"]').click()
    assert.equal(await ui('img[alt=Before]').count(), 0)
    assert.equal(await copyDisabled(page), true, 'Copy waits for a Before')

    // A pasted image fills the empty Before first.
    await page.evaluate(async () => {
      const c = document.createElement('canvas')
      c.width = c.height = 8
      const png = await new Promise((r) => c.toBlob(r, 'image/png'))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    })
    await page.keyboard.press('ControlOrMeta+V')
    await ui('img[alt=Before]').waitFor({ timeout: 5000 })
    assert.equal(await ui('img[alt=After]').count(), 0)
    assert.equal(await copyDisabled(page), false)

    // Select on page hides the card; a drag fills After and brings it back.
    await ui('button:has-text("Select on page")').click()
    await page.waitForTimeout(200)
    assert.equal(await ui('textarea').count(), 0, 'the card is set aside while selecting')
    const row = await page.locator('.activity li').first().boundingBox()
    await page.mouse.move(row.x + 10, row.y + 5)
    await page.mouse.down()
    await page.mouse.move(row.x + 60, row.y + 20, { steps: 3 })
    await page.mouse.move(row.x + 160, row.y + 40, { steps: 3 })
    await page.mouse.up()
    await ui('img[alt=After]').waitFor({ timeout: 20_000 })
    assert.equal(await ui('textarea').inputValue(), 'x', 'the comment survives')
    await page.close()
  })

  test('double-clicking Select on page waits for a real pick, and Backspace after ✕ keeps the pin', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await ui('button:has-text("Select on page")').dblclick()
    await page.waitForTimeout(400)
    assert.equal(await ui('img[alt=After]').count(), 0, 'the second click did not pick')
    await key(page, 'Escape')
    await ui('textarea').waitFor({ timeout: 5000 })
    await ui('img[alt=Before]').hover()
    await ui('button[aria-label="Clear before image"]').click()
    await page.keyboard.type('ab')
    await page.keyboard.press('Backspace')
    assert.equal(await ui('textarea').inputValue(), 'a', 'focus went to the comment')
    assert.equal(await ui('textarea').count(), 1, 'the pin is still open')
    await page.close()
  })

  test('Esc while selecting for a slot goes back to the card unchanged', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await ui('button:has-text("Select on page")').click()
    await page.waitForTimeout(150)
    await key(page, 'Escape')
    await ui('textarea').waitFor({ timeout: 5000 })
    assert.equal(await ui('img[alt=Before]').count(), 1)
    assert.equal(await ui('img[alt=After]').count(), 0)
    await page.close()
  })
})

describe('layout stays put', () => {
  // Nothing in the card should move unless the person moved it (see the fix-layout-shift checklist).
  const rect = (page, sel) =>
    page.evaluate((sel) => {
      const r = document.querySelector('pinspec-ui').shadowRoot.querySelector(sel).getBoundingClientRect()
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) }
    }, sel)

  test('the card keeps its side while the comment grows', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, '.activity li:nth-child(4)', 0.1)
    const el = await page.locator('.activity li:nth-child(4)').boundingBox()
    const before = await rect(page, '[tabindex="-1"]')
    const below = before.top >= el.y + el.height
    for (let i = 0; i < 6; i++) {
      await page.keyboard.type(`line ${i}`)
      await page.keyboard.press('Shift+Enter')
    }
    const after = await rect(page, '[tabindex="-1"]')
    // It grows away from the element: the edge facing the element doesn't move.
    if (below) assert.equal(after.top, before.top, 'the card stays below, top edge fixed')
    else assert.equal(after.bottom, before.bottom, 'the card stays above, bottom edge fixed')
    assert.equal(await page.evaluate(() => scrollY), 0, 'typing never scrolls the page')
    await page.close()
  })

  test('a CSS row keeps its height as its hint or problem appears', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await addRow(page, ui, 'width', '')
    const empty = await rect(page, '.font-mono.text-xs')
    await page.keyboard.type('350px')
    assert.equal((await rect(page, '.font-mono.text-xs')).height, empty.height, 'with a snap hint')
    await page.keyboard.type('z')
    assert.equal((await rect(page, '.font-mono.text-xs')).height, empty.height, 'with a problem')
    await page.close()
  })

  test('ticks in the { } picker wait until it closes, so its list never moves under the pointer', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await ui('button[aria-label="Add CSS property"]').click()
    await page.waitForTimeout(200)
    const list = () => ui('[role=checkbox]').first().boundingBox()
    const at = await list()
    await ui('[role=checkbox]').first().click()
    assert.deepEqual(await list(), at)
    assert.equal(await ui('input[placeholder=after]').count(), 0, 'no row yet')
    await page.keyboard.press('Escape')
    await ui('input[placeholder=after]').waitFor({ timeout: 2000 })
    await page.close()
  })
})

describe('keyboard and pointer', () => {
  test('a focused button shows its focus ring', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await ui('button[aria-label="Add CSS property"]').focus()
    const shadow = await ui('button[aria-label="Add CSS property"]').evaluate((b) => getComputedStyle(b).boxShadow)
    assert.notEqual(shadow, 'none', 'ring-* utilities resolve inside the shadow root')
    await page.close()
  })

  test('↓ and ↵ pick an element without a mouse; Esc gives focus back to the toolbar', async () => {
    const { page, ui } = await open('/')
    await key(page, 'ArrowDown')
    assert.ok(await selected(page), 'the keys start from the middle of the screen')
    await key(page, 'Enter')
    await ui('img[alt=Before]').waitFor({ timeout: 20_000 })
    await key(page, 'Escape')
    assert.equal(await page.evaluate(() => document.querySelector('pinspec-ui').shadowRoot.activeElement?.getAttribute('aria-label')), 'Select an element')
    await page.close()
  })

  test('the toolbar drags with the main button only and stays on screen when the window shrinks', async () => {
    const { page, ui } = await open('/')
    const bar = ui('.cursor-grab')
    const start = await bar.boundingBox()
    const edge = { x: start.x + 3, y: start.y + start.height / 2 }
    await page.mouse.move(edge.x, edge.y)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(edge.x - 200, edge.y - 200, { steps: 4 })
    await page.mouse.up({ button: 'right' })
    assert.deepEqual(await bar.boundingBox(), start, 'a right-button drag does nothing')
    await page.mouse.move(edge.x, edge.y)
    await page.mouse.down()
    await page.mouse.move(1080, 680, { steps: 6 })
    await page.mouse.up()
    await page.setViewportSize({ width: 600, height: 400 })
    await page.waitForTimeout(200)
    const after = await bar.boundingBox()
    assert.ok(after.x + after.width <= 600 && after.y + after.height <= 400, `toolbar at ${after.x},${after.y} is on screen`)
    await page.close()
  })

  test('the { } picker moves through properties with the arrow keys', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    await ui('button[aria-label="Add CSS property"]').click()
    await page.waitForTimeout(200)
    await key(page, 'ArrowDown')
    await key(page, 'ArrowDown')
    const focused = () => page.evaluate(() => document.querySelector('pinspec-ui').shadowRoot.activeElement?.getAttribute('role'))
    assert.equal(await focused(), 'checkbox')
    await key(page, 'Space')
    assert.equal(await ui('[role=checkbox][aria-checked=true]').count(), 1)
    await page.close()
  })
})

describe('selection', () => {
  test('icons select as one svg, overlays are skipped, ↑ and ↓ move through the tree', async () => {
    const { page } = await open('/')
    const icon = await page.locator('.icon-btn svg').boundingBox()
    await hoverAt(page, icon.x + icon.width / 2, icon.y + icon.height / 2)
    assert.equal(await selected(page), 'svg')

    const title = await page.locator('h1.title').boundingBox()
    await hoverAt(page, title.x + 40, title.y + title.height / 2)
    assert.equal(await selected(page), 'h1.title', 'the invisible overlay above the heading is skipped')

    await key(page, 'ArrowUp')
    assert.equal(await selected(page), 'div.card')
    await key(page, 'ArrowDown')
    assert.equal(await selected(page), 'h1.title')

    const btn = await page.locator('button.btn').boundingBox()
    await hoverAt(page, btn.x + btn.width + 4, btn.y + btn.height / 2)
    assert.equal(await selected(page), 'div.row')
    await key(page, 'ArrowDown')
    assert.equal(await selected(page), 'button.btn')
    await page.close()
  })
})

describe('capture', () => {
  test('dragging draws a box, and Before is exactly that box', async () => {
    const { page, ui } = await open('/')
    const card = await page.locator('div.card').first().boundingBox()
    const from = { x: card.x + 20, y: card.y + 10 }
    const to = { x: card.x + 220, y: card.y + 90 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 40, from.y + 20, { steps: 4 })
    await page.mouse.move(to.x, to.y, { steps: 4 })
    await page.mouse.up()
    await ui('img[alt=Before]').waitFor({ timeout: 20_000 })
    const [w, h] = await ui('img[alt=Before]').evaluate((i) => [i.naturalWidth, i.naturalHeight])
    const dpr = await page.evaluate(() => devicePixelRatio)
    assert.ok(Math.abs(w - 200 * dpr) <= dpr && Math.abs(h - 80 * dpr) <= dpr, `Before is ${w}×${h} for a 200×80 box`)
    assert.equal(await ui('button[aria-label="Add CSS property"]').count(), 0, 'no CSS rows for a box')
    await page.close()
  })

  test('a tiny drag is a click, and a drag released over the toolbar still ends', async () => {
    const { page, ui } = await open('/')
    const btn = await page.locator('button.btn').first().boundingBox()
    await page.mouse.move(btn.x + 20, btn.y + 10)
    await page.mouse.down()
    await page.mouse.move(btn.x + 40, btn.y + 12, { steps: 3 })
    await page.mouse.up()
    await ui('img[alt=Before]').waitFor({ timeout: 20_000 })
    assert.equal(await ui('button[aria-label="Add CSS property"]').count(), 1, 'a 20×2 drag picks the element')

    await ui('button[aria-label="Select an element"]').click()
    const card = await page.locator('div.card').first().boundingBox()
    const bar = await ui('.cursor-grab').boundingBox()
    await page.mouse.move(card.x + 20, card.y + 10)
    await page.mouse.down()
    await page.mouse.move(card.x + 120, card.y + 80, { steps: 3 })
    await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2, { steps: 3 })
    await page.mouse.up()
    await ui('img[alt=Before]').waitFor({ timeout: 20_000 })
    assert.equal(await ui('button[aria-label="Add CSS property"]').count(), 0, 'the box was picked')
    await page.close()
  })

  test('Before is exactly the selected element, with nothing around it', async () => {
    const { page, ui } = await open('/')
    await pick(page, ui, 'button.btn', 0.25)
    const [w, h] = await ui('img[alt=Before]').evaluate((i) => [i.naturalWidth, i.naturalHeight])
    const r = await page.locator('button.btn').evaluate((e) => e.getBoundingClientRect().toJSON())
    const dpr = await page.evaluate(() => devicePixelRatio)
    assert.ok(Math.abs(w - r.width * dpr) <= dpr && Math.abs(h - r.height * dpr) <= dpr, `Before is ${w}×${h} for a ${r.width}×${r.height} element`)
    await page.close()
  })

  test('elements taller than the viewport are stitched in full and scroll is restored', async () => {
    const { page, ui } = await open('/')
    await page.evaluate(() => window.scrollTo(0, 300))
    const li = await page.locator('.activity li').nth(3).boundingBox()
    await hoverAt(page, li.x + 40, li.y + 10)
    await key(page, 'ArrowUp')
    await key(page, 'ArrowUp')
    const cssHeight = await page.locator('.activity').evaluate((e) => e.getBoundingClientRect().height)
    await page.mouse.click(li.x + 40, li.y + 10)
    await ui('img[alt=Before]').waitFor({ timeout: 20_000 })
    const [, h] = await ui('img[alt=Before]').evaluate((i) => [i.naturalWidth, i.naturalHeight])
    const dpr = await page.evaluate(() => devicePixelRatio)
    assert.ok(Math.abs(h - cssHeight * dpr) <= 2 * dpr, `stitched height ${h} for a ${cssHeight}px element`)
    assert.equal(await page.evaluate(() => window.scrollY), 300)
    assert.equal(await page.locator('.topbar').getAttribute('style'), null, 'sticky header restored')
    await page.close()
  })
})

describe('custom tokens', () => {
  test('a non-Tailwind site snaps to its own token names', async () => {
    const { page, ui } = await open('/custom-tokens.html')
    await pick(page, ui, '.cta', 0.2)
    await page.keyboard.type('more padding')
    await addRow(page, ui, 'padding-left', '18px')
    await addRow(page, ui, 'border-radius', '7px')
    await addRow(page, ui, 'background-color', '#2563eb')
    assert.deepEqual(await ui('.text-highlight').allTextContents(), ['var(--space-4) (16px)', 'var(--rounded-md) (8px)', 'var(--brand-primary)'])
    await page.close()
  })
})
