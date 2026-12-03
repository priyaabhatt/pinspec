// The macOS tools pinspec leans on: screencapture for a dragged area, the
// clipboard for a pasted image, sips for an image's size, and a JXA script
// (Cocoa through osascript) to draw the handoff image and copy it.

import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { layoutFrame, type Size } from './layout'

const run = promisify(execFile)

/**
 * Run a JXA script. On failure, the error is osascript's own message (the line
 * that says what went wrong), not Node's, which starts with the whole script.
 */
async function jxa(script: string, args: string[]) {
  try {
    return await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script, ...args])
  } catch (err) {
    const stderr = String((err as { stderr?: string }).stderr ?? '').trim()
    throw new Error(stderr || (err as Error).message.split('\n').pop() || 'osascript failed')
  }
}

/** A fresh path for an image in the extension's own folder. */
export function imagePath(dir: string, slot: string) {
  mkdirSync(dir, { recursive: true })
  return join(dir, `${slot}-${Date.now()}.png`)
}

/**
 * Drag to capture part of the screen (Space switches to a whole window, Esc
 * cancels). Returns the path, or null when cancelled.
 */
export async function captureArea(path: string): Promise<string | null> {
  // Esc may end screencapture with an error code; no file means cancelled either way.
  await run('/usr/sbin/screencapture', ['-i', '-x', path]).catch(() => {})
  return existsSync(path) ? path : null
}

/** Save an image on the clipboard as a PNG. Returns the path, or null when there's no image. */
export async function pasteImage(path: string): Promise<string | null> {
  const script = `
    ObjC.import('AppKit')
    function run(argv) {
      const pb = $.NSPasteboard.generalPasteboard
      let data = pb.dataForType('public.png')
      if (data.isNil()) {
        const tiff = pb.dataForType('public.tiff')
        if (tiff.isNil()) return 'none'
        // 4 is NSBitmapImageFileTypePNG.
        data = $.NSBitmapImageRep.imageRepWithData(tiff).representationUsingTypeProperties(4, $.NSDictionary.dictionary)
      }
      data.writeToFileAtomically(argv[0], true)
      return 'ok'
    }`
  const { stdout } = await jxa(script, [path])
  return stdout.trim() === 'ok' && existsSync(path) ? path : null
}

/** An image's size in points: pixels scaled by its resolution, so Retina screenshots aren't drawn twice as big. */
export async function pointSize(path: string): Promise<Size> {
  const { stdout } = await run('/usr/bin/sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', '-g', 'dpiWidth', path])
  const num = (key: string) => Number(stdout.match(new RegExp(`${key}: ([\\d.]+)`))?.[1])
  const ratio = (num('dpiWidth') || 72) / 72
  return { width: num('pixelWidth') / ratio, height: num('pixelHeight') / ratio }
}

