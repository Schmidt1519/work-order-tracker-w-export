import Papa from 'papaparse'
import { CSV_COLUMNS, type CsvRow } from '../schemas/csvRow'
import type { Technician, WorkOrder } from './types'

/**
 * Orders as CSV text, in the order given, with the same columns the import reads.
 * Values that a spreadsheet would run as a formula are prefixed with '.
 */
export function exportWorkOrdersCsv(orders: WorkOrder[], technicians: Technician[]): string {
  const names = new Map(technicians.map((t) => [t.id, t.name]))
  const rows = orders.map((order): CsvRow => ({
    id: order.id,
    customer: order.customer,
    town: order.town,
    issue: order.issue,
    priority: order.priority ?? '',
    status: order.status,
    assigned_to: order.technicianId === null ? '' : (names.get(order.technicianId) ?? ''),
    created: order.createdOn,
    due: order.dueOn,
  }))

  return Papa.unparse(
    { fields: [...CSV_COLUMNS], data: rows.map((row) => CSV_COLUMNS.map((c) => row[c])) },
    { escapeFormulae: true },
  )
}

export function exportFileName(today: string): string {
  return `work-orders-${today}.csv`
}
