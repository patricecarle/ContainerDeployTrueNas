export interface SSHConnectionConfig {
  host: string
  port: number
  username: string
  password?: string
  privateKey?: Buffer
  passphrase?: string
  readyTimeout: number
  keepaliveInterval: number
}

export interface SSHExecResult {
  code: number
  stdout: string
  stderr: string
  timedOut: boolean
}

export interface SSHExecOptions {
  timeout?: number
  cwd?: string
  env?: Record<string, string>
  onStdout?: (data: string) => void
  onStderr?: (data: string) => void
}