/** Trim, collapse spaces and capitalise a typed or dictated comment. */
export function tidy(comment: string) {
  const t = comment
    .trim()
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export interface HandoffInput {
  before: string
  after: string | null
  comment: string
  /** Where the PNG is written. */
  out: string
}

/** Draw the handoff image to `out` and put it on the clipboard. */
export async function drawHandoff(input: HandoffInput) {
  const before = await pointSize(input.before)
  const after = input.after ? await pointSize(input.after) : null
  const spec = { ...input, comment: tidy(input.comment), layout: layoutFrame(before, after) }
  const specPath = `${input.out}.json`
  writeFileSync(specPath, JSON.stringify(spec))
  try {
    await jxa(DRAW, [specPath])
  } finally {
    rmSync(specPath, { force: true })
  }
}

/** Draw the handoff image onto the clipboard; nothing is left on disk. */
export async function copyHandoff(input: HandoffInput) {
  try {
    await drawHandoff(input)
  } finally {
    rmSync(input.out, { force: true })
  }
}

/**
 * Draws what the layout says, then the comment below the frame. Cocoa's
 * origin is bottom-left, so every rect is flipped with `flip`.
 */
const DRAW = `
ObjC.import('AppKit')
// Cocoa constants as their values, since JXA doesn't always bridge them.
const WEIGHT = { regular: 0, semibold: 0.3, bold: 0.4 }
const LINE_FRAGMENT_ORIGIN = 1 // NSStringDrawingUsesLineFragmentOrigin
const SOURCE_OVER = 2 // NSCompositingOperationSourceOver
const INTERPOLATION_HIGH = 3 // NSImageInterpolationHigh
const PNG = 4 // NSBitmapImageFileTypePNG
function run(argv) {
  const spec = JSON.parse($.NSString.stringWithContentsOfFileEncodingError(argv[0], 4 /* NSUTF8StringEncoding */, null).js)
  const L = spec.layout
  const SCALE = 2
  const PAD = 40
  const TEXT_W = 1200 - PAD * 2
  const color = (hex) => {
    const n = parseInt(hex.slice(1), 16)
    return $.NSColor.colorWithSRGBRedGreenBlueAlpha(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1)
  }
  const INK = color('#09090B'), FAINT = color('#71717A'), LINE = color('#E4E4E7'), WHITE = color('#FFFFFF')
  const attrs = (size, weight, c, kern) => {
    const d = $.NSMutableDictionary.dictionary
    d.setObjectForKey($.NSFont.systemFontOfSizeWeight(size, weight), 'NSFont')
    d.setObjectForKey(c, 'NSColor')
    if (kern) d.setObjectForKey($.NSNumber.numberWithDouble(kern), 'NSKern')
    return d
  }
  // Text is drawn with NSString's own drawing methods: the JXA bridge can't make an
  // NSAttributedString (its initWithString:attributes: comes back undefined).
  // A real drawing context, not null: JXA passes null as NSNull, which AppKit then calls methods on.
  const drawing = $.NSStringDrawingContext.alloc.init
  const text = (s, a) => ({
    size: $(s).sizeWithAttributes(a),
    drawAt: (x, y) => $(s).drawAtPointWithAttributes($.NSMakePoint(x, y), a),
    measure: (w) => $(s).boundingRectWithSizeOptionsAttributesContext($.NSMakeSize(w, 100000), LINE_FRAGMENT_ORIGIN, a, drawing).size,
    drawIn: (r) => $(s).drawWithRectOptionsAttributesContext(r, LINE_FRAGMENT_ORIGIN, a, drawing),
  })

  // Measure the comment to size the image.
  const comment = spec.comment ? text(spec.comment, attrs(26, WEIGHT.regular, INK)) : null
  const commentH = comment
    ? Math.ceil(comment.measure(TEXT_W).height)
    : 0
  const W = L.width
  const H = Math.ceil(PAD + L.frame.height + (comment ? 44 + 22 + 14 + commentH : 0) + PAD)
  const flip = (x, y, w, h) => $.NSMakeRect(x, H - y - h, w, h)

  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, W * SCALE, H * SCALE, 8, 4, true, false, 'NSDeviceRGBColorSpace', 0, 0)
  rep.setSize($.NSMakeSize(W, H))
  $.NSGraphicsContext.saveGraphicsState
  const ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep)
  $.NSGraphicsContext.setCurrentContext(ctx)
  ctx.setImageInterpolation(INTERPOLATION_HIGH)

  WHITE.setFill
  $.NSBezierPath.fillRect($.NSMakeRect(0, 0, W, H))

  // The frame and the lines between columns.
  LINE.setStroke
  const f = L.frame
  const frame = $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(flip(f.x + 0.5, f.y + 0.5, f.width - 1, f.height - 1), 6, 6)
  frame.setLineWidth(1)
  frame.stroke
  // Lines between the pictures: vertical side by side, horizontal when stacked.
  for (const d of L.dividers) {
    const line = $.NSBezierPath.bezierPath
    line.moveToPoint($.NSMakePoint(d.x1 + 0.5, H - d.y1 - 0.5))
    line.lineToPoint($.NSMakePoint(d.x2 + 0.5, H - d.y2 - 0.5))
    line.setLineWidth(1)
    line.stroke
  }

  // The pictures.
  const paths = spec.after ? [spec.before, spec.after] : [spec.before]
  paths.forEach((path, i) => {
    const p = L.pictures[i]
    const img = $.NSImage.alloc.initWithContentsOfFile(path)
    img.drawInRectFromRectOperationFraction(flip(p.x, p.y, p.width, p.height), $.NSMakeRect(0, 0, 0, 0), SOURCE_OVER, 1)
  })

  // The before/after tags.
  for (const t of L.tags) {
    const label = text(t.text, attrs(13, WEIGHT.semibold, INK))
    const w = label.size.width + 14
    const box = $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(flip(t.x + 0.5, t.y + 0.5, w, 22), 4, 4)
    WHITE.setFill
    box.fill
    LINE.setStroke
    box.setLineWidth(1)
    box.stroke
    // Centred in the 22pt box; Cocoa draws text up from its bottom edge.
    label.drawAt(t.x + 7.5, H - t.y - 22 + (22 - label.size.height) / 2)
  }

  // The comment, when there is one.
  if (comment) {
    let y = PAD + f.height + 44
    text('COMMENT', attrs(15, WEIGHT.bold, FAINT, 1.5)).drawAt(PAD, H - y - 18)
    y += 22 + 14
    comment.drawIn(flip(PAD, y, TEXT_W, commentH))
  }

  $.NSGraphicsContext.restoreGraphicsState
  const png = rep.representationUsingTypeProperties(PNG, $.NSDictionary.dictionary)
  png.writeToFileAtomically(spec.out, true)
  const pb = $.NSPasteboard.generalPasteboard
  pb.clearContents
  pb.setDataForType(png, 'public.png')
}
`
