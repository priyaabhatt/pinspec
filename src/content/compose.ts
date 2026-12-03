// Draws the final handoff image: the frame layout module's Before and After
// (side by side or stacked, or just the element), the changes as sentences
// and the comment.

import { MIN_W, PAD, layoutFrame } from '@/lib/frameLayout'
import type { Picture } from '@/lib/pin'

export interface ComposeInput {
  before: Picture
  after: Picture | null
  /** Each CSS row as a sentence. */
  changes: string[]
  /** Left out of the image when empty. */
  comment: string
}

/** Text wraps at the narrow width, so lines stay readable in a wide image. */
const TEXT_W = MIN_W - PAD * 2
const SCALE = 2
const BULLET = 32
const CHANGE_LINE = 32
const CHANGE_GAP = 8

const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

const C = {
  bg: '#FFFFFF',
  ink: '#09090B',
  muted: '#52525B',
  faint: '#71717A',
  line: '#E4E4E7',
  accent: '#2563EB',
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const words = para.split(/(\s+)/)
    let line = ''
    for (const w of words) {
      const test = line + w
      if (ctx.measureText(test).width > width && line.trim()) {
        out.push(line.trimEnd())
        line = w.trimStart()
      } else line = test
      // Break a word longer than a line (a URL), wherever it falls, even first.
      while (ctx.measureText(line).width > width) {
        let i = line.length
        while (i > 1 && ctx.measureText(line.slice(0, i)).width > width) i--
        out.push(line.slice(0, i))
        line = line.slice(i)
      }
    }
    out.push(line.trimEnd())
  }
  return out
}

/**
 * Draw a picture shrunk to w × h. A single big downscale on a canvas blurs
 * fine text, so large shrinks happen in halving steps first.
 */
function drawSharp(ctx: CanvasRenderingContext2D, img: Picture, x: number, y: number, w: number, h: number) {
  let src: CanvasImageSource = img
  let sw = img.width
  let sh = img.height
  const target = w * SCALE
  while (sw / 2 >= target) {
    const half = document.createElement('canvas')
    half.width = Math.round(sw / 2)
    half.height = Math.round(sh / 2)
    const hctx = half.getContext('2d')!
    hctx.imageSmoothingQuality = 'high'
    hctx.drawImage(src, 0, 0, half.width, half.height)
    src = half
    sw = half.width
    sh = half.height
  }
  ctx.drawImage(src, x, y, w, h)
}

export function compose(input: ComposeInput): HTMLCanvasElement {
  // Measure pass on a scratch context, then draw.
  const scratch = document.createElement('canvas').getContext('2d')!
  // Pictures are laid out at their CSS size; screenshots carry devicePixelRatio pixels per point.
  const dpr = window.devicePixelRatio || 1
  const pts = (p: Picture) => ({ width: p.width / dpr, height: p.height / dpr })
  const pictures = input.after ? [input.before, input.after] : [input.before]
  const L = layoutFrame(pts(input.before), input.after && pts(input.after))
  const W = L.width

  scratch.font = `400 26px ${SANS}`
  const commentLines = wrap(scratch, input.comment, TEXT_W)
  scratch.font = `400 22px ${SANS}`
  const changeLines = input.changes.map((c) => wrap(scratch, c, TEXT_W - BULLET))

  let h = PAD
  h += L.frame.height
  if (changeLines.length) h += 44 + 22 + 14 + changeLines.flat().length * CHANGE_LINE + (changeLines.length - 1) * CHANGE_GAP
  if (input.comment) h += 44 + 22 + 14 + commentLines.length * 36
  h += PAD

  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = Math.ceil(h) * SCALE
  const ctx = canvas.getContext('2d')!
  ctx.scale(SCALE, SCALE)
  ctx.imageSmoothingQuality = 'high'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, h)

  const label = (text: string, x: number, y: number) => {
    ctx.font = `700 15px ${SANS}`
    ctx.fillStyle = C.faint
    ctx.letterSpacing = '1.5px'
    ctx.fillText(text.toUpperCase(), x, y)
    ctx.letterSpacing = '0px'
  }

  /** A small boxed tag, like a sticky label on a design frame. */
  const tag = (text: string, x: number, y: number) => {
    ctx.font = `600 13px ${SANS}`
    const w = ctx.measureText(text).width + 14
    ctx.fillStyle = C.bg
    ctx.strokeStyle = C.line
    ctx.beginPath()
    ctx.roundRect(x + 0.5, y + 0.5, w, 22, 4)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = C.ink
    ctx.fillText(text, x + 7.5, y + 16)
  }

  let y = PAD

  // 1. One white frame: Before and After side by side or stacked (or just the element), split by a line
  const f = L.frame
  ctx.strokeStyle = C.line
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(f.x + 0.5, f.y + 0.5, f.width - 1, f.height - 1, 6)
  ctx.stroke()
  for (const d of L.dividers) {
    ctx.beginPath()
    ctx.moveTo(d.x1 + 0.5, d.y1 + 0.5)
    ctx.lineTo(d.x2 + 0.5, d.y2 + 0.5)
    ctx.stroke()
  }
  pictures.forEach((img, i) => {
    const r = L.pictures[i]
    drawSharp(ctx, img, r.x, r.y, r.width, r.height)
  })
  for (const t of L.tags) tag(t.text, t.x, t.y)
  y += f.height

  // 2. Changes, one sentence per CSS row
  if (changeLines.length) {
    y += 44
    label('Changes', PAD, y + 15)
    y += 22 + 14
    ctx.font = `400 22px ${SANS}`
    changeLines.forEach((lines, i) => {
      if (i) y += CHANGE_GAP
      ctx.fillStyle = C.accent
      ctx.fillText('→', PAD, y + 24)
      ctx.fillStyle = C.ink
      for (const line of lines) {
        ctx.fillText(line, PAD + BULLET, y + 24)
        y += CHANGE_LINE
      }
    })
  }

  // 3. Comment, when there is one
  if (input.comment) {
    y += 44
    label('Comment', PAD, y + 15)
    y += 22 + 14
    ctx.font = `400 26px ${SANS}`
    ctx.fillStyle = C.ink
    for (const line of commentLines) {
      ctx.fillText(line, PAD, y + 27)
      y += 36
    }
  }

  return canvas
}

export async function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png'),
  )
}
