import { useState } from 'react'
import './App.css'
import { EditWorkOrderPanel } from './components/EditWorkOrderPanel'
import { ExportButton } from './components/ExportButton'
import { FilterBar } from './components/FilterBar'
import { HistoryPanel } from './components/HistoryPanel'
import { ImportButton } from './components/ImportButton'
import { NewWorkOrderPanel } from './components/NewWorkOrderPanel'
import { RoleSwitcher } from './components/RoleSwitcher'
import { SummaryPanel } from './components/SummaryPanel'
import { ImportReport } from './components/ImportReport'
import { useAppState } from './components/useAppState'
import { WorkOrderTable } from './components/WorkOrderTable'
import { EMPTY_FILTERS, applyFilters, townOptions } from './lib/filters'
import { todayIso } from './lib/pastDue'
import { DISPATCHER, ordersVisibleTo } from './lib/permissions'
import { summarize } from './lib/summary'
import type { CurrentUser, Status, WorkOrderFormValues } from './lib/types'

type Props = {
  /** Injected in tests so past-due flags don't depend on the real date. */
  today?: string
}

function App({ today = todayIso() }: Props) {
  const { state, notice, resetToSample, update, create, importCsv } = useAppState()
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [rowErrors, setRowErrors] = useState<Record<string, string[]>>({})
  // Only one panel is open at a time: the new-order form or one order's edit form.
  const [panel, setPanel] = useState<{ mode: 'new' } | { mode: 'edit'; id: string } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  // Not saved: a reload goes back to the dispatcher view.
  const [user, setUser] = useState<CurrentUser>(DISPATCHER)
  const isDispatcher = user.role === 'dispatcher'
  const orders = ordersVisibleTo(state.workOrders, user)
  const visible = applyFilters(orders, filters, state.technicians)
  const editing =
    panel?.mode === 'edit' ? (state.workOrders.find((o) => o.id === panel.id) ?? null) : null

  const openPanel = (next: typeof panel) => {
    setPanel(next)
    setMessage(null)
    setImportError(null)
  }

  const onCreate = (values: WorkOrderFormValues): string[] => {
    const result = create(user, values)
    if (!result.ok) return result.errors
    setPanel(null)
    setMessage(`Created ${result.id}.`)
    return []
  }

  const onSaveEdit = (id: string, values: WorkOrderFormValues): string[] => {
    const result = update(user, id, values)
    if (!result.ok) return result.errors
    setRowErrors((prev) => ({ ...prev, [id]: [] }))
    setPanel(null)
    setMessage(`Saved ${id}.`)
    return []
  }

  const onChangeStatus = (id: string, to: Status) => {
    if (to === 'Cancelled' && !window.confirm(`Cancel work order ${id}? This cannot be undone.`)) {
      return
    }
    const result = update(user, id, { status: to })
    setRowErrors((prev) => ({ ...prev, [id]: result.ok ? [] : result.errors }))
  }

  const onChangeView = (next: CurrentUser) => {
    setUser(next)
    setPanel(null)
    setFilters(EMPTY_FILTERS)
    setRowErrors({})
    setMessage(null)
    setImportError(null)
  }

  const onImport = async (file: File) => {
    setMessage(null)
    setImportError(null)
    let text: string
    try {
      text = await file.text()
    } catch {
      setImportError(`${file.name} could not be read.`)
      return
    }
    const result = importCsv(text)
    if (!result.ok) {
      setImportError(`${file.name} was not imported. ${result.error}`)
      return
    }
    const rows = `${result.imported} ${result.imported === 1 ? 'row' : 'rows'}`
    setMessage(`Imported ${rows}, rejected ${result.rejected}. See Last import below.`)
  }

  const onReset = () => {
    if (window.confirm('Replace all work orders and the audit log with the sample data?')) {
      resetToSample()
      setRowErrors({})
      setPanel(null)
      setMessage(null)
      setImportError(null)
    }
  }

  return (
    <main>
      <header className="app-header">
        <h1>Work Order Tracker</h1>
        <div className="header-buttons">
          <RoleSwitcher user={user} technicians={state.technicians} onChange={onChangeView} />
          {isDispatcher && (
            <>
              <button type="button" onClick={() => openPanel({ mode: 'new' })}>
                New work order
              </button>
              <ImportButton onFile={onImport} />
              <button type="button" onClick={onReset}>
                Reset to sample data
              </button>
            </>
          )}
        </div>
      </header>

      {notice && <p role="alert">{notice}</p>}
      {importError && <p role="alert">{importError}</p>}
      {message && <p role="status">{message}</p>}

      {panel?.mode === 'new' && (
        <NewWorkOrderPanel
          technicians={state.technicians}
          today={today}
          onSave={onCreate}
          onClose={() => setPanel(null)}
        />
      )}

      {editing && !isDispatcher && (
        <HistoryPanel
          order={editing}
          technicians={state.technicians}
          auditEntries={state.auditEntries}
          onClose={() => setPanel(null)}
        />
      )}

      {editing && isDispatcher && (
        <EditWorkOrderPanel
          key={editing.id}
          order={editing}
          technicians={state.technicians}
          auditEntries={state.auditEntries}
          onSave={(values) => onSaveEdit(editing.id, values)}
          onClose={() => setPanel(null)}
        />
      )}

      <SummaryPanel summary={summarize(orders, today)} />

      <FilterBar
        filters={filters}
        onChange={setFilters}
        towns={townOptions(orders)}
        shown={visible.length}
        total={orders.length}
      />

      <ExportButton orders={visible} technicians={state.technicians} today={today} />

      <WorkOrderTable
        orders={visible}
        technicians={state.technicians}
        today={today}
        emptyMessage={
          orders.length === 0 ? 'No work orders.' : 'No work orders match these filters.'
        }
        onChangeStatus={onChangeStatus}
        onEdit={(id) => openPanel({ mode: 'edit', id })}
        rowErrors={rowErrors}
        openLabel={isDispatcher ? 'Edit' : 'History'}
      />

      {isDispatcher && state.lastImport && <ImportReport report={state.lastImport} />}
    </main>
  )
}

export default App
