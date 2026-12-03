// Runs the extension's macOS steps for real, outside Raycast: draw the handoff
// image with Cocoa (JXA through osascript), then read it back off the clipboard.
// CI runs this on a macOS runner; locally: npx tsx scripts/check-draw.ts [out-dir]

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { drawHandoff, pasteImage, pointSize } from '../src/macos'

const out = resolve(process.argv[2] ?? 'draw-check')
mkdirSync(out, { recursive: true })

/** A sample picture of a given size, made from a system icon with sips. */
function sample(name: string, width: number, height: number) {
  const path = join(out, `${name}.png`)
  const icon = '/System/Applications/Calculator.app/Contents/Resources/AppIcon.icns'
  execFileSync('/usr/bin/sips', ['-s', 'format', 'png', '-z', String(height), String(width), icon, '--out', path], { stdio: 'ignore' })
  return path
}

const cases = [
  { name: 'pair-with-comment', before: sample('before', 600, 160), after: sample('after', 900, 300), comment: 'make the cards line up' },
  { name: 'before-only', before: sample('solo', 400, 120), after: null, comment: '' },
  {
    name: 'stacked',
    before: sample('wide-before', 1500, 200),
    after: sample('wide-after', 1500, 700),
    comment: 'https://example.com/a/very/long/url stays one word',
  },
]

async function main() {
  let failed = 0
  for (const c of cases) {
    const file = join(out, `${c.name}.png`)
    try {
      await drawHandoff({ before: c.before, after: c.after, comment: c.comment, out: file })
      if (!existsSync(file)) throw new Error('no PNG was written')
      const size = await pointSize(file)
      const pasted = await pasteImage(join(out, `${c.name}-from-clipboard.png`))
      if (!pasted) throw new Error('the image is not on the clipboard')
      console.log(`ok   ${c.name}: ${Math.round(size.width)}×${Math.round(size.height)}pt, on the clipboard`)
    } catch (err) {
      failed++
      console.log(`FAIL ${c.name}: ${(err as Error).message}`)
    }
  }
  return failed
}

main().then((failed) => process.exit(failed ? 1 : 0))
