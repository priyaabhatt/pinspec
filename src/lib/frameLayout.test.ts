import { describe, expect, it } from 'vitest'
import { CELL_PAD, MAX_W, MIN_W, PAD, layoutFrame } from './frameLayout'

describe('a Before alone', () => {
  it('is untagged, centred and never upscaled past 2×', () => {
    const l = layoutFrame({ width: 200, height: 40 }, null)
    expect(l).toMatchObject({ arrangement: 'single', width: MIN_W, tags: [], dividers: [] })
    const [p] = l.pictures
    expect([p.width, p.height]).toEqual([400, 80])
    expect(p.x + p.width / 2).toBeCloseTo(MIN_W / 2)
  })
})

describe('side by side', () => {
  it('keeps narrow pictures side by side, tagged, at one scale', () => {
    const l = layoutFrame({ width: 300, height: 100 }, { width: 600, height: 100 })
    expect(l.arrangement).toBe('side by side')
    const [b, a] = l.pictures
    expect(a.width / b.width).toBeCloseTo(2)
    expect(l.tags.map((t) => t.text)).toEqual(['before', 'after'])
    expect(l.dividers).toHaveLength(1)
    expect(b.x + b.width).toBeLessThanOrEqual(l.dividers[0].x1)
    expect(l.dividers[0].x1).toBeLessThanOrEqual(a.x)
  })

  it('grows the image for a wide After instead of shrinking it', () => {
    const l = layoutFrame({ width: 300, height: 300 }, { width: 1400, height: 900 })
    expect(l.arrangement).toBe('side by side')
    expect(l.width).toBe(Math.round(300 + 1400 + CELL_PAD * 4 + PAD * 2))
    expect(l.pictures[1].width).toBeCloseTo(1400)
  })
})

describe('stacked', () => {
  it('stacks two wide pictures, Before above After, at one scale', () => {
    const l = layoutFrame({ width: 1500, height: 120 }, { width: 1500, height: 700 })
    expect(l.arrangement).toBe('stacked')
    const [b, a] = l.pictures
    expect(b.y + b.height).toBeLessThanOrEqual(l.dividers[0].y1)
    expect(l.dividers[0].y1).toBeLessThanOrEqual(a.y)
    expect(b.width).toBeCloseTo(a.width)
    expect(b.width).toBeCloseTo(1500)
    expect(l.tags.map((t) => [t.text, t.x])).toEqual([
      ['before', PAD + 10],
      ['after', PAD + 10],
    ])
  })

  it('only when side by side would shrink them', () => {
    // Small enough to sit side by side at full size: no need to stack.
    expect(layoutFrame({ width: 500, height: 80 }, { width: 500, height: 80 }).arrangement).toBe('side by side')
  })

  it('draws them bigger than side by side would', () => {
    const before = { width: 1300, height: 200 }
    const after = { width: 1400, height: 500 }
    const l = layoutFrame(before, after)
    expect(l.arrangement).toBe('stacked')
    // Side by side, both would have had to fit in MAX_W at once.
    const sideScale = (MAX_W - PAD * 2 - CELL_PAD * 4) / (before.width + after.width)
    expect(l.pictures[0].width / before.width).toBeGreaterThan(sideScale * 1.1)
  })
})

it('keeps every picture inside the frame', () => {
  const cases: [{ width: number; height: number }, { width: number; height: number } | null][] = [
    [{ width: 10, height: 10 }, null],
    [{ width: 800, height: 2000 }, { width: 300, height: 50 }],
    [{ width: 5000, height: 3000 }, { width: 20, height: 20 }],
    [{ width: 2000, height: 400 }, { width: 2600, height: 1800 }],
  ]
  for (const [b, a] of cases) {
    const l = layoutFrame(b, a)
    expect(l.width).toBeLessThanOrEqual(MAX_W)
    for (const p of l.pictures) {
      expect(p.x).toBeGreaterThanOrEqual(l.frame.x)
      expect(p.x + p.width).toBeLessThanOrEqual(l.frame.x + l.frame.width + 0.01)
      expect(p.y).toBeGreaterThanOrEqual(l.frame.y)
      expect(p.y + p.height).toBeLessThanOrEqual(l.frame.y + l.frame.height + 0.01)
    }
  }
})
