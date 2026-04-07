export class AppError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: unknown
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export class SSHConnectionError extends AppError {
  constructor(host: string, reason: string) {
    super(`SSH connection to ${host} failed: ${reason}`, 'SSH_CONNECTION_ERROR')
    this.name = 'SSHConnectionError'
  }
}

export class SSHExecError extends AppError {
  constructor(command: string, exitCode: number, stderr: string) {
    super(
      `Command failed (exit ${exitCode}): ${command}\n${stderr}`,
      'SSH_EXEC_ERROR',
      { command, exitCode, stderr }
    )
    this.name = 'SSHExecError'
  }
}

export class DeployError extends AppError {
  constructor(step: string, message: string, details?: unknown) {
    super(`Deploy failed at "${step}": ${message}`, 'DEPLOY_ERROR', details)
    this.name = 'DeployError'
  }
}

export class ConfigError extends AppError {
  constructor(message: string) {
    super(message, 'CONFIG_ERROR')
    this.name = 'ConfigError'
  }
}

export class GitError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 'GIT_ERROR', details)
    this.name = 'GitError'
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 'VALIDATION_ERROR', details)
    this.name = 'ValidationError'
  }
}
