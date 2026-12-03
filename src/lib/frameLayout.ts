// The frame layout module: where the handoff image's pictures go. Before and
// After sit in one white frame at one shared scale so they compare honestly:
// stacked when both are big wide sections, side by side otherwise. Used by the Chrome extension's
// composer and the Raycast extension. Sizes are in points (CSS px). See
// GLOSSARY.md ("Handoff image") and ADR 0001.

export interface Size {
  width: number
  height: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Line {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface FrameLayout {
  /** The whole image's width. */
  width: number
  /** The frame, from the image's top-left corner. */
  frame: Rect
  /** Where each picture is drawn: Before, then After. */
  pictures: Rect[]
  /** Each picture's tag; empty when there's only a Before. */
  tags: { text: 'before' | 'after'; x: number; y: number }[]
  /** The lines between the pictures. */
  dividers: Line[]
  /** How the pictures are arranged. */
  arrangement: 'single' | 'side by side' | 'stacked'
}

export const PAD = 40
/** The image is this wide unless the pictures need more room to stay at full size. */
export const MIN_W = 1200
/** Past this, pictures are shrunk to fit rather than the image growing further. */
export const MAX_W = 2400
export const CELL_PAD = 32
export const TAG_ROOM = 48
export const MIN_FRAME_H = 160
/** Tall enough that long screens stay readable. */
export const MAX_PICTURE_H = 1160
/** Never draw a picture past 2× its size, so it stays sharp. */
const MAX_UPSCALE = 2

export function layoutFrame(before: Size, after: Size | null): FrameLayout {
  if (!after) return sideBySide([before], false)
  return shouldStack(before, after) ? stacked([before, after]) : sideBySide([before, after], true)
}

/**
 * Stack when both pictures are wider than tall and too wide to sit side by
 * side in the standard MIN_W frame: big wide sections such as a table or a
 * header. Small bits, tall or square pictures, and a wide picture next to a
 * tall one stay side by side.
 */
function shouldStack(before: Size, after: Size) {
  const landscape = (s: Size) => s.width > s.height
  const sideBySideWidth = before.width + after.width + CELL_PAD * 4 + PAD * 2
  return landscape(before) && landscape(after) && sideBySideWidth > MIN_W
}
const clampWidth = (needed: number) => Math.round(Math.min(MAX_W, Math.max(MIN_W, needed)))

/** Columns, each as wide as its picture plus padding; spare width is shared in proportion. */
function sideBySide(sizes: Size[], tagged: boolean): FrameLayout {
  const width = clampWidth(sizes.reduce((sum, s) => sum + s.width + CELL_PAD * 2, 0) + PAD * 2)
  const frameW = width - PAD * 2
  const room = frameW - sizes.length * CELL_PAD * 2
  const scale = Math.min(
    MAX_UPSCALE,
    room / sizes.reduce((sum, s) => sum + s.width, 0),
    MAX_PICTURE_H / Math.max(...sizes.map((s) => s.height)),
  )
  const drawn = sizes.map((s) => ({ width: s.width * scale, height: s.height * scale }))
  const base = drawn.map((d) => d.width + CELL_PAD * 2)
  const total = base.reduce((a, b) => a + b, 0)
  const cols = base.map((b) => (b / total) * frameW)

  const top = tagged ? TAG_ROOM : CELL_PAD
  const frameH = Math.max(MIN_FRAME_H, top + Math.max(...drawn.map((d) => d.height)) + CELL_PAD)
  const layout: FrameLayout = {
    width,
    frame: { x: PAD, y: PAD, width: frameW, height: frameH },
    pictures: [],
    tags: [],
    dividers: [],
    arrangement: tagged ? 'side by side' : 'single',
  }
  let x = PAD
  drawn.forEach((d, i) => {
    if (i) layout.dividers.push({ x1: x, y1: PAD, x2: x, y2: PAD + frameH })
    // Centred in the room below the tags.
    layout.pictures.push({ x: x + (cols[i] - d.width) / 2, y: PAD + top + (frameH - top - CELL_PAD - d.height) / 2, ...d })
    if (tagged) layout.tags.push({ text: i ? 'after' : 'before', x: x + 10, y: PAD + 10 })
    x += cols[i]
  })
  return layout
}

/** Rows, Before above After, each as tall as its picture plus room for its tag. */
function stacked(sizes: Size[]): FrameLayout {
  const widest = Math.max(...sizes.map((s) => s.width))
  const width = clampWidth(widest + CELL_PAD * 2 + PAD * 2)
  const frameW = width - PAD * 2
  const scale = Math.min(MAX_UPSCALE, (frameW - CELL_PAD * 2) / widest, MAX_PICTURE_H / Math.max(...sizes.map((s) => s.height)))
  const layout: FrameLayout = {
    width,
    frame: { x: PAD, y: PAD, width: frameW, height: 0 },
    pictures: [],
    tags: [],
    dividers: [],
    arrangement: 'stacked',
  }
  let y = PAD
  sizes.forEach((s, i) => {
    if (i) layout.dividers.push({ x1: PAD, y1: y, x2: PAD + frameW, y2: y })
    const d = { width: s.width * scale, height: s.height * scale }
    const rowH = TAG_ROOM + d.height + CELL_PAD
    layout.pictures.push({ x: PAD + (frameW - d.width) / 2, y: y + TAG_ROOM, ...d })
    layout.tags.push({ text: i ? 'after' : 'before', x: PAD + 10, y: y + 10 })
    y += rowH
  })
  layout.frame.height = y - PAD
  return layout
}
