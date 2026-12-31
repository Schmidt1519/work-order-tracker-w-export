import { describe, expect, it } from 'vitest'
import { sampleState } from './appState'
import { mergeImport } from './importMerge'
import { nextWorkOrderId } from './workOrderCreate'
import { updateWorkOrder } from './workOrderUpdate'
import sampleCsv from '../data/sample.csv?raw'

const NOW = '2026-12-09T12:00:00Z'
const HEADER = 'id,customer,town,issue,priority,status,assigned_to,created,due'
const csv = (...rows: string[]) => [HEADER, ...rows].join('\n')
const row = (id: string, technician = '', customer = 'Prairie Vet') =>
  `${id},${customer},Newton,No dial tone,High,New,${technician},2026-12-01,2026-12-05`

const merged = (text: string, state = sampleState(NOW)) => {
  const result = mergeImport(state, text, NOW)
  if (!result.ok) throw new Error(result.error)
  return result
}

describe('mergeImport', () => {
  it('adds new orders after the existing ones and reports them', () => {
    const { state, imported, rejected } = merged(csv(row('WO-2001')))
    expect([imported, rejected]).toEqual([1, 0])
    expect(state.workOrders).toHaveLength(10)
    expect(state.workOrders.at(-1)?.id).toBe('WO-2001')
    expect(state.lastImport?.imported).toHaveLength(1)
    expect(nextWorkOrderId(state.workOrders)).toBe('WO-2002')
  })

  it('keeps earlier edits and the audit log', () => {
    const edited = updateWorkOrder(sampleState(NOW), 'WO-1002', { status: 'Scheduled' }, {
      actor: 'dispatcher',
      now: NOW,
      today: '2026-12-09',
    })
    if (!edited.ok) throw new Error('setup failed')
    const { state } = merged(csv(row('WO-2001')), edited.state)
    expect(state.auditEntries).toEqual(edited.state.auditEntries)
    expect(state.workOrders.find((o) => o.id === 'WO-1002')?.status).toBe('Scheduled')
  })

  it('rejects an ID already in the tracker and says whether the details match', () => {
    const before = sampleState(NOW)
    const { state, rejected } = merged(
      csv(
        'WO-1003,R. Becker,Newton,ONT replacement,Low,Scheduled,T. Nguyen,2026-11-05,2026-11-12',
        row('WO-1001'),
      ),
    )
    expect(rejected).toBe(2)
    expect(state.lastImport?.rejected.map((r) => r.reasons)).toEqual([
      ['WO-1003 is already in the tracker with the same details.'],
      ["WO-1001 is already in the tracker with different details. The tracker's copy was kept."],
    ])
    expect(state.workOrders).toEqual(before.workOrders)
  })

  it('rejects every row when the sample is imported again', () => {
    const { imported, rejected } = merged(sampleCsv)
    expect([imported, rejected]).toEqual([0, 10])
  })

  it('uses the existing technician for a different spelling, and records it', () => {
    const { state } = merged(csv(row('WO-2001', 't nguyen')))
    expect(state.workOrders.at(-1)?.technicianId).toBe('tech-t-nguyen')
    expect(state.technicians.map((t) => t.name)).toEqual(['T. Nguyen', 'D. Ortiz'])
    expect(state.lastImport?.imported[0].changes).toContainEqual({
      field: 'assigned_to',
      from: 't nguyen',
      to: 'T. Nguyen',
      reason: 'Matched to an existing technician',
    })
  })

  it('adds a technician who is new, once', () => {
    const { state } = merged(csv(row('WO-2001', 'K. Patel'), row('WO-2002', 'k patel')))
    expect(state.technicians.map((t) => t.name)).toEqual(['T. Nguyen', 'D. Ortiz', 'K. Patel'])
    expect(state.lastImport?.imported[1].changes.map((c) => c.to)).toEqual(['K. Patel'])
  })

  it('rejects a row with characters that could not be read', () => {
    const { rejected, state } = merged(csv(row('WO-2001', '', 'Caf\uFFFD Rio')))
    expect(rejected).toBe(1)
    expect(state.lastImport?.rejected[0].reasons).toEqual([
      'Some characters could not be read. Save the file as CSV UTF-8 and import it again.',
    ])
  })

  it('changes nothing when the file itself is unusable', () => {
    expect(mergeImport(sampleState(NOW), '', NOW)).toEqual({
      ok: false,
      error: 'The file is empty.',
    })
    expect(mergeImport(sampleState(NOW), 'id,customer\n1,2', NOW).ok).toBe(false)
  })
})
