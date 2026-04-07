import { useState, useRef, useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { HelpCircle } from 'lucide-react'

interface TooltipProps {
  content: string | ReactNode
  children?: ReactNode
  maxWidth?: string
}

export function Tooltip({ content, children, maxWidth = '280px' }: TooltipProps) {
  const [visible, setVisible] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0 })
  const triggerRef = useRef<HTMLSpanElement>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const show = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      if (triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect()
        setCoords({
          top: rect.top - 8,
          left: rect.left + rect.width / 2
        })
      }
      setVisible(true)
    }, 250)
  }

  const hide = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    setVisible(false)
  }

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  return (
    <>
      <span
        ref={triggerRef}
        className="inline-flex cursor-help"
        onMouseEnter={show}
        onMouseLeave={hide}
      >
        {children ?? (
          <HelpCircle className="h-3.5 w-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" />
        )}
      </span>
      {visible &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[9999]"
            style={{
              top: coords.top,
              left: coords.left,
              transform: 'translate(-50%, -100%)',
              maxWidth
            }}
          >
            <div className="rounded-lg bg-gray-800 px-3 py-2 text-xs leading-relaxed text-gray-100 shadow-xl dark:bg-gray-200 dark:text-gray-800">
              {content}
            </div>
            <div className="mx-auto h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent border-t-gray-800 dark:border-t-gray-200" />
          </div>,
          document.body
        )}
    </>
  )
}

interface LabelWithHelpProps {
  label: string
  tooltip: string | ReactNode
  htmlFor?: string
}

export function LabelWithHelp({ label, tooltip, htmlFor }: LabelWithHelpProps) {
  return (
    <label
      htmlFor={htmlFor}
      className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-300"
    >
      {label}
      <Tooltip content={tooltip} />
    </label>
  )
}
