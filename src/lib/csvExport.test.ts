import { describe, expect, it } from 'vitest'
import { exportFileName, exportWorkOrdersCsv } from './csvExport'
import { importWorkOrdersCsv } from './csvImport'
import type { Technician, WorkOrder } from './types'

const NOW = '2026-12-09T12:00:00Z'
const HEADER = 'id,customer,town,issue,priority,status,assigned_to,created,due'
const technicians: Technician[] = [{ id: 'tech-t-nguyen', name: 'T. Nguyen', active: true }]

const order = (patch: Partial<WorkOrder> = {}): WorkOrder => ({
  id: 'WO-1001',
  technicianId: 'tech-t-nguyen',
  customer: 'J. Alvarez',
  town: 'Buhler',
  issue: 'Fiber cut',
  priority: 'High',
  status: 'In Progress',
  createdOn: '2026-11-02',
  dueOn: '2026-11-04',
  completedOn: null,
  lastModifiedDate: NOW,
  ...patch,
})

const lines = (orders: WorkOrder[]) => exportWorkOrdersCsv(orders, technicians).split('\r\n')

describe('exportWorkOrdersCsv', () => {
  it('writes the import columns, with the technician name rather than the ID', () => {
    expect(lines([order()])).toEqual([
      HEADER,
      'WO-1001,J. Alvarez,Buhler,Fiber cut,High,In Progress,T. Nguyen,2026-11-02,2026-11-04',
    ])
  })

  it('leaves a missing priority and technician blank', () => {
    expect(lines([order({ priority: null, technicianId: null })])[1]).toBe(
      'WO-1001,J. Alvarez,Buhler,Fiber cut,,In Progress,,2026-11-02,2026-11-04',
    )
  })

  it('quotes commas and quotes', () => {
    expect(lines([order({ issue: 'No signal, "again"' })])[1]).toContain('"No signal, ""again"""')
  })

  it('keeps the order it is given, so the file matches the screen', () => {
    const rows = lines([order({ id: 'WO-2' }), order({ id: 'WO-1' })]).slice(1)
    expect(rows.map((r) => r.split(',')[0])).toEqual(['WO-2', 'WO-1'])
  })

  it('writes only the header when there are no orders', () => {
    expect(exportWorkOrdersCsv([], technicians).trim()).toBe(HEADER)
  })

  it('stops a value being run as a spreadsheet formula', () => {
    expect(lines([order({ customer: '=1+1' })])[1]).toContain("'=1+1")
  })

  it('can be imported again with the same details', () => {
    const original = [order({ issue: 'No signal, "again"' })]
    const outcome = importWorkOrdersCsv(exportWorkOrdersCsv(original, technicians), NOW)
    expect(outcome.ok && outcome.workOrders).toEqual(original)
    expect(outcome.ok && outcome.report.imported[0].changes).toEqual([])
  })
})

describe('exportFileName', () => {
  it('includes the date', () => {
    expect(exportFileName('2026-12-09')).toBe('work-orders-2026-12-09.csv')
  })
})
