import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Copy, Crosshair, ImagePlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import type { CssRow, ResolvedRow } from '@/lib/cssRow'
import type { DesignSystem } from '@/lib/designSystem'
import { cn } from '@/lib/utils'
import { CssPicker } from './CssPicker'
import type { AfterImage, Slot } from '@/lib/pin'
import { onPinspecPaste } from './pasteRouter'

interface Props {
  el: Element
  /** The pin is a dragged area: no CSS rows, since there's no element of its own to style. */
  isArea: boolean
  /** Screenshot of the selected element, taken when it was picked; empty once removed. */
  beforeUrl: string
  onClearBefore: () => void
  /** Select on the page to fill a slot. */
  onGrab: (slot: Slot) => void
  rect: DOMRect
  ds: DesignSystem
  comment: string
  onComment: (v: string) => void
  after: AfterImage | null
  /** A pasted image: it fills Before if that's empty, else After. */
  onImageFile: (file: File) => void
  onClearAfter: () => void
  rows: CssRow[]
  resolved: Map<number, ResolvedRow>
  onAddRow: (prop: string) => number
  onRow: (id: number, patch: Partial<CssRow>) => void
  onRemoveRow: (id: number) => void
  pickerOpen: boolean
  onPickerOpen: (open: boolean) => void
  busy: boolean
  canCopy: boolean
  onRemove: () => void
  onCopy: () => void
}

const MAC = /Mac|iPhone|iPad/.test(navigator.platform)
const MAX_CARD_W = 560
/** As wide as it can be up to 560px, so a narrow window still fits the whole card. */
const cardWidth = () => Math.min(MAX_CARD_W, window.innerWidth - MARGIN * 2)
const MARGIN = 10
/** Room kept free at the bottom for the floating toolbar. */
const TOOLBAR_ROOM = 72

type Side = 'below' | 'above' | 'right' | 'left' | 'over'

/** Where the card goes for an element, given the card's height when it opens. */
function chooseSide(rect: DOMRect, h: number): Side {
  const vw = window.innerWidth
  const vh = window.innerHeight - TOOLBAR_ROOM
  if (rect.bottom + MARGIN + h <= vh - MARGIN) return 'below'
  if (rect.top - MARGIN - h >= MARGIN) return 'above'
  const w = cardWidth()
  if (rect.right + MARGIN + w <= vw - MARGIN) return 'right'
  if (rect.left - MARGIN - w >= MARGIN) return 'left'
  return 'over'
}

/**
 * The card's position on its side. The side is kept while the card is open:
 * the card grows away from the element (down below it, up above it), and once
 * it reaches the window's edge its contents scroll instead of the card jumping
 * to another side.
 */
function place(rect: DOMRect, side: Side): CSSProperties {
  const vw = window.innerWidth
  const vh = window.innerHeight - TOOLBAR_ROOM
  const w = cardWidth()
  // Clamped to the right edge first, then the left, so the card never starts off screen.
  const clampLeft = (x: number) => Math.max(MARGIN, Math.min(x, vw - w - MARGIN))
  // Above the element, the card's bottom stays clear of the toolbar.
  const fromBottom = (y: number) => Math.max(window.innerHeight - y, TOOLBAR_ROOM)
  switch (side) {
    case 'below':
      return { left: clampLeft(rect.left), top: rect.bottom + MARGIN, maxHeight: vh - MARGIN - (rect.bottom + MARGIN) }
    case 'above':
      return { left: clampLeft(rect.left), bottom: fromBottom(rect.top - MARGIN), maxHeight: rect.top - MARGIN * 2 }
    case 'right':
    case 'left': {
      const top = Math.min(Math.max(MARGIN, rect.top), vh - MARGIN - 160)
      const left = side === 'right' ? rect.right + MARGIN : rect.left - MARGIN - w
      return { left, top, maxHeight: vh - MARGIN - top }
    }
    case 'over':
      return { left: clampLeft(vw), bottom: fromBottom(vh - MARGIN), maxHeight: vh - MARGIN * 2 }
  }
}

