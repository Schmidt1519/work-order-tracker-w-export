import type { AuditEntry, Technician, WorkOrder } from '../lib/types'
import { AuditLog } from './AuditLog'

type Props = {
  order: WorkOrder
  technicians: Technician[]
  auditEntries: AuditEntry[]
  onClose: () => void
}

/** Read-only change history for one work order (technician view). */
export function HistoryPanel({ order, technicians, auditEntries, onClose }: Props) {
  const headingId = `history-${order.id}-heading`

  return (
    <section className="panel" aria-labelledby={headingId}>
      <h2 id={headingId}>History of {order.id}</h2>
      <AuditLog
        entries={auditEntries.filter((e) => e.workOrderId === order.id)}
        technicians={technicians}
      />
      <button type="button" onClick={onClose}>
        Close
      </button>
    </section>
  )
}
