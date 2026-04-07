/**
 * Escape a string for safe use in a shell command.
 * Uses single-quote wrapping which prevents all shell interpretation.
 */
export function shellEscape(arg: string): string {
  if (arg === '') return "''"
  return "'" + arg.replace(/'/g, "'\\''") + "'"
}

/**
 * Build a command string with escaped arguments.
 * Usage: shellCommand('git', 'clone', repoUrl, targetPath)
 */
export function shellCommand(cmd: string, ...args: string[]): string {
  return [cmd, ...args.map(shellEscape)].join(' ')
}

/**
 * Validate a remote path to prevent injection.
 * Only allows alphanumeric, slashes, dots, hyphens, underscores, tildes.
 */
export function validateRemotePath(path: string): boolean {
  return /^[a-zA-Z0-9/_.\-~]+$/.test(path)
}

/**
 * Validate an environment variable name.
 */
export function validateEnvVarName(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)
}

/**
 * Build environment variable export string for shell.
 */
export function buildEnvExports(envVars: Record<string, string>): string {
  return Object.entries(envVars)
    .filter(([key]) => validateEnvVarName(key))
    .map(([key, value]) => `export ${key}=${shellEscape(value)}`)
    .join(' && ')
}