/** The annotation card, attached to the selected element like a Figma annotation. */
export function Card(p: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const commentRef = useRef<HTMLTextAreaElement>(null)
  /** Chosen once per element, from the card's height when it opens; null until measured. */
  const [side, setSide] = useState<{ el: Element; side: Side } | null>(null)
  const [focusRow, setFocusRow] = useState<number | null>(null)
  /** Copy looks pressed for a moment when ⌘↵ triggers it. */
  const [copyPressed, setCopyPressed] = useState(false)
  const pressCopy = () => {
    setCopyPressed(true)
    window.setTimeout(() => setCopyPressed(false), 150)
  }
  /** Rows the picker added as it closed, so the first can take focus. */
  const added = useRef<number[]>([])

  // Measured before the first paint, so the card never shows on a provisional side.
  useLayoutEffect(() => {
    if (ref.current && side?.el !== p.el) setSide({ el: p.el, side: chooseSide(p.rect, ref.current.offsetHeight) })
  }, [p.el, p.rect, side])
  useLayoutEffect(() => {
    commentRef.current?.focus({ preventScroll: true })
  }, [p.el])

  // Until the side is chosen the card is measured at its natural height, unclamped. That happens
  // before the first paint, so it never shows there; it stays visible so the comment can take focus.
  const style: CSSProperties = side?.el === p.el ? place(p.rect, side.side) : { ...place(p.rect, 'below'), maxHeight: undefined }

  /** Run an action whose button disappears, moving focus to the comment so the next ⌘V still lands in the card. */
  const keepFocus = (action: () => void) => {
    action()
    commentRef.current?.focus({ preventScroll: true })
  }

  // ⌘V anywhere in pinspec while the card is open (the card, the { } picker,
  // the toolbar): images fill the first empty slot (Before, then After), even
  // while the comment has focus; text goes where the cursor is, or into the
  // comment. The paste router delivers it here before the page's own paste
  // handlers.
  const latest = useRef(p)
  latest.current = p
  useEffect(
    () =>
      onPinspecPaste((e, target) => {
        const p = latest.current
        const data = e.clipboardData
        if (!data) return
        const image = Array.from(data.items).find((i) => i.kind === 'file' && i.type.startsWith('image/'))
        const file = image?.getAsFile()
        if (file) {
          e.preventDefault()
          p.onImageFile(file)
          return
        }
        const text = data.getData('text/plain')
        if (!text) return
        if (target.closest('input, textarea')) {
          // A page handler that ran first may still have cancelled the default
          // insertion; insert the text ourselves then.
          if (e.defaultPrevented) document.execCommand('insertText', false, text)
          return
        }
        e.preventDefault()
        p.onComment(p.comment ? `${p.comment} ${text}` : text)
        commentRef.current?.focus()
      }),
    [],
  )

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-label="Pin"
      onMouseDown={(e) => {
        // Keep focus inside the card so ⌘V lands here.
        if (!(e.target as Element).closest('input, textarea, button')) {
          e.preventDefault()
          ref.current?.focus({ preventScroll: true })
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && p.canCopy) {
          e.preventDefault()
          pressCopy()
          p.onCopy()
        } else if (e.key === 'Backspace' && !(e.target as Element).closest('input, textarea, button')) {
          e.preventDefault()
          p.onRemove()
        }
      }}
      className="pointer-events-auto fixed z-30 flex flex-col rounded-xl border bg-card text-card-foreground shadow-float outline-none"
      style={{ ...style, width: cardWidth() }}
    >
      {/* Scrolls once the card reaches the window's edge; the footer with Copy stays put. */}
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto p-3">
        <div className="flex gap-3">
          {p.beforeUrl ? (
            <FilledSlot url={p.beforeUrl} label="Before" tagged={!!p.after} onClear={() => keepFocus(p.onClearBefore)} />
          ) : (
            <EmptySlot label="Before" busy={p.busy} onGrab={() => p.onGrab('before')} />
          )}
          {p.after ? (
            <FilledSlot url={p.after.url} label="After" tagged onClear={() => keepFocus(p.onClearAfter)} />
          ) : (
            <EmptySlot label="After" busy={p.busy} onGrab={() => p.onGrab('after')} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <textarea
            ref={commentRef}
            value={p.comment}
            onChange={(e) => p.onComment(e.target.value)}
            rows={3}
            aria-label="Comment"
            placeholder="What should change? Type or dictate (optional)."
            className="field-sizing-content min-h-[76px] w-full resize-none rounded-md border-0 bg-transparent p-1 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
          />
          {p.isArea && p.rows.length > 0 && (
            <p className="border-t px-1 pt-2 text-xs text-muted-foreground">
              CSS rows don't apply to a box; they're kept for the next element you pick.
            </p>
          )}
          {!p.isArea && p.rows.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t pt-2">
              {p.rows.map((r) => (
                <CssRowEditor
                  key={r.id}
                  row={r}
                  view={p.resolved.get(r.id)!}
                  focus={focusRow === r.id}
                  onFocused={() => setFocusRow(null)}
                  onChange={(patch) => p.onRow(r.id, patch)}
                  onRemove={() => p.onRemoveRow(r.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 border-t px-2 py-1.5">
        {!p.isArea && (
          <CssPicker
            el={p.el}
            ds={p.ds}
            open={p.pickerOpen}
            onOpenChange={(open) => {
              p.onPickerOpen(open)
              // Closing the picker moves you to the first row still waiting for an after value:
              // a row just added, or else an existing empty one.
              if (!open) setFocusRow(added.current[0] ?? p.rows.find((r) => !r.after.trim())?.id ?? null)
              added.current = []
            }}
            checked={new Set(p.rows.map((r) => r.prop))}
            onToggle={(prop, on) => {
              if (on) added.current.push(p.onAddRow(prop))
              else {
                const row = p.rows.find((r) => r.prop === prop)
                if (row) p.onRemoveRow(row.id)
              }
            }}
          />
        )}
        <div className="ml-auto">
          <Tooltip label={p.canCopy ? 'Copy image and finish' : 'Add a comment, an After image or a CSS change first'} shortcut={MAC ? '⌘↵' : 'Ctrl+↵'}>
            {/* aria-disabled rather than disabled: it stays focusable, so the tooltip can say what's missing. */}
            <Button
              size="sm"
              aria-disabled={!p.canCopy}
              data-pressed={copyPressed || undefined}
              onClick={p.canCopy ? p.onCopy : undefined}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:active:scale-100 data-pressed:scale-[0.97]"
            >
                <Copy className="size-3.5" />
                {/* Both labels share one grid cell, so the button keeps the width of the longer one. */}
                <span className="inline-grid">
                  <span className={cn('[grid-area:1/1]', p.busy && 'invisible')}>Copy</span>
                  <span className={cn('[grid-area:1/1]', !p.busy && 'invisible')} aria-hidden={!p.busy}>
                    Copying…
                  </span>
                </span>
            </Button>
          </Tooltip>
        </div>
      </div>
    </div>
  )
}

// Same padding filled or empty: flex shares width after padding, so a difference would resize both slots on paste.
const SLOT = 'relative flex h-[132px] min-w-0 flex-1 items-center justify-center overflow-hidden rounded-lg border p-2'

function SlotLabel({ children }: { children: string }) {
  return (
    <span className="absolute top-1.5 left-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase shadow-sm">
      {children}
    </span>
  )
}

/** A filled slot: its image, its tag, and an ✕ on hover that empties it. */
function FilledSlot({ url, label, tagged, onClear }: { url: string; label: 'Before' | 'After'; tagged: boolean; onClear: () => void }) {
  return (
    <div className={cn(SLOT, 'group bg-muted')}>
      <img src={url} alt={label} className="max-h-full max-w-full object-contain" />
      {tagged && <SlotLabel>{label}</SlotLabel>}
      <button
        type="button"
        aria-label={`Clear ${label.toLowerCase()} image`}
        onClick={onClear}
        className="absolute top-3 right-3 rounded-full bg-background/90 p-1.5 text-muted-foreground opacity-0 shadow-sm group-hover:opacity-100 group-hover:transition-opacity group-hover:duration-150 group-hover:ease-out hover:text-foreground focus-visible:opacity-100 active:scale-90"
      >
        <X className="size-3.5" />
      </button>
    </div>
  )
}

/** An empty slot: paste an image into it, or select something on the page. */
function EmptySlot({ label, busy, onGrab }: { label: 'Before' | 'After'; busy: boolean; onGrab: () => void }) {
  return (
    <div className={cn(SLOT, 'flex-col gap-1.5 border-dashed bg-muted/50 text-center text-muted-foreground')}>
      <ImagePlus className="size-5" />
      <div className="text-xs font-medium">Paste {label.toLowerCase()} image</div>
      <div className="flex items-center gap-1.5">
        <kbd className="rounded border bg-background px-1.5 py-0.5 font-sans text-[11px]">{MAC ? '⌘V' : 'Ctrl+V'}</kbd>
        <span className="text-[11px]">or</span>
        <Button variant="outline" size="sm" className="h-6 px-2 text-[11px]" disabled={busy} onClick={onGrab}>
          <Crosshair className="size-3" />
          Select on page
        </Button>
      </div>
    </div>
  )
}

function CssRowEditor({
  row,
  view,
  focus,
  onFocused,
  onChange,
  onRemove,
}: {
  row: CssRow
  view: ResolvedRow
  focus: boolean
  onFocused: () => void
  onChange: (patch: Partial<CssRow>) => void
  onRemove: () => void
}) {
  const problemId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!focus) return
    inputRef.current?.focus({ preventScroll: true })
    onFocused()
  }, [focus, onFocused])
  return (
    <div className="font-mono text-xs">
      <div className="flex items-center gap-2">
        <span className="w-[108px] shrink-0 truncate font-medium" title={row.prop}>
          {row.prop}
        </span>
        <span className="min-w-0 truncate text-muted-foreground" title={row.before}>
          {view.before}
        </span>
        {/* The arrow sits centred in the space between the before value and the after box. */}
        <span className="min-w-4 flex-1 text-center text-muted-foreground">→</span>
        <input
          ref={inputRef}
          value={row.after}
          onChange={(e) => onChange({ after: e.target.value })}
          placeholder="after"
          spellCheck={false}
          aria-label={`${row.prop} after`}
          aria-invalid={view.problem ? true : undefined}
          aria-describedby={view.problem ? problemId : undefined}
          className={cn(
            'h-6 w-[96px] shrink-0 rounded border bg-background px-1.5 outline-none focus:ring-2 focus:ring-highlight/40',
            view.problem && 'border-destructive focus:ring-destructive/40',
          )}
        />
        {/* A 24px target that takes the layout room of its 14px icon. */}
        <button
          type="button"
          aria-label={`Remove ${row.prop}`}
          onClick={onRemove}
          className="-m-[5px] flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
        >
          <X className="size-3.5" />
        </button>
      </div>
      {/* One line under every row, always: the snap hint or the problem appears in it without moving anything below. */}
      {/* Polite, not an alert: the problem changes as you type and shouldn't interrupt each keystroke. */}
      <div aria-live="polite" className="mt-0.5 flex h-5 items-center justify-end gap-1.5 pr-[22px] text-[11px]">
        {view.problem ? (
          <span id={problemId} className="truncate font-sans text-destructive">
            {view.problem}
          </span>
        ) : (
          view.hint && (
            <>
              <span className={cn('truncate', view.hint.struck ? 'text-muted-foreground line-through' : 'text-highlight')}>
                {view.hint.text}
              </span>
              <Tooltip label={row.exact ? 'Using the typed value. Click to snap to the system.' : 'Snapped to the system. Click to use the exact value.'}>
                <button
                  type="button"
                  aria-pressed={row.exact}
                  onClick={() => onChange({ exact: !row.exact })}
                  // A pseudo-element widens the hit area without growing the reserved line.
                  className={cn(
                    "relative rounded border px-1 leading-4 after:absolute after:-inset-1 after:content-['']",
                    row.exact ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  exact
                </button>
              </Tooltip>
            </>
          )
        )}
      </div>
    </div>
  )
}
