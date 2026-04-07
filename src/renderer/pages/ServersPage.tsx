import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { useServerStore } from '../stores/server-store'
import { ServerCard } from '../components/server/ServerCard'
import { ServerForm } from '../components/server/ServerForm'
import { Modal } from '../components/common/Modal'
import { Button } from '../components/common/Button'
import type { ServerConfig, CreateServerInput } from '@shared/types'

export function ServersPage() {
  const { servers, statuses, fetchServers, createServer, updateServer, deleteServer, fetchStatus } =
    useServerStore()
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingServer, setEditingServer] = useState<ServerConfig | null>(null)

  useEffect(() => {
    fetchServers()
  }, [])

  // Fetch status for all servers on mount
  useEffect(() => {
    servers.forEach((s) => fetchStatus(s.id))
  }, [servers.length])

  const handleCreate = async (
    input: CreateServerInput,
    password?: string,
    passphrase?: string
  ) => {
    await createServer(input, password, passphrase)
    setShowAddModal(false)
  }

  const handleUpdate = async (
    input: CreateServerInput,
    password?: string,
    passphrase?: string
  ) => {
    if (!editingServer) return
    await updateServer(editingServer.id, input, password, passphrase)
    setEditingServer(null)
  }

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`Delete server "${name}"? This cannot be undone.`)) {
      await deleteServer(id)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Servers</h1>
        <Button onClick={() => setShowAddModal(true)} icon={<Plus className="h-4 w-4" />}>
          Add Server
        </Button>
      </div>

      {servers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center dark:border-gray-600 dark:bg-gray-900">
          <p className="text-gray-500">No servers configured. Add your first TrueNAS server to get started.</p>
          <Button className="mt-4" onClick={() => setShowAddModal(true)}>
            Add Server
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {servers.map((server) => (
            <ServerCard
              key={server.id}
              server={server}
              status={statuses.get(server.id)}
              onEdit={() => setEditingServer(server)}
              onDelete={() => handleDelete(server.id, server.name)}
            />
          ))}
        </div>
      )}

      {/* Add Server Modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add Server"
        maxWidth="max-w-xl"
      >
        <ServerForm
          key="add"
          onSubmit={handleCreate}
          onCancel={() => setShowAddModal(false)}
        />
      </Modal>

      {/* Edit Server Modal */}
      <Modal
        open={editingServer !== null}
        onClose={() => setEditingServer(null)}
        title={`Edit Server — ${editingServer?.name ?? ''}`}
        maxWidth="max-w-xl"
      >
        {editingServer && (
          <ServerForm
            key={editingServer.id}
            initial={{
              name: editingServer.name,
              host: editingServer.host,
              port: editingServer.port,
              username: editingServer.username,
              authMethod: editingServer.authMethod,
              privateKeyPath: editingServer.privateKeyPath,
              serverType: editingServer.serverType,
              deployBasePath: editingServer.deployBasePath,
              tags: editingServer.tags
            }}
            onSubmit={handleUpdate}
            onCancel={() => setEditingServer(null)}
            submitLabel="Save Changes"
          />
        )}
      </Modal>
    </div>
  )
}
