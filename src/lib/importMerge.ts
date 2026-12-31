import { PersistedStateSchema } from '../schemas/persistedState'
import { importWorkOrdersCsv } from './csvImport'
import type { PersistedState } from './types'

export type MergeResult =
  | { ok: true; state: PersistedState; imported: number; rejected: number }
  | { ok: false; error: string }

/**
 * Add the orders in a CSV file to the ones already tracked. Existing orders and the audit
 * log are never changed: a row whose ID is in use is rejected. The import report is
 * replaced with this file's. Like the other writes, it's all or nothing.
 */
export function mergeImport(state: PersistedState, text: string, now: string): MergeResult {
  const outcome = importWorkOrdersCsv(text, now, state)
  if (!outcome.ok) return outcome

  const parsed = PersistedStateSchema.safeParse({
    ...state,
    workOrders: [...state.workOrders, ...outcome.workOrders],
    technicians: [...state.technicians, ...outcome.technicians],
    lastImport: outcome.report,
  })
  if (!parsed.success) {
    return { ok: false, error: [...new Set(parsed.error.issues.map((i) => i.message))].join(' ') }
  }

  return {
    ok: true,
    state: parsed.data,
    imported: outcome.report.imported.length,
    rejected: outcome.report.rejected.length,
  }
}
