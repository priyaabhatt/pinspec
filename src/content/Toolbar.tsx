import { useEffect, useRef, useState } from 'react'
import { MousePointer2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/** Matches the manifest's _execute_action command; users can rebind it in chrome://extensions/shortcuts. */
const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥⇧P' : 'Alt+Shift+P'

export interface Toast {
  text: string
  tone: 'ok' | 'error'
  /** Fading out; it's removed when the fade ends. */
  leaving?: boolean
}

interface Props {
  selecting: boolean
  toast: Toast | null
  /** The Select button, so focus can return to it when a card closes. */
  selectRef: React.Ref<HTMLButtonElement>
  onSelect: () => void
  onClose: () => void
}

/** Ghost buttons restyled for the dark toolbar. */
const TOOLBAR_BUTTON = 'hover:bg-toolbar-accent active:bg-toolbar-accent/70 hover:text-toolbar-foreground focus-visible:ring-toolbar-foreground/70'

/** Floating toolbar: two icons, never expands. Drag it by its edge. */

export function Toolbar({ selecting, toast, selectRef, onSelect, onClose }: Props) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  // Keep it on screen when the window shrinks; it's the only way to turn pinspec off.
  useEffect(() => {
    const fit = () =>
      setPos((p) => {
        if (!p || !ref.current) return p
        const r = ref.current.getBoundingClientRect()
        return { x: Math.max(0, Math.min(p.x, window.innerWidth - r.width)), y: Math.max(0, Math.min(p.y, window.innerHeight - r.height)) }
      })
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // Drag with the main button only. Pointer capture keeps the moves coming outside the toolbar,
  // and losing it (a release anywhere, a context menu, a window switch) always ends the drag.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as Element).closest('button') || !ref.current) return
    const el = e.currentTarget
    const r = ref.current.getBoundingClientRect()
    const dx = e.clientX - r.left
    const dy = e.clientY - r.top
    const move = (ev: PointerEvent) => {
      if (!(ev.buttons & 1)) return end()
      setPos({
        x: Math.min(Math.max(0, ev.clientX - dx), window.innerWidth - r.width),
        y: Math.min(Math.max(0, ev.clientY - dy), window.innerHeight - r.height),
      })
    }
    const end = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('lostpointercapture', end)
    }
    el.setPointerCapture(e.pointerId)
    el.addEventListener('pointermove', move)
    el.addEventListener('lostpointercapture', end)
    e.preventDefault()
  }

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      className="pointer-events-auto fixed z-30 flex cursor-grab items-center gap-1 rounded-xl border border-white/20 bg-toolbar p-1.5 text-toolbar-foreground shadow-float active:cursor-grabbing"
      style={pos ? { left: pos.x, top: pos.y } : { left: '50%', bottom: 24, transform: 'translateX(-50%)' }}
    >
      <Tooltip label={selecting ? 'Selecting… click an element' : 'Select an element'} shortcut={selecting ? 'Esc to cancel' : undefined}>
        <Button
          ref={selectRef}
          variant="ghost"
          size="icon"
          aria-label="Select an element"
          aria-pressed={selecting}
          // The second click of a double-click would undo the first.
          onClick={(e) => e.detail <= 1 && onSelect()}
          // No fade: Esc (a key) ends selecting, and the highlight should go with the overlay at once.
          className={cn(TOOLBAR_BUTTON, 'transition-none', selecting && 'bg-highlight text-white hover:bg-highlight hover:text-white')}
        >
          <MousePointer2 />
        </Button>
      </Tooltip>
      <Tooltip label="Turn off pinspec" shortcut={SHORTCUT}>
        <Button variant="ghost" size="icon" aria-label="Turn off pinspec" onClick={onClose} className={TOOLBAR_BUTTON}>
          <X />
        </Button>
      </Tooltip>
      {/* Always in the DOM, so screen readers announce the message when it's set. It appears at once
          (⌘↵ can trigger it) and fades out when its time is up. */}
      <div role={toast?.tone === 'error' ? 'alert' : 'status'} className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2">
        {toast && (
          <div
            className={cn(
              'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium shadow-md transition-opacity duration-150 ease-out',
              toast.tone === 'ok' ? 'bg-primary text-primary-foreground' : 'bg-destructive text-white',
              toast.leaving && 'opacity-0',
            )}
          >
            {toast.text}
          </div>
        )}
      </div>
    </div>
  )
}
