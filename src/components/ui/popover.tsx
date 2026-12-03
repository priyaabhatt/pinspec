import * as React from 'react'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { cn } from '@/lib/utils'
import { usePortalContainer } from './portal'

export const Popover = PopoverPrimitive.Root
export const PopoverTrigger = PopoverPrimitive.Trigger

export function PopoverContent({
  className,
  align = 'start',
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  const container = usePortalContainer()
  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'pointer-events-auto z-50 rounded-lg border bg-popover text-popover-foreground shadow-float outline-none',
          // Grows from the trigger on open; closing (Esc, a click away) is instant.
          'origin-(--radix-popover-content-transform-origin) transition-[opacity,scale] duration-150 ease-out starting:scale-[0.97] starting:opacity-0',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}
