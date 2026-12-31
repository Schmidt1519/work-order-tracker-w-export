import { describe, expect, it } from 'vitest'
import { sampleState } from './appState'
import { DISPATCHER, actionFor, actorFor, checkAllowed, ordersVisibleTo } from './permissions'
import type { CurrentUser } from './types'

const state = sampleState('2026-12-09T12:00:00Z')
const nguyen: CurrentUser = { role: 'technician', technicianId: 'tech-t-nguyen' }
const byId = (id: string) => state.workOrders.find((o) => o.id === id)

describe('ordersVisibleTo', () => {
  it('shows the dispatcher every order', () => {
    expect(ordersVisibleTo(state.workOrders, DISPATCHER)).toHaveLength(9)
  })

  it('shows a technician only their own', () => {
    expect(ordersVisibleTo(state.workOrders, nguyen).map((o) => o.id)).toEqual([
      'WO-1001',
      'WO-1003',
      'WO-1006',
    ])
  })

  it('shows nothing to a technician with no ID, not the unassigned orders', () => {
    expect(
      ordersVisibleTo(state.workOrders, { role: 'technician', technicianId: null }),
    ).toEqual([])
  })
})

describe('checkAllowed', () => {
  it('lets the dispatcher do everything', () => {
    for (const action of ['create', 'edit', 'changeStatus', 'import', 'reset'] as const) {
      expect(checkAllowed(DISPATCHER, action, byId('WO-1002'))).toBeNull()
    }
  })

  it('lets a technician change the status of their own order only', () => {
    expect(checkAllowed(nguyen, 'changeStatus', byId('WO-1003'))).toBeNull()
    expect(checkAllowed(nguyen, 'changeStatus', byId('WO-1004'))).toBe(
      'Technicians can only change their own work orders',
    )
  })

  it.each(['create', 'edit', 'import', 'reset'] as const)('stops a technician: %s', (action) => {
    expect(checkAllowed(nguyen, action, byId('WO-1003'))).toBe(
      'Only a dispatcher can do that',
    )
  })
})

describe('actionFor', () => {
  it('treats a status-only change as a status move, anything else as an edit', () => {
    expect(actionFor({ status: 'Completed' })).toBe('changeStatus')
    expect(actionFor({ status: 'Completed', technicianId: null })).toBe('edit')
    expect(actionFor({ customer: 'X' })).toBe('edit')
  })
})

describe('actorFor', () => {
  it('names who made the change', () => {
    expect(actorFor(DISPATCHER, state.technicians)).toBe('dispatcher')
    expect(actorFor(nguyen, state.technicians)).toBe('T. Nguyen')
  })
})
