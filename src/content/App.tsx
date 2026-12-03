import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Pin, type Area, type Outcome } from '@/lib/pin'
import { loadImage } from './capture'
import { Card } from './Card'
import { pageEnvironment } from './pinEnvironment'
import { Selector } from './Selector'
import { Toolbar, type Toast } from './Toolbar'
import { areaRect } from './area'
import { useRect } from './useRect'

export function App({ onClose }: { onClose: () => void }) {
  // The pin owns its contents and lifecycle; App renders it and holds UI-only
  // state (the picker, the toast). Activating pinspec starts selecting.
  const [pin] = useState(() => new Pin(pageEnvironment(), 'selecting'))
  const { stage, element: el, area, before, comment, after, rows, resolved, designSystem, busy, canCopy } = useSyncExternalStore(pin.subscribe, pin.get)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimers = useRef<number[]>([])
  const selectButton = useRef<HTMLButtonElement>(null)
  const elRect = useRect(stage === 'card' ? el : null)
  const rect = elRect && area ? areaRect(elRect, area) : elRect
  const beforeUrl = useMemo(() => before?.toDataURL('image/png') ?? '', [before])

  // Long enough to read: the copied message tells you what to do next. A new message replaces
  // the old one and its timers, then fades out over 150ms when its time is up.
  const flash = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    for (const t of toastTimers.current) window.clearTimeout(t)
    setToast({ text, tone })
    const visible = tone === 'ok' ? 4000 : 6000
    toastTimers.current = [
      window.setTimeout(() => setToast((t) => t && { ...t, leaving: true }), visible),
      window.setTimeout(() => setToast(null), visible + 150),
    ]
  }, [])
  useEffect(() => () => toastTimers.current.forEach((t) => window.clearTimeout(t)), [])

  /** Show an action's error, if it has one to report. */
  const report = useCallback((outcome: Outcome) => !outcome.ok && outcome.error && flash(outcome.error, 'error'), [flash])

  // When a card closes (Copy, Esc, ✕), focus goes back to the toolbar instead of the page's <body>.
  const lastStage = useRef(stage)
  useEffect(() => {
    if (lastStage.current === 'card' && stage === 'idle') selectButton.current?.focus({ preventScroll: true })
    lastStage.current = stage
  }, [stage])

  const discard = useCallback(() => {
    setPickerOpen(false)
    pin.discard()
  }, [pin])

  // Esc discards the pin while the card is open (or closes the picker first).
  useEffect(() => {
    if (stage !== 'card') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || pickerOpen) return
      e.preventDefault()
      e.stopPropagation()
      discard()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [stage, pickerOpen, discard])

  const pick = async (target: Element, box: Area | null) => {
    const outcome = await pin.pick(target, box)
    report(outcome)
    // Tall elements are stitched; wider than the window, the Before can only show what's on screen.
    if (outcome.ok && !box && target.getBoundingClientRect().width > window.innerWidth + 1) flash('Wider than the window: cropped to what fits', 'ok')
  }

  const toggleSelecting = () => {
    setPickerOpen(false)
    pin.toggleSelecting()
  }

  /** A pasted image fills the first empty slot: Before if it was cleared, else After. */
  const pasteImage = async (file: File) => {
    const outcome = await pin.pasteImage(async () => {
      const url = URL.createObjectURL(file)
      try {
        return { url, img: await loadImage(url) }
      } catch (err) {
        URL.revokeObjectURL(url)
        throw err
      }
    })
    report(outcome)
  }

  const grab = async (target: Element, box: Area | null) => report(await pin.grab(target, box))

  const copy = async () => {
    const outcome = await pin.copy()
    if (outcome.ok) {
      setPickerOpen(false)
      flash('Copied. Paste it into your agent')
    } else report(outcome)
  }

  return (
    // The first tooltip waits 500ms; once one is open, the next opens at once for 300ms.
    <TooltipProvider delayDuration={500} skipDelayDuration={300}>
      {stage === 'selecting' && <Selector onPick={pick} onCancel={() => pin.cancelSelecting()} />}
      {stage === 'grabbing' && <Selector onPick={grab} onCancel={() => pin.cancelGrab()} />}
      {stage === 'card' && el && rect && designSystem && (
        <>
          {/* A picked element is outlined; a dragged box isn't, so the page stays as it was. */}
          {!area && (
            <div
              className="pointer-events-none fixed z-20 rounded-[2px] outline-2 outline-highlight"
              style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
            />
          )}
          <Card
            el={el}
            isArea={!!area}
            beforeUrl={beforeUrl}
            onClearBefore={() => pin.clearBefore()}
            onGrab={(slot) => {
              setPickerOpen(false)
              pin.startGrab(slot)
            }}
            rect={rect}
            ds={designSystem}
            comment={comment}
            onComment={(c) => pin.setComment(c)}
            after={after}
            onImageFile={pasteImage}
            onClearAfter={() => pin.setAfter(null)}
            rows={rows}
            resolved={resolved}
            onAddRow={(prop) => pin.addRow(prop)}
            onRow={(id, patch) => pin.updateRow(id, patch)}
            onRemoveRow={(id) => pin.removeRow(id)}
            pickerOpen={pickerOpen}
            onPickerOpen={setPickerOpen}
            busy={busy}
            canCopy={canCopy}
            onRemove={toggleSelecting}
            onCopy={copy}
          />
        </>
      )}
      <Toolbar
        selecting={stage === 'selecting' || stage === 'grabbing'}
        toast={toast}
        selectRef={selectButton}
        onSelect={toggleSelecting}
        onClose={() => {
          discard()
          onClose()
        }}
      />
    </TooltipProvider>
  )
}
