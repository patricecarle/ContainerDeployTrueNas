import keytar from 'keytar'
import { KEYCHAIN_SERVICE } from '@shared/constants'

type SecretType = 'ssh-password' | 'key-passphrase' | 'git-token'

function buildKey(serverId: string, secretType: SecretType): string {
  return `${serverId}/${secretType}`
}

export async function getSecret(serverId: string, secretType: SecretType): Promise<string | null> {
  try {
    return await keytar.getPassword(KEYCHAIN_SERVICE, buildKey(serverId, secretType))
  } catch {
    return null
  }
}

export async function setSecret(
  serverId: string,
  secretType: SecretType,
  value: string
): Promise<void> {
  await keytar.setPassword(KEYCHAIN_SERVICE, buildKey(serverId, secretType), value)
}

export async function deleteSecret(serverId: string, secretType: SecretType): Promise<boolean> {
  try {
    return await keytar.deletePassword(KEYCHAIN_SERVICE, buildKey(serverId, secretType))
  } catch {
    return false
  }
}

export async function deleteAllSecrets(serverId: string): Promise<void> {
  const types: SecretType[] = ['ssh-password', 'key-passphrase', 'git-token']
  await Promise.all(types.map((t) => deleteSecret(serverId, t)))
}
