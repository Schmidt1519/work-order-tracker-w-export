import { useEffect, useReducer, useRef, useState } from 'react'
import { appReducer, loadState, saveState } from '../lib/appState'
import { mergeImport, type MergeResult } from '../lib/importMerge'
import { todayIso } from '../lib/pastDue'
import { actionFor, actorFor, checkAllowed } from '../lib/permissions'
import type { CurrentUser, WorkOrderFormValues } from '../lib/types'
import { createWorkOrder, type CreateResult } from '../lib/workOrderCreate'
import { updateWorkOrder, type UpdateResult, type WorkOrderPatch } from '../lib/workOrderUpdate'

/** App state backed by localStorage. Loads once, saves after every change. */
export function useAppState() {
  const [initial] = useState(() => loadState(window.localStorage, new Date().toISOString()))
  const [state, dispatch] = useReducer(appReducer, initial.state)
  const [notice, setNotice] = useState(initial.notice)

  // Reading a file takes a moment, so the import uses the latest state, not the one
  // from when the file was picked.
  const latest = useRef(state)

  useEffect(() => {
    latest.current = state
    saveState(window.localStorage, state)
  }, [state])

  const resetToSample = () => {
    dispatch({ type: 'resetToSample', now: new Date().toISOString() })
    setNotice(null)
  }

  /** Change an existing order. The order and its audit entries are saved together or not at all. */
  const update = (user: CurrentUser, id: string, patch: WorkOrderPatch): UpdateResult => {
    const order = state.workOrders.find((o) => o.id === id)
    const denied = checkAllowed(user, actionFor(patch), order)
    if (denied) return { ok: false, errors: [denied] }

    const result = updateWorkOrder(state, id, patch, {
      actor: actorFor(user, state.technicians),
      now: new Date().toISOString(),
      today: todayIso(),
    })
    if (result.ok) dispatch({ type: 'commit', state: result.state })
    return result
  }

  /** Add a new order. Saved only if the values and the resulting state are valid. */
  const create = (user: CurrentUser, values: WorkOrderFormValues): CreateResult => {
    const denied = checkAllowed(user, 'create')
    if (denied) return { ok: false, errors: [denied] }

    const result = createWorkOrder(state, values, { now: new Date().toISOString() })
    if (result.ok) dispatch({ type: 'commit', state: result.state })
    return result
  }

  /** Add the orders in a CSV file. An unusable file changes nothing. */
  const importCsv = (text: string): MergeResult => {
    const result = mergeImport(latest.current, text, new Date().toISOString())
    if (result.ok) dispatch({ type: 'commit', state: result.state })
    return result
  }

  return { state, notice, resetToSample, update, create, importCsv }
}
