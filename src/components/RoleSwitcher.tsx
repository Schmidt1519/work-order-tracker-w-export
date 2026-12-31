import { DISPATCHER } from '../lib/permissions'
import type { CurrentUser, Technician } from '../lib/types'

type Props = {
  user: CurrentUser
  technicians: Technician[]
  onChange: (user: CurrentUser) => void
}

/** Switch between the dispatcher view and one technician's view. */
export function RoleSwitcher({ user, technicians, onChange }: Props) {
  return (
    <label className="role-switcher">
      View as
      <select
        value={user.technicianId ?? ''}
        onChange={(e) => {
          const id = e.target.value
          onChange(id === '' ? DISPATCHER : { role: 'technician', technicianId: id })
        }}
      >
        <option value="">Dispatcher</option>
        {technicians.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  )
}
