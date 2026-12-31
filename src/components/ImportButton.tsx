/** File picker for a work-order CSV. */
export function ImportButton({ onFile }: { onFile: (file: File) => void }) {
  return (
    <label className="import-button">
      Import CSV
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Cleared so picking the same file again still imports it.
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}
