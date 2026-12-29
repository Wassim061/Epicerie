import { useOnlineStatus } from '../lib/useOnlineStatus'

export default function ConnectionBadge() {
  const online = useOnlineStatus()
  return (
    <span
      role="status"
      className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
        online ? 'bg-white text-emerald-800' : 'bg-amber-300 text-amber-950'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-600' : 'bg-amber-800'}`} />
      <span className={online ? 'sr-only sm:not-sr-only' : ''}>{online ? 'En ligne' : 'Hors ligne'}</span>
    </span>
  )
}
