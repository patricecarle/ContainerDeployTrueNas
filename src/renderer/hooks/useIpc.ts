import { useEffect } from 'react'

export function useIpcEvent(channel: string, handler: (...args: unknown[]) => void) {
  useEffect(() => {
    const unsubscribe = window.api.on(channel, handler)
    return unsubscribe
  }, [channel, handler])
}
