import { useState } from 'react'
import { Input } from '../common/Input'
import { Button } from '../common/Button'
import { Tooltip, LabelWithHelp } from '../common/Tooltip'
import { Info } from 'lucide-react'
import type { CreateServerInput } from '@shared/types'

interface ServerFormProps {
  initial?: Partial<CreateServerInput & { password?: string; passphrase?: string }>
  onSubmit: (data: CreateServerInput, password?: string, passphrase?: string) => Promise<void>
  onCancel: () => void
  submitLabel?: string
}

export function ServerForm({ initial, onSubmit, onCancel, submitLabel = 'Add Server' }: ServerFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [host, setHost] = useState(initial?.host ?? '')
  const [port, setPort] = useState(String(initial?.port ?? 22))
  const [username, setUsername] = useState(initial?.username ?? '')
  const [authMethod, setAuthMethod] = useState<'key' | 'password'>(initial?.authMethod ?? 'key')
  const [privateKeyPath, setPrivateKeyPath] = useState(initial?.privateKeyPath ?? '')
  const [password, setPassword] = useState(initial?.password ?? '')
  const [passphrase, setPassphrase] = useState(initial?.passphrase ?? '')
  const [deployBasePath, setDeployBasePath] = useState(initial?.deployBasePath ?? '/mnt/pool/apps')
  const [tags, setTags] = useState(initial?.tags?.join(', ') ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleBrowseKey = async () => {
    const path = await window.api.invoke('dialog:open-file', {
      filters: [{ name: 'All Files', extensions: ['*'] }]
    })
    if (path) setPrivateKeyPath(path as string)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      await onSubmit(
        {
          name,
          host,
          port: parseInt(port, 10),
          username,
          authMethod,
          privateKeyPath: authMethod === 'key' ? privateKeyPath : undefined,
          deployBasePath,
          tags: tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        },
        authMethod === 'password' ? password : undefined,
        authMethod === 'key' && passphrase ? passphrase : undefined
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Getting started help box */}
      <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
        <div className="text-xs leading-relaxed text-blue-800 dark:text-blue-200">
          <p className="font-medium">How to connect to your TrueNAS server</p>
          <p className="mt-1">
            You need SSH access to your TrueNAS SCALE server. In the TrueNAS web UI, go to{' '}
            <strong>System &gt; Services</strong> and enable <strong>SSH</strong>.
            Then go to <strong>Credentials &gt; Local Users</strong> to find your username
            (usually <code className="rounded bg-blue-100 px-1 dark:bg-blue-900">truenas_admin</code> or <code className="rounded bg-blue-100 px-1 dark:bg-blue-900">root</code>).
            The host is your TrueNAS server's IP address, visible in the browser URL bar when you access the web UI.
          </p>
        </div>
      </div>

      <Input
        label="Server Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="My TrueNAS"
        required
        tooltip="A friendly name to identify this server in the app. Can be anything you want (e.g. 'NAS-Prod', 'Home Lab')."
      />

      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <Input
            label="Host / IP"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="10.0.0.116"
            required
            tooltip={
              <span>
                The IP address or hostname of your TrueNAS server.
                <br /><br />
                <strong>How to find it:</strong> Look at the URL in your browser when you access the TrueNAS web UI (e.g. http://<strong>10.0.0.116</strong>).
                You can also find it in TrueNAS under <strong>Network &gt; Global Configuration</strong>.
                <br /><br />
                If using a hostname, make sure it resolves from this machine.
              </span>
            }
          />
        </div>
        <Input
          label="Port"
          type="number"
          value={port}
          onChange={(e) => setPort(e.target.value)}
          tooltip={
            <span>
              SSH port number (default: <strong>22</strong>).
              <br /><br />
              Only change this if you configured a custom SSH port in TrueNAS under <strong>System &gt; Services &gt; SSH</strong> &gt; Configure.
            </span>
          }
        />
      </div>

      <Input
        label="Username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="truenas_admin"
        required
        tooltip={
          <span>
            The SSH user on your TrueNAS server.
            <br /><br />
            <strong>TrueNAS SCALE 25.04+:</strong> The default admin user is <code>truenas_admin</code>.
            <br />
            <strong>Older versions:</strong> May use <code>root</code>.
            <br /><br />
            Check your users in TrueNAS under <strong>Credentials &gt; Local Users</strong>. The user must have SSH login enabled and a home directory.
          </span>
        }
      />

      {/* Auth method */}
      <div className="space-y-2">
        <LabelWithHelp
          label="Authentication"
          tooltip={
            <span>
              <strong>SSH Key (recommended):</strong> More secure, no password needed after setup. Uses a key pair (public + private key).
              <br /><br />
              <strong>Password:</strong> Simpler to set up but less secure. The password is stored safely in your OS keychain (Windows Credential Manager / macOS Keychain).
              <br /><br />
              If unsure, use SSH key authentication. See the help below for how to set it up.
            </span>
          }
        />
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="auth"
              checked={authMethod === 'key'}
              onChange={() => setAuthMethod('key')}
              className="text-blue-600"
            />
            SSH Key (recommended)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="auth"
              checked={authMethod === 'password'}
              onChange={() => setAuthMethod('password')}
              className="text-blue-600"
            />
            Password
          </label>
        </div>
      </div>

      {authMethod === 'key' && (
        <>
          {/* SSH key help box */}
          <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="text-xs leading-relaxed text-amber-800 dark:text-amber-200">
              <p className="font-medium">Setting up SSH key authentication</p>
              <ol className="mt-1 list-inside list-decimal space-y-1">
                <li>
                  If you don't have a key yet, open a terminal and run:<br />
                  <code className="rounded bg-amber-100 px-1 dark:bg-amber-900">ssh-keygen -t ed25519</code>
                </li>
                <li>
                  Your key pair is saved to:<br />
                  Windows: <code className="rounded bg-amber-100 px-1 dark:bg-amber-900">C:\Users\YourName\.ssh\id_ed25519</code><br />
                  Mac/Linux: <code className="rounded bg-amber-100 px-1 dark:bg-amber-900">~/.ssh/id_ed25519</code>
                </li>
                <li>
                  Copy the <strong>public</strong> key to your TrueNAS server:<br />
                  <code className="rounded bg-amber-100 px-1 dark:bg-amber-900">ssh-copy-id -i ~/.ssh/id_ed25519.pub user@your-truenas-ip</code>
                </li>
                <li>
                  Or paste the public key content in TrueNAS under <strong>Credentials &gt; Local Users &gt; Edit user &gt; SSH Public Key</strong>.
                </li>
              </ol>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <Input
                label="Private Key Path"
                value={privateKeyPath}
                onChange={(e) => setPrivateKeyPath(e.target.value)}
                placeholder="C:\Users\YourName\.ssh\id_ed25519"
                tooltip={
                  <span>
                    Path to your SSH <strong>private</strong> key file on <em>this computer</em> (not the server).
                    <br /><br />
                    <strong>Common locations:</strong>
                    <br />Windows: <code>C:\Users\YourName\.ssh\id_ed25519</code>
                    <br />Mac/Linux: <code>~/.ssh/id_ed25519</code>
                    <br /><br />
                    Use the Browse button to find it. The file is usually named <code>id_ed25519</code> or <code>id_rsa</code> (without the .pub extension).
                    <br /><br />
                    <strong>Never share your private key.</strong> It stays on your machine. Only the <code>.pub</code> file goes on the server.
                  </span>
                }
              />
            </div>
            <div className="flex items-end">
              <Button type="button" variant="secondary" size="md" onClick={handleBrowseKey}>
                Browse
              </Button>
            </div>
          </div>
          <Input
            label="Key Passphrase"
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            hint="Leave empty if your key has no passphrase"
            tooltip={
              <span>
                If you set a passphrase when creating your SSH key, enter it here.
                <br /><br />
                If you just pressed Enter during <code>ssh-keygen</code> (no passphrase), leave this empty.
                <br /><br />
                The passphrase is stored securely in your OS keychain.
              </span>
            }
          />
        </>
      )}

      {authMethod === 'password' && (
        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Stored securely in your OS keychain (never saved to disk in plain text)"
          required
          tooltip={
            <span>
              The SSH password for this user on the TrueNAS server.
              <br /><br />
              This is the same password you use to log in to the TrueNAS web UI (for the same user).
              <br /><br />
              <strong>Security:</strong> The password is stored in your OS keychain (Windows Credential Manager / macOS Keychain / Linux Secret Service), never in a config file.
            </span>
          }
        />
      )}

      <Input
        label="Deploy Base Path"
        value={deployBasePath}
        onChange={(e) => setDeployBasePath(e.target.value)}
        tooltip={
          <span>
            The directory on the TrueNAS server where repositories will be cloned.
            <br /><br />
            <strong>Default:</strong> <code>/mnt/pool/apps</code>
            <br /><br />
            Each deployed repo gets its own subfolder here (e.g. <code>/mnt/pool/apps/my-app</code>).
            <br /><br />
            <strong>Important:</strong> This path must be on a dataset/pool that has enough storage. On TrueNAS, <code>/mnt</code> is where your storage pools are mounted.
            Check your pools in TrueNAS under <strong>Storage</strong>.
            Replace <code>pool</code> with your actual pool name (e.g. <code>/mnt/tank/apps</code>).
          </span>
        }
      />

      <Input
        label="Tags"
        value={tags}
        onChange={(e) => setTags(e.target.value)}
        placeholder="production, rack-1"
        hint="Comma-separated tags for organizing servers"
        tooltip="Optional labels to categorize your servers (e.g. 'production', 'staging', 'home-lab'). Useful when you have multiple servers."
      />

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
