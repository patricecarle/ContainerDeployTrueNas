import { Badge } from '../common/Badge'
import type { ServerStatus } from '@shared/types'

export function ServerStatusBadge({ status }: { status?: ServerStatus }) {
  if (!status) {
    return <Badge variant="neutral">Unknown</Badge>
  }

  if (status.online) {
    return (
      <Badge variant="success" dot>
        Online
      </Badge>
    )
  }

  return (
    <Badge variant="error" dot>
      Offline
    </Badge>
  )
}
