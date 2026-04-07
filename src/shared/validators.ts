import { z } from 'zod'

export const ServerConfigSchema = z.object({
  name: z.string().min(1, 'Server name is required').max(100),
  host: z.string().min(1, 'Host is required'),
  port: z.number().int().min(1).max(65535).default(22),
  username: z.string().min(1, 'Username is required'),
  authMethod: z.enum(['key', 'password']),
  privateKeyPath: z.string().optional(),
  serverType: z.enum(['SCALE', 'CORE']).optional(),
  deployBasePath: z.string().default('/mnt/pool/apps'),
  tags: z.array(z.string()).default([])
})

export const DeployRequestSchema = z.object({
  serverId: z.string().uuid(),
  repoUrl: z
    .string()
    .refine(
      (url) => url.startsWith('https://') || url.startsWith('http://') || url.startsWith('git@'),
      'Must be a valid git URL (https:// or git@)'
    ),
  branch: z.string().min(1).default('main'),
  commit: z.string().optional(),
  subDirectory: z.string().optional(),
  envVars: z.record(z.string()).default({}),
  dryRun: z.boolean().default(false),
  forceRebuild: z.boolean().default(false),
  gitToken: z.string().optional(),
  healthCheckUrl: z.string().url().optional(),
  healthCheckTimeoutSec: z.number().int().min(5).max(600).default(60)
})

export const RemotePathSchema = z
  .string()
  .regex(/^[a-zA-Z0-9/_.\-~]+$/, 'Path contains invalid characters')

export const EnvVarNameSchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Invalid environment variable name')

export type ValidatedServerConfig = z.infer<typeof ServerConfigSchema>
export type ValidatedDeployRequest = z.infer<typeof DeployRequestSchema>
