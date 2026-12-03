// The shadow root pinspec lives in, plus helpers that need a live DOM node
// inside it (measuring lengths, resolving colours, reading default styles).

let shadow: ShadowRoot | null = null
let host: HTMLElement | null = null
let probe: HTMLDivElement | null = null
let colorCtx: CanvasRenderingContext2D | null = null

export function setEnv(h: HTMLElement, s: ShadowRoot) {
  host = h
  shadow = s
  probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;left:-9999px;top:0;'
  s.appendChild(probe)
}

export function getHost() {
  if (!host) throw new Error('pinspec env not set')
  return host
}

/** Root font size of the page, for rem tokens. */
export function remPx() {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
}

/** Resolve any CSS length (calc, rem, var-substituted) to px using the page's rem. */
export function resolveLength(value: string): number | null {
  if (!probe || !CSS.supports('width', value)) return null
  probe.style.width = ''
  probe.style.width = value
  const px = parseFloat(getComputedStyle(probe).width)
  return Number.isFinite(px) ? px : null
}

const colorCache = new Map<string, [number, number, number, number] | null>()

/**
 * Any CSS colour (hex, rgb, hsl, oklch, named, shadcn's bare "220 9% 46%")
 * to sRGB by painting a pixel, which handles every syntax Chrome knows.
 */
export function parseColor(value: string): [number, number, number, number] | null {
  let v = value.trim()
  if (colorCache.has(v)) return colorCache.get(v)!
  if (!CSS.supports('color', v)) {
    if (/^-?[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%/.test(v) && CSS.supports('color', `hsl(${v})`)) v = `hsl(${v})`
    else {
      colorCache.set(value.trim(), null)
      return null
    }
  }
  if (!colorCtx) {
    const c = document.createElement('canvas')
    c.width = c.height = 1
    colorCtx = c.getContext('2d', { willReadFrequently: true })
  }
  const ctx = colorCtx!
  ctx.clearRect(0, 0, 1, 1)
  // A value CSS accepts but the canvas can't resolve (var(), currentColor) leaves fillStyle unchanged:
  // set two different colours first, and if neither is replaced the value isn't a colour here.
  ctx.fillStyle = '#000'
  ctx.fillStyle = v
  const onBlack = ctx.fillStyle
  ctx.fillStyle = '#fff'
  ctx.fillStyle = v
  if (onBlack !== ctx.fillStyle) {
    colorCache.set(value.trim(), null)
    return null
  }
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  // Premultiplied readback loses precision at low alpha; good enough for matching.
  const rgba: [number, number, number, number] = [r, g, b, +(a / 255).toFixed(3)]
  colorCache.set(value.trim(), rgba)
  return rgba
}

let defaultsFrame: HTMLIFrameElement | null = null
const defaults = new Map<string, CSSStyleDeclaration>()

/** Computed styles of a bare element of the same tag, to spot non-default values. */
export function defaultStyleFor(tag: string): CSSStyleDeclaration | null {
  if (!shadow) return null
  if (!defaultsFrame) {
    defaultsFrame = document.createElement('iframe')
    defaultsFrame.setAttribute('aria-hidden', 'true')
    defaultsFrame.tabIndex = -1
    defaultsFrame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden;left:-9999px;'
    shadow.appendChild(defaultsFrame)
  }
  const doc = defaultsFrame.contentDocument
  if (!doc?.body) return null
  if (!defaults.has(tag)) {
    const el = doc.createElement(tag)
    doc.body.appendChild(el)
    defaults.set(tag, defaultsFrame.contentWindow!.getComputedStyle(el))
  }
  return defaults.get(tag)!
}

