export interface RemoteFileEntry {
  name: string
  path: string
  isDirectory: boolean
  size: string
  modified: string
  permissions: string
}

export interface TransferRequest {
  sourceServerId: string
  targetServerId: string
  sourcePath: string
  targetPath: string
  useTar: boolean
}

export interface TransferProgress {
  status: 'preparing' | 'compressing' | 'transferring' | 'extracting' | 'complete' | 'failed'
  message: string
  percent?: number
  bytesTransferred?: string
  totalSize?: string
}

export interface TransferResult {
  success: boolean
  message: string
  sourcePath: string
  targetPath: string
  duration: number
  size?: string
}
