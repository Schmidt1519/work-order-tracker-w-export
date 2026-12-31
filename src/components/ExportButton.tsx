import { exportFileName, exportWorkOrdersCsv } from '../lib/csvExport'
import type { Technician, WorkOrder } from '../lib/types'

type Props = {
  /** The orders on screen, already filtered and sorted. */
  orders: WorkOrder[]
  technicians: Technician[]
  today: string
}

/** Download the listed orders as a CSV file. */
export function ExportButton({ orders, technicians, today }: Props) {
  const download = () => {
    // The byte-order mark makes Excel read the file as UTF-8. The import ignores it.
    const blob = new Blob(['\uFEFF', exportWorkOrdersCsv(orders, technicians)], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportFileName(today)
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <button type="button" className="export-button" disabled={orders.length === 0} onClick={download}>
      Export CSV
    </button>
  )
}
