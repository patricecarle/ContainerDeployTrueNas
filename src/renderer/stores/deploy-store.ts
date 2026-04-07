import { create } from 'zustand'
import type { DeployRequest, DeployResult, DeployStep, GitCommitInfo } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'

interface LogLine {
  timestamp: string
  message: string
}

interface DeployStore {
  currentDeployId: string | null
  steps: DeployStep[]
  logs: LogLine[]
  result: DeployResult | null
  deploying: boolean
  commits: GitCommitInfo[]
  fetchingCommits: boolean

  startDeploy: (request: DeployRequest) => Promise<DeployResult>
  cancelDeploy: () => void
  fetchCommits: (repoUrl: string, branch: string, token?: string) => Promise<void>
  clearState: () => void
  addLog: (line: LogLine) => void
  updateStep: (step: DeployStep) => void
  setResult: (result: DeployResult) => void
}

const MAX_LOG_LINES = 10_000

export const useDeployStore = create<DeployStore>((set, get) => ({
  currentDeployId: null,
  steps: [],
  logs: [],
  result: null,
  deploying: false,
  commits: [],
  fetchingCommits: false,

  startDeploy: async (request) => {
    set({ deploying: true, steps: [], logs: [], result: null, currentDeployId: null })
    try {
      const result = (await window.api.invoke(IPC_CHANNELS.DEPLOY_START, request)) as DeployResult
      set({ result, deploying: false, currentDeployId: result.deployId })
      return result
    } catch (err) {
      set({ deploying: false })
      throw err
    }
  },

  cancelDeploy: () => {
    const { currentDeployId } = get()
    if (currentDeployId) {
      window.api.invoke(IPC_CHANNELS.DEPLOY_CANCEL, currentDeployId)
    }
  },

  fetchCommits: async (repoUrl, branch, token) => {
    set({ fetchingCommits: true, commits: [] })
    try {
      const commits = (await window.api.invoke(
        IPC_CHANNELS.GIT_FETCH_COMMITS,
        repoUrl,
        branch,
        token
      )) as GitCommitInfo[]
      set({ commits, fetchingCommits: false })
    } catch (err) {
      set({ fetchingCommits: false, commits: [] })
      throw err
    }
  },

  clearState: () => {
    set({ currentDeployId: null, steps: [], logs: [], result: null, deploying: false })
  },

  addLog: (line) => {
    set((state) => {
      const logs = [...state.logs, line]
      if (logs.length > MAX_LOG_LINES) logs.shift()
      return { logs }
    })
  },

  updateStep: (step) => {
    set((state) => {
      const steps = [...state.steps]
      const idx = steps.findIndex((s) => s.name === step.name)
      if (idx >= 0) {
        steps[idx] = step
      } else {
        steps.push(step)
      }
      return { steps }
    })
  },

  setResult: (result) => {
    set({ result, deploying: false })
  }
}))
