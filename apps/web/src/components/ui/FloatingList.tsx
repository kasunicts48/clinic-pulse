import {
  useLayoutEffect,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'

const GAP_PX = 4
const VIEWPORT_PAD_PX = 8

export interface FloatingListProps {
  anchorRef: RefObject<HTMLElement | null>
  open: boolean
  children: ReactNode
  id?: string
  role?: string
  className?: string
  /** Cap list height in px (default 192 = max-h-48). */
  maxHeight?: number
}

type Placement = {
  style: CSSProperties
}

function computePlacement(
  anchor: HTMLElement,
  maxHeight: number,
): Placement {
  const rect = anchor.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD_PX
  const spaceAbove = rect.top - VIEWPORT_PAD_PX
  const preferBelow =
    spaceBelow >= Math.min(maxHeight, 120) || spaceBelow >= spaceAbove
  const available = preferBelow ? spaceBelow : spaceAbove
  const height = Math.max(80, Math.min(maxHeight, available))

  const left = Math.min(
    Math.max(VIEWPORT_PAD_PX, rect.left),
    window.innerWidth - VIEWPORT_PAD_PX - Math.min(rect.width, window.innerWidth - VIEWPORT_PAD_PX * 2),
  )
  const width = Math.min(rect.width, window.innerWidth - left - VIEWPORT_PAD_PX)

  if (preferBelow) {
    return {
      style: {
        position: 'fixed',
        top: rect.bottom + GAP_PX,
        left,
        width,
        maxHeight: height,
        zIndex: 80,
      },
    }
  }

  return {
    style: {
      position: 'fixed',
      bottom: window.innerHeight - rect.top + GAP_PX,
      left,
      width,
      maxHeight: height,
      zIndex: 80,
    },
  }
}

/**
 * Portals a suggestion list to document.body with fixed positioning,
 * flipping above the anchor when there is not enough room below.
 */
export function FloatingList({
  anchorRef,
  open,
  children,
  id,
  role = 'listbox',
  className = '',
  maxHeight = 192,
}: FloatingListProps) {
  const [placement, setPlacement] = useState<Placement | null>(null)

  useLayoutEffect(() => {
    if (!open) {
      setPlacement(null)
      return
    }

    const update = () => {
      const anchor = anchorRef.current
      if (!anchor) {
        return
      }
      setPlacement(computePlacement(anchor, maxHeight))
    }

    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [anchorRef, open, maxHeight])

  if (!open || !placement || typeof document === 'undefined') {
    return null
  }

  return createPortal(
    <ul
      id={id}
      role={role}
      className={`overflow-y-auto rounded-md border border-border bg-surface shadow-lg ${className}`.trim()}
      style={placement.style}
    >
      {children}
    </ul>,
    document.body,
  )
}
