import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CELL_PAD, MAX_W, MIN_W, PAD, layoutFrame } from './layout.ts'

const close = (a: number, b: number) => Math.abs(a - b) < 0.01

test('a Before alone is untagged, centred and never upscaled past 2×', () => {
  const l = layoutFrame({ width: 200, height: 40 }, null)
  assert.equal(l.width, MIN_W)
  assert.equal(l.tags.length, 0)
  assert.equal(l.dividers.length, 0)
  const [p] = l.pictures
  assert.ok(close(p.width, 400) && close(p.height, 80), 'drawn at 2×')
  assert.ok(close(p.x + p.width / 2, MIN_W / 2), 'centred')
})

test('Before and After share one scale and are tagged', () => {
  const l = layoutFrame({ width: 300, height: 100 }, { width: 600, height: 100 })
  const [b, a] = l.pictures
  assert.ok(close(a.width / b.width, 2), 'After stays twice as wide as Before')
  assert.ok(close(a.height, b.height))
  assert.deepEqual(
    l.tags.map((t) => t.text),
    ['before', 'after'],
  )
  assert.equal(l.dividers.length, 1)
  assert.ok(b.x + b.width <= l.dividers[0] && l.dividers[0] <= a.x, 'the divider sits between the pictures')
})

test('the image grows for wide pictures instead of shrinking them, up to MAX_W', () => {
  const wide = layoutFrame({ width: 300, height: 100 }, { width: 1400, height: 900 })
  assert.equal(wide.width, Math.round(300 + 1400 + CELL_PAD * 4 + PAD * 2))
  assert.ok(close(wide.pictures[1].width, 1400), 'full size')
  const huge = layoutFrame({ width: 3000, height: 100 }, { width: 3000, height: 100 })
  assert.equal(huge.width, MAX_W)
  assert.ok(huge.pictures[0].width < 3000, 'shrunk once the image is at its widest')
})

test('pictures stay inside the frame', () => {
  for (const [b, a] of [
    [{ width: 10, height: 10 }, null],
    [
      { width: 800, height: 2000 },
      { width: 300, height: 50 },
    ],
    [
      { width: 5000, height: 3000 },
      { width: 20, height: 20 },
    ],
  ] as const) {
    const l = layoutFrame(b, a)
    for (const p of l.pictures) {
      assert.ok(p.x >= l.frame.x && p.x + p.width <= l.frame.x + l.frame.width + 0.01)
      assert.ok(p.y >= l.frame.y && p.y + p.height <= l.frame.y + l.frame.height + 0.01)
    }
  }
})
