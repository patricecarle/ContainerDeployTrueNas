import { useEffect, useRef } from 'react'

interface TerminalOutputProps {
  lines: Array<{ timestamp: string; message: string }>
  maxHeight?: string
}

export function TerminalOutput({ lines, maxHeight = '400px' }: TerminalOutputProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const autoScroll = useRef(true)

  useEffect(() => {
    if (autoScroll.current && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight
    }
  }, [lines])

  const handleScroll = () => {
    const el = containerRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50
    autoScroll.current = atBottom
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="overflow-auto rounded-lg border border-gray-200 bg-gray-950 font-mono text-sm dark:border-gray-700"
      style={{ maxHeight }}
    >
      <div className="p-3 text-gray-300">
        {lines.length === 0 && (
          <div className="text-gray-600">Waiting for output...</div>
        )}
        {lines.map((line, i) => (
          <div key={i} className="whitespace-pre-wrap break-all leading-relaxed">
            <span className="mr-2 text-gray-600 text-xs">
              {new Date(line.timestamp).toLocaleTimeString()}
            </span>
            <span
              className={
                line.message.includes('ERROR') || line.message.includes('failed')
                  ? 'text-red-400'
                  : line.message.includes('WARNING')
                    ? 'text-amber-400'
                    : line.message.includes('success') || line.message.includes('✓')
                      ? 'text-green-400'
                      : ''
              }
            >
              {line.message}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
