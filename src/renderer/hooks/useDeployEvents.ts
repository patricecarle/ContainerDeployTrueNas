import { useCallback, useEffect } from 'react'
import { IPC_CHANNELS } from '@shared/types'
import { useDeployStore } from '../stores/deploy-store'

export function useDeployEvents() {
  const { addLog, updateStep, setResult } = useDeployStore()

  const handleStepUpdate = useCallback(
    (data: unknown) => {
      const { step } = data as { step: any }
      updateStep(step)
    },
    [updateStep]
  )

  const handleLog = useCallback(
    (data: unknown) => {
      const entry = data as { message: string; timestamp: string }
      addLog({ timestamp: entry.timestamp, message: entry.message })
    },
    [addLog]
  )

  const handleComplete = useCallback(
    (result: unknown) => {
      setResult(result as any)
    },
    [setResult]
  )

  useEffect(() => {
    const unsub1 = window.api.on(IPC_CHANNELS.DEPLOY_STEP_UPDATE, handleStepUpdate)
    const unsub2 = window.api.on(IPC_CHANNELS.LOG_STREAM, handleLog)
    const unsub3 = window.api.on(IPC_CHANNELS.DEPLOY_COMPLETE, handleComplete)

    return () => {
      unsub1()
      unsub2()
      unsub3()
    }
  }, [handleStepUpdate, handleLog, handleComplete])
}
