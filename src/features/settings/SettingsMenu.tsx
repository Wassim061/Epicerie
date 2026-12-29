import { useState, type ReactNode } from 'react'
import { Drawer, Row } from '../../components/ui/kit'

export default function SettingsMenu({ sections }: { sections: { title: string; detail: string; content: ReactNode }[] }) {
  const [open, setOpen] = useState('')
  const current = sections.find((s) => s.title === open)
  return (
    <div className="space-y-2">
      {sections.map((s) => <Row key={s.title} title={s.title} detail={s.detail} onClick={() => setOpen(s.title)} />)}
      {current && <Drawer title={current.title} onClose={() => setOpen('')}>{current.content}</Drawer>}
    </div>
  )
}
