import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { UNREADABLE_SAVED_DATA } from './lib/appState'
import { TECHNICIAN_REQUIRED_MESSAGE } from './lib/status'
import { STORAGE_KEY } from './schemas/persistedState'

const TODAY = '2026-12-09'

function dataRows() {
  const table = screen.getByRole('table', { name: 'Work orders' })
  return within(table).getAllByRole('row').slice(1) // skip the header row
}

function rowFor(id: string) {
  const row = dataRows().find((r) => within(r).queryByRole('cell', { name: id }))
  if (!row) throw new Error(`no row for ${id}`)
  return row
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('App', () => {
  it('renders the app heading', () => {
    render(<App today={TODAY} />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Work Order Tracker' }),
    ).toBeInTheDocument()
  })

  it('lists the 9 imported sample work orders', () => {
    render(<App today={TODAY} />)
    expect(dataRows()).toHaveLength(9)
    expect(within(rowFor('WO-1001')).getByText('T. Nguyen')).toBeInTheDocument()
  })

  it('flags open orders that are past due, but not Completed or Cancelled ones', () => {
    render(<App today={TODAY} />)
    const pastDue = dataRows()
      .filter((r) => within(r).queryByText('Past due'))
      .map((r) => within(r).getAllByRole('cell')[0].textContent)
      .sort() // this test is about which orders are flagged, not list order
    expect(pastDue).toEqual(['WO-1001', 'WO-1002', 'WO-1003', 'WO-1005', 'WO-1006', 'WO-1010'])
  })

  describe('search, filter and sort', () => {
    const firstColumn = () => dataRows().map((r) => within(r).getAllByRole('cell')[0].textContent)

    it('sorts by due date, earliest first, by default', () => {
      render(<App today={TODAY} />)
      expect(firstColumn()[0]).toBe('WO-1004')
      expect(firstColumn().at(-1)).toBe('WO-1009')
    })

    it('narrows the list as you type a search', async () => {
      render(<App today={TODAY} />)
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'maple')
      expect(firstColumn()).toEqual(['WO-1002'])
      expect(screen.getByText('Showing 1 of 9 work orders')).toBeInTheDocument()
    })

    it('filters by status, town and priority, and clears them', async () => {
      render(<App today={TODAY} />)
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Scheduled')
      expect(firstColumn()).toEqual(['WO-1010', 'WO-1005', 'WO-1003'])

      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Town' }), 'Newton')
      expect(firstColumn()).toEqual(['WO-1003'])

      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Priority' }), 'High')
      expect(screen.getByText('No work orders match these filters.')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
      expect(firstColumn()).toHaveLength(9)
      expect(screen.getByRole('button', { name: 'Clear filters' })).toBeDisabled()
    })

    it('finds orders with no priority', async () => {
      render(<App today={TODAY} />)
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Priority' }), 'No priority')
      expect(firstColumn()).toEqual(['WO-1005'])
    })

    it('sorts latest due first', async () => {
      render(<App today={TODAY} />)
      await userEvent.selectOptions(
        screen.getByRole('combobox', { name: 'Sort by due date' }),
        'Latest first',
      )
      expect(firstColumn()[0]).toBe('WO-1009')
    })
  })

  it('flags data issues on imported orders', () => {
    render(<App today={TODAY} />)
    expect(within(rowFor('WO-1005')).getByText('Priority is required')).toBeInTheDocument()
    expect(within(rowFor('WO-1008')).getByText(TECHNICIAN_REQUIRED_MESSAGE)).toBeInTheDocument()
    expect(
      within(rowFor('WO-1010')).getByText('Due date cannot be before the created date'),
    ).toBeInTheDocument()
  })

  it('shows the import report with the rejected duplicate', () => {
    render(<App today={TODAY} />)
    expect(screen.getByText(/Imported 9 rows,\s*rejected 1\./)).toBeInTheDocument()
    expect(
      screen.getByText(/Line 13 \(WO-1002\): Duplicate ID WO-1002: already imported from line 4/),
    ).toBeInTheDocument()
  })

  it('saves to localStorage and tells the user when saved data could not be read', () => {
    window.localStorage.setItem(STORAGE_KEY, '{broken')
    render(<App today={TODAY} />)
    expect(screen.getByRole('alert')).toHaveTextContent(UNREADABLE_SAVED_DATA)
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '')).toMatchObject({ version: 1 })
  })

  it('resets to sample data after confirming', async () => {
    window.localStorage.setItem(STORAGE_KEY, '{broken')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App today={TODAY} />)

    await userEvent.click(screen.getByRole('button', { name: 'Reset to sample data' }))

    expect(confirm).toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(dataRows()).toHaveLength(9)
    confirm.mockRestore()
  })

  describe('status flow', () => {
    const statusOf = (id: string) => within(rowFor(id)).getAllByRole('cell')[5].textContent
    const button = (id: string, name: string) => within(rowFor(id)).getByRole('button', { name })
    const buttonNames = (id: string) =>
      within(rowFor(id))
        .queryAllByRole('button')
        .map((b) => b.textContent)
        .filter((name) => name !== 'Edit') // status buttons only

    it('offers only the moves the status rules allow', () => {
      render(<App today={TODAY} />)
      expect(buttonNames('WO-1002')).toEqual(['Schedule', 'Cancel']) // New
      expect(buttonNames('WO-1003')).toEqual(['Start work', 'Cancel']) // Scheduled
      expect(buttonNames('WO-1001')).toEqual(['Complete', 'Cancel']) // In Progress
      expect(buttonNames('WO-1004')).toEqual(['Cancel']) // Completed
      expect(buttonNames('WO-1009')).toEqual([]) // Cancelled
    })

    it('moves an order forward one step at a time', async () => {
      render(<App today={TODAY} />)
      await userEvent.click(button('WO-1003', 'Start work'))
      expect(statusOf('WO-1003')).toBe('In Progress')
      await userEvent.click(button('WO-1003', 'Complete'))
      expect(statusOf('WO-1003')).toBe('Completed')
      expect(within(rowFor('WO-1003')).queryByText('Past due')).not.toBeInTheDocument()
    })

    it('disables Complete when no technician is assigned, and says why', async () => {
      render(<App today={TODAY} />)
      await userEvent.click(button('WO-1002', 'Schedule'))
      await userEvent.click(button('WO-1002', 'Start work'))
      expect(button('WO-1002', 'Complete')).toBeDisabled()
      expect(within(rowFor('WO-1002')).getByText(TECHNICIAN_REQUIRED_MESSAGE)).toBeInTheDocument()
    })

    it('asks before cancelling, and does nothing if declined', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
      render(<App today={TODAY} />)
      await userEvent.click(button('WO-1002', 'Cancel'))
      expect(statusOf('WO-1002')).toBe('New')

      confirm.mockReturnValue(true)
      await userEvent.click(button('WO-1002', 'Cancel'))
      expect(statusOf('WO-1002')).toBe('Cancelled')
      expect(buttonNames('WO-1002')).toEqual([])
      confirm.mockRestore()
    })

    it('saves the change and its audit entry together', async () => {
      render(<App today={TODAY} />)
      await userEvent.click(button('WO-1002', 'Schedule'))
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')
      expect(saved.workOrders.find((o: { id: string }) => o.id === 'WO-1002').status).toBe('Scheduled')
      expect(saved.auditEntries).toMatchObject([
        { workOrderId: 'WO-1002', field: 'status', oldValue: 'New', newValue: 'Scheduled' },
      ])
    })
  })

  describe('edit form and change history', () => {
    const openEdit = async (id: string) => {
      await userEvent.click(within(rowFor(id)).getByRole('button', { name: 'Edit' }))
      return within(screen.getByRole('region', { name: `Edit ${id}` }))
    }
    const cell = (id: string, column: number) =>
      within(rowFor(id)).getAllByRole('cell')[column].textContent

    it('opens with the current values and an empty history', async () => {
      render(<App today={TODAY} />)
      const panel = await openEdit('WO-1002')
      expect(panel.getByLabelText('Customer')).toHaveValue('Maple Dental')
      expect(panel.getByLabelText('Priority')).toHaveValue('Medium')
      expect(panel.getByLabelText('Technician')).toHaveValue('')
      expect(panel.getByLabelText('Due')).toHaveValue('2026-11-10')
      expect(panel.getByLabelText('Created')).toHaveAttribute('readonly')
      expect(panel.getByText(/No changes yet/)).toBeInTheDocument()
    })

    it('offers only the current status and the allowed moves', async () => {
      render(<App today={TODAY} />)
      const panel = await openEdit('WO-1003')
      const options = within(panel.getByLabelText('Status')).getAllByRole('option')
      expect(options.map((o) => o.textContent)).toEqual(['Scheduled', 'In Progress', 'Cancelled'])
    })

    it('requires a priority before an imported order with none can be saved (WO-1005)', async () => {
      render(<App today={TODAY} />)
      const panel = await openEdit('WO-1005')
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))
      expect(panel.getByText('Priority is required')).toBeInTheDocument()

      await userEvent.selectOptions(panel.getByLabelText('Priority'), 'Low')
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))
      expect(screen.queryByRole('region', { name: 'Edit WO-1005' })).not.toBeInTheDocument()
      expect(cell('WO-1005', 4)).toBe('Low')
      expect(within(rowFor('WO-1005')).queryByText('Priority is required')).not.toBeInTheDocument()
    })

    it('blocks a due date before the created date (WO-1010), then saves once fixed', async () => {
      render(<App today={TODAY} />)
      const panel = await openEdit('WO-1010')
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))
      expect(panel.getByText('Due date cannot be before the created date')).toBeInTheDocument()

      await userEvent.clear(panel.getByLabelText('Due'))
      await userEvent.type(panel.getByLabelText('Due'), '2026-11-20')
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))
      expect(cell('WO-1010', 8)).toBe('2026-11-20')
    })

    it('shows plain-English errors for required text', async () => {
      render(<App today={TODAY} />)
      const panel = await openEdit('WO-1001')
      await userEvent.clear(panel.getByLabelText('Customer'))
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))
      expect(panel.getByText('Customer is required')).toBeInTheDocument()
      expect(panel.getByLabelText('Customer')).toHaveAttribute('aria-invalid', 'true')
    })

    it('blocks completing without a technician, and allows it once one is chosen', async () => {
      render(<App today={TODAY} />)
      await userEvent.click(within(rowFor('WO-1002')).getByRole('button', { name: 'Schedule' }))
      await userEvent.click(within(rowFor('WO-1002')).getByRole('button', { name: 'Start work' }))

      const panel = await openEdit('WO-1002')
      await userEvent.selectOptions(panel.getByLabelText('Status'), 'Completed')
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))
      expect(panel.getByText(TECHNICIAN_REQUIRED_MESSAGE)).toBeInTheDocument()

      await userEvent.selectOptions(panel.getByLabelText('Technician'), 'D. Ortiz')
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))
      expect(cell('WO-1002', 5)).toBe('Completed')
      expect(cell('WO-1002', 6)).toBe('D. Ortiz')
    })

    it('records each changed field in the history, with technician names', async () => {
      render(<App today={TODAY} />)
      let panel = await openEdit('WO-1001')
      await userEvent.clear(panel.getByLabelText('Customer'))
      await userEvent.type(panel.getByLabelText('Customer'), 'Jose Alvarez')
      await userEvent.selectOptions(panel.getByLabelText('Technician'), 'D. Ortiz')
      await userEvent.click(panel.getByRole('button', { name: 'Save changes' }))

      panel = await openEdit('WO-1001')
      const history = within(panel.getByRole('table', { name: 'Change history' }))
      const rows = history.getAllByRole('row').slice(1).map((r) =>
        within(r).getAllByRole('cell').slice(1).map((c) => c.textContent),
      )
      expect(rows).toEqual(
        expect.arrayContaining([
          ['dispatcher', 'Customer', 'J. Alvarez', 'Jose Alvarez'],
          ['dispatcher', 'Technician', 'T. Nguyen', 'D. Ortiz'],
        ]),
      )
      expect(rows).toHaveLength(2)
    })

    it('closes without saving on Cancel', async () => {
      render(<App today={TODAY} />)
      const panel = await openEdit('WO-1001')
      await userEvent.clear(panel.getByLabelText('Customer'))
      await userEvent.type(panel.getByLabelText('Customer'), 'Someone Else')
      await userEvent.click(panel.getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('region', { name: 'Edit WO-1001' })).not.toBeInTheDocument()
      expect(cell('WO-1001', 1)).toBe('J. Alvarez')
    })
  })

  describe('creating a work order', () => {
    const openNew = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'New work order' }))
      return within(screen.getByRole('region', { name: 'New work order' }))
    }

    it('opens an empty form, starting as New and created today', async () => {
      render(<App today={TODAY} />)
      const form = await openNew()
      expect(form.getByLabelText('Customer')).toHaveValue('')
      expect(form.getByLabelText('Priority')).toHaveValue('')
      expect(form.getByLabelText('Technician')).toHaveValue('')
      expect(form.getByLabelText('Created')).toHaveValue(TODAY)
      expect(form.getByLabelText('Created')).not.toHaveAttribute('readonly')
      const statuses = within(form.getByLabelText('Status')).getAllByRole('option')
      expect(statuses.map((o) => o.textContent)).toEqual(['New'])
    })

    it('shows an error for every missing required field', async () => {
      render(<App today={TODAY} />)
      const form = await openNew()
      await userEvent.click(form.getByRole('button', { name: 'Create work order' }))
      for (const message of [
        'Customer is required',
        'Town is required',
        'Issue is required',
        'Priority is required',
        'Due date is required',
      ]) {
        expect(form.getByText(message)).toBeInTheDocument()
      }
      expect(dataRows()).toHaveLength(9)
    })

    it('adds a valid order to the list with the next ID', async () => {
      render(<App today={TODAY} />)
      const form = await openNew()
      await userEvent.type(form.getByLabelText('Customer'), 'Prairie Vet Clinic')
      await userEvent.type(form.getByLabelText('Town'), 'Newton')
      await userEvent.type(form.getByLabelText('Issue'), 'No dial tone')
      await userEvent.selectOptions(form.getByLabelText('Priority'), 'High')
      await userEvent.selectOptions(form.getByLabelText('Technician'), 'T. Nguyen')
      await userEvent.type(form.getByLabelText('Due'), '2026-12-12')
      await userEvent.click(form.getByRole('button', { name: 'Create work order' }))

      expect(screen.queryByRole('region', { name: 'New work order' })).not.toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('Created WO-1011.')
      expect(dataRows()).toHaveLength(10)
      const cells = within(rowFor('WO-1011'))
        .getAllByRole('cell')
        .slice(0, 9)
        .map((c) => c.textContent)
      expect(cells).toEqual([
        'WO-1011', 'Prairie Vet Clinic', 'Newton', 'No dial tone', 'High',
        'New', 'T. Nguyen', TODAY, '2026-12-12',
      ])
    })

    it('blocks a due date before the created date', async () => {
      render(<App today={TODAY} />)
      const form = await openNew()
      await userEvent.type(form.getByLabelText('Due'), '2026-12-01')
      await userEvent.click(form.getByRole('button', { name: 'Create work order' }))
      expect(form.getByText('Due date cannot be before the created date')).toBeInTheDocument()
    })

    it('closes the edit panel when opening a new order, so only one form is open', async () => {
      render(<App today={TODAY} />)
      await userEvent.click(within(rowFor('WO-1001')).getByRole('button', { name: 'Edit' }))
      await openNew()
      expect(screen.queryByRole('region', { name: 'Edit WO-1001' })).not.toBeInTheDocument()
    })
  })

  describe('summary', () => {
    const summaryValue = (label: string) => {
      const summary = screen.getByRole('region', { name: 'Summary' })
      const term = within(summary).getByText(label, { selector: 'dt' })
      return term.nextElementSibling?.textContent
    }

    it('shows counts by status, past due and average days open', () => {
      render(<App today={TODAY} />)
      expect(summaryValue('New')).toBe('1')
      expect(summaryValue('Scheduled')).toBe('3')
      expect(summaryValue('In Progress')).toBe('2')
      expect(summaryValue('Completed')).toBe('2')
      expect(summaryValue('Cancelled')).toBe('1')
      expect(summaryValue('Past due')).toBe('6')
      expect(summaryValue('Average days open (Completed)')).toMatch(
        /^2\.0 \(from 2 orders; 2 orders had no completion date, so the due date was used \(estimate\)\)$/,
      )
    })

    it('updates when an order changes status', async () => {
      render(<App today={TODAY} />)
      await userEvent.click(within(rowFor('WO-1003')).getByRole('button', { name: 'Start work' }))
      expect(summaryValue('Scheduled')).toBe('2')
      expect(summaryValue('In Progress')).toBe('3')
    })
  })

  describe('export', () => {
    it('downloads the filtered list, in the order shown', async () => {
      const blobs: Blob[] = []
      URL.createObjectURL = vi.fn((blob: Blob) => {
        blobs.push(blob)
        return 'blob:export'
      })
      URL.revokeObjectURL = vi.fn()
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      render(<App today={TODAY} />)
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Scheduled')

      await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))

      const rows = (await blobs[0].text()).trim().split('\r\n').slice(1)
      expect(rows.map((r) => r.split(',')[0])).toEqual(['WO-1010', 'WO-1005', 'WO-1003'])
      expect(click).toHaveBeenCalled()
      click.mockRestore()
    })

    it('is disabled when nothing is shown', async () => {
      render(<App today={TODAY} />)
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'zzz')
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    })
  })

  describe('import', () => {
    const upload = (text: string) =>
      userEvent.upload(
        screen.getByLabelText('Import CSV'),
        new File([text], 'orders.csv', { type: 'text/csv' }),
      )

    it('adds new orders and shows which rows were rejected and why', async () => {
      render(<App today={TODAY} />)
      await upload(
        [
          'id,customer,town,issue,priority,status,assigned_to,created,due',
          'WO-2001,Prairie Vet,Newton,No dial tone,High,New,,2026-12-01,2026-12-05',
          'WO-2002,Elm Farm,Inman,Cut drop,Urgent,New,,2026-12-01,2026-12-05',
        ].join('\n'),
      )

      expect(await screen.findByText('Imported 1 row, rejected 1. See Last import below.'))
        .toBeInTheDocument()
      expect(dataRows()).toHaveLength(10)
      expect(screen.getByText(/Line 3 \(WO-2002\): Priority must be one of/)).toBeInTheDocument()
    })

    it('says why a file cannot be imported, and changes nothing', async () => {
      render(<App today={TODAY} />)
      await upload('name,phone\nx,y')
      expect(await screen.findByRole('alert')).toHaveTextContent('missing required column')
      expect(dataRows()).toHaveLength(9)
    })
  })

  describe('technician view', () => {
    const viewAs = (name: string) =>
      userEvent.selectOptions(screen.getByRole('combobox', { name: 'View as' }), name)
    const ids = () => dataRows().map((r) => within(r).getAllByRole('cell')[0].textContent)

    it('shows only that technician\'s orders, in the list, summary and town filter', async () => {
      render(<App today={TODAY} />)
      await viewAs('T. Nguyen')

      expect(ids()).toEqual(['WO-1001', 'WO-1006', 'WO-1003'])
      expect(screen.getByText('Showing 3 of 3 work orders')).toBeInTheDocument()
      const summary = screen.getByRole('region', { name: 'Summary' })
      expect(within(summary).getByText('Past due').nextElementSibling).toHaveTextContent('3')
      const towns = within(screen.getByRole('combobox', { name: 'Town' })).getAllByRole('option')
      expect(towns.map((o) => o.textContent)).toEqual(['Any town', 'Buhler', 'Newton'])
    })

    it('hides dispatcher controls, and brings them back', async () => {
      render(<App today={TODAY} />)
      await viewAs('T. Nguyen')

      for (const name of ['New work order', 'Reset to sample data']) {
        expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
      }
      expect(screen.queryByLabelText('Import CSV')).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Last import' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled()

      await viewAs('Dispatcher')
      expect(ids()).toHaveLength(9)
      expect(screen.getByRole('button', { name: 'New work order' })).toBeInTheDocument()
    })

    it('records a status move under the technician\'s name, shown in History', async () => {
      render(<App today={TODAY} />)
      await viewAs('T. Nguyen')
      await userEvent.click(within(rowFor('WO-1003')).getByRole('button', { name: 'Start work' }))
      await userEvent.click(within(rowFor('WO-1003')).getByRole('button', { name: 'History' }))

      const panel = within(screen.getByRole('region', { name: 'History of WO-1003' }))
      expect(panel.getByRole('cell', { name: 'T. Nguyen' })).toBeInTheDocument()
      expect(panel.queryByRole('textbox')).not.toBeInTheDocument()
    })

    it('closes the open form and clears filters when the view changes', async () => {
      render(<App today={TODAY} />)
      await userEvent.click(screen.getByRole('button', { name: 'New work order' }))
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'maple')
      await viewAs('D. Ortiz')

      expect(screen.queryByRole('region', { name: 'New work order' })).not.toBeInTheDocument()
      expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('')
    })
  })
})
