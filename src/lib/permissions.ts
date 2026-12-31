import type { CurrentUser, Technician, WorkOrder } from './types'
import type { WorkOrderPatch } from './workOrderUpdate'

// What each view can see and do. There is no login or server, so this keeps the UI
// consistent; it is not security. A real version needs the same checks on the server.

export const DISPATCHER: CurrentUser = { role: 'dispatcher', technicianId: null }

export type Action = 'create' | 'edit' | 'changeStatus' | 'import' | 'reset'

export function ordersVisibleTo(orders: WorkOrder[], user: CurrentUser): WorkOrder[] {
  if (user.role !== 'technician') return orders
  return orders.filter((o) => user.technicianId !== null && o.technicianId === user.technicianId)
}

/** Why the user can't do this, or null if they can. */
export function checkAllowed(user: CurrentUser, action: Action, order?: WorkOrder): string | null {
  if (user.role !== 'technician') return null
  if (action !== 'changeStatus') return 'Only a dispatcher can do that'
  return order && ordersVisibleTo([order], user).length > 0
    ? null
    : 'Technicians can only change their own work orders'
}

/** A patch holding only a status is a status move; anything else is an edit. */
export function actionFor(patch: WorkOrderPatch): Action {
  return Object.keys(patch).every((key) => key === 'status') ? 'changeStatus' : 'edit'
}

/** The name written to the audit log. */
export function actorFor(user: CurrentUser, technicians: Technician[]): string {
  if (user.role !== 'technician') return user.role
  return technicians.find((t) => t.id === user.technicianId)?.name ?? user.role
}
