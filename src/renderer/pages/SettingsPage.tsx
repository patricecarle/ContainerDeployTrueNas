import { useEffect, useState } from 'react'
import { useSettingsStore } from '../stores/settings-store'
import { Input } from '../components/common/Input'
import { Button } from '../components/common/Button'
import { LabelWithHelp } from '../components/common/Tooltip'

export function SettingsPage() {
  const { settings, loading, fetchSettings, updateSettings } = useSettingsStore()
  const [form, setForm] = useState({
    defaultDeployBasePath: '/mnt/pool/apps',
    defaultBranch: 'main',
    defaultHealthCheckTimeout: 60,
    sshTimeout: 10000,
    sshKeepalive: 5000,
    sshMaxRetries: 3,
    theme: 'system' as 'light' | 'dark' | 'system'
  })
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    fetchSettings()
  }, [])

  useEffect(() => {
    if (settings) {
      setForm({
        defaultDeployBasePath: settings.defaultDeployBasePath,
        defaultBranch: settings.defaultBranch,
        defaultHealthCheckTimeout: settings.defaultHealthCheckTimeout,
        sshTimeout: settings.sshTimeout,
        sshKeepalive: settings.sshKeepalive,
        sshMaxRetries: settings.sshMaxRetries,
        theme: settings.theme
      })
    }
  }, [settings])

  const handleSave = async () => {
    await updateSettings(form)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Settings</h1>

      <div className="max-w-xl space-y-6 rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Deployment Defaults</h2>

        <Input
          label="Default Deploy Base Path"
          value={form.defaultDeployBasePath}
          onChange={(e) => setForm({ ...form, defaultDeployBasePath: e.target.value })}
          tooltip={
            <span>
              The default remote directory used when adding new servers.
              Repositories will be cloned into subfolders here.
              <br /><br />
              <strong>Example:</strong> With path <code>/mnt/tank/apps</code>, a repo called <code>my-app</code> would be cloned to <code>/mnt/tank/apps/my-app</code>.
              <br /><br />
              Replace <code>pool</code> with your actual TrueNAS pool name.
            </span>
          }
        />

        <Input
          label="Default Branch"
          value={form.defaultBranch}
          onChange={(e) => setForm({ ...form, defaultBranch: e.target.value })}
          tooltip="The default git branch pre-filled in the Deploy page. Most repos use 'main' or 'master'."
        />

        <Input
          label="Health Check Timeout (seconds)"
          type="number"
          value={String(form.defaultHealthCheckTimeout)}
          onChange={(e) =>
            setForm({ ...form, defaultHealthCheckTimeout: parseInt(e.target.value, 10) || 60 })
          }
          tooltip={
            <span>
              How long to wait for the health check URL to return HTTP 200 after deployment.
              The tool polls every 5 seconds until this timeout is reached.
              <br /><br />
              Increase this for apps that take a long time to start (e.g. Java apps, large Docker builds).
            </span>
          }
        />

        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">SSH Connection</h2>

        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Timeout (ms)"
            type="number"
            value={String(form.sshTimeout)}
            onChange={(e) => setForm({ ...form, sshTimeout: parseInt(e.target.value, 10) || 10000 })}
            tooltip={
              <span>
                How long to wait for the initial SSH connection to be established (in milliseconds).
                <br /><br />
                <strong>Default:</strong> 10000 (10 seconds).
                Increase if your server is on a slow network or VPN.
              </span>
            }
          />
          <Input
            label="Keepalive (ms)"
            type="number"
            value={String(form.sshKeepalive)}
            onChange={(e) =>
              setForm({ ...form, sshKeepalive: parseInt(e.target.value, 10) || 5000 })
            }
            tooltip={
              <span>
                Interval between SSH keepalive packets (in milliseconds). Prevents the connection from being dropped by firewalls or NAT during long operations like Docker builds.
                <br /><br />
                <strong>Default:</strong> 5000 (5 seconds). Lower values are more reliable but use more bandwidth.
              </span>
            }
          />
          <Input
            label="Max Retries"
            type="number"
            value={String(form.sshMaxRetries)}
            onChange={(e) =>
              setForm({ ...form, sshMaxRetries: parseInt(e.target.value, 10) || 3 })
            }
            tooltip={
              <span>
                Number of times to retry a failed SSH command before giving up.
                Uses exponential backoff (2s, 4s, 8s...) between retries.
                <br /><br />
                <strong>Default:</strong> 3 retries. Set to 0 to disable retries.
              </span>
            }
          />
        </div>

        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Appearance</h2>

        <div className="space-y-1">
          <LabelWithHelp
            label="Theme"
            tooltip="Controls the color scheme of the application. 'System' follows your OS dark/light mode setting."
          />
          <select
            value={form.theme}
            onChange={(e) => setForm({ ...form, theme: e.target.value as any })}
            className="block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <Button onClick={handleSave} loading={loading}>
            Save Settings
          </Button>
          {saved && <span className="text-sm text-green-600">Saved!</span>}
        </div>
      </div>
    </div>
  )
}
