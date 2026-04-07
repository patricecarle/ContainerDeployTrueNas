import { CheckCircle, XCircle, Circle, Loader, MinusCircle } from 'lucide-react'
import type { DeployStep } from '@shared/types'

const stepLabels: Record<string, string> = {
  'validate-connection': 'Validate Connection',
  'detect-environment': 'Detect Environment',
  'check-dependencies': 'Check Dependencies',
  'clone-or-pull': 'Clone / Pull Repository',
  'checkout-commit': 'Checkout Commit',
  'detect-deploy-method': 'Detect Deploy Method',
  'build-image': 'Build Image',
  'stop-existing': 'Stop Existing Containers',
  'start-containers': 'Start Containers',
  'health-check': 'Health Check',
  'record-history': 'Record History'
}

function StepIcon({ status }: { status: string }) {
  switch (status) {
    case 'success':
      return <CheckCircle className="h-5 w-5 text-green-500" />
    case 'failed':
      return <XCircle className="h-5 w-5 text-red-500" />
    case 'running':
      return <Loader className="h-5 w-5 animate-spin text-blue-500" />
    case 'skipped':
      return <MinusCircle className="h-5 w-5 text-gray-400" />
    default:
      return <Circle className="h-5 w-5 text-gray-300 dark:text-gray-600" />
  }
}

export function DeployStepIndicator({ steps }: { steps: DeployStep[] }) {
  if (steps.length === 0) return null

  return (
    <div className="space-y-1">
      {steps.map((step, i) => (
        <div key={step.name} className="flex items-start gap-3">
          <div className="flex flex-col items-center">
            <StepIcon status={step.status} />
            {i < steps.length - 1 && (
              <div className="my-0.5 h-4 w-px bg-gray-200 dark:bg-gray-700" />
            )}
          </div>
          <div className="flex-1 pb-1">
            <div
              className={`text-sm font-medium ${
                step.status === 'running'
                  ? 'text-blue-600 dark:text-blue-400'
                  : step.status === 'failed'
                    ? 'text-red-600 dark:text-red-400'
                    : step.status === 'success'
                      ? 'text-gray-900 dark:text-gray-100'
                      : 'text-gray-400 dark:text-gray-500'
              }`}
            >
              {stepLabels[step.name] ?? step.name}
            </div>
            {step.message && (
              <p className="text-xs text-gray-500 dark:text-gray-400">{step.message}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
