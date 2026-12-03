// Lays out the handoff image's frame: Before | After side by side in one
// white frame, both at one shared scale, the same rules as the Chrome
// extension's compose.ts. Sizes are in points (CSS px); the image is drawn
// at 2× them. Pure, so it's tested without macOS.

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

export interface FrameLayout {
  /** The whole image's width. */
  width: number
  /** The frame, from the image's top-left corner. */
  frame: Rect
  /** Where each picture is drawn, in order (Before, then After). */
  pictures: Rect[]
  /** Where each column's tag sits; empty when there's only a Before. */
  tags: { text: string; x: number; y: number }[]
  /** Where the lines between columns are drawn. */
  dividers: number[]
}

export const PAD = 40
export const MIN_W = 1200
export const MAX_W = 2400
export const CELL_PAD = 32
export const TAG_ROOM = 48
export const MIN_FRAME_H = 160
/** Tall enough for long screens to stay readable. */
export const MAX_PICTURE_H = 1160
/** Never draw a picture past 2× its size, so it stays sharp. */
const MAX_UPSCALE = 2

export function layoutFrame(before: Size, after: Size | null): FrameLayout {
  const sizes = after ? [before, after] : [before]
  const tagged = !!after
  // Wide enough for the pictures at full size, within MIN_W and MAX_W.
  const needed = sizes.reduce((sum, s) => sum + s.width + CELL_PAD * 2, 0) + PAD * 2
  const width = Math.round(Math.min(MAX_W, Math.max(MIN_W, needed)))
  const frameW = width - PAD * 2

  const room = frameW - sizes.length * CELL_PAD * 2
  const scale = Math.min(
    MAX_UPSCALE,
    room / sizes.reduce((sum, s) => sum + s.width, 0),
    MAX_PICTURE_H / Math.max(...sizes.map((s) => s.height)),
  )
  const drawn = sizes.map((s) => ({ width: s.width * scale, height: s.height * scale }))
  // Each column is as wide as its picture plus padding; spare width is shared in proportion.
  const base = drawn.map((d) => d.width + CELL_PAD * 2)
  const total = base.reduce((a, b) => a + b, 0)
  const cols = base.map((b) => (b / total) * frameW)

  const top = tagged ? TAG_ROOM : CELL_PAD
  const pictureH = Math.max(...drawn.map((d) => d.height))
  const frameH = Math.max(MIN_FRAME_H, top + pictureH + CELL_PAD)
  const frame = { x: PAD, y: PAD, width: frameW, height: frameH }

  const pictures: Rect[] = []
  const tags: FrameLayout['tags'] = []
  const dividers: number[] = []
  let x = PAD
  drawn.forEach((d, i) => {
    if (i) dividers.push(x)
    // Centred in the room below the tags.
    pictures.push({ x: x + (cols[i] - d.width) / 2, y: PAD + top + (frameH - top - CELL_PAD - d.height) / 2, ...d })
    if (tagged) tags.push({ text: i ? 'after' : 'before', x: x + 10, y: PAD + 10 })
    x += cols[i]
  })
  return { width, frame, pictures, tags, dividers }
}
