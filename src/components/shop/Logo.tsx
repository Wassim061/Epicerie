import { cn } from '../../lib/utils'

export default function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" className={cn('size-8 shrink-0', className)}>
      <rect width="512" height="512" rx="112" className="fill-primary" />
      <path d="M196 212v-30a60 60 0 0 1 120 0v30" fill="none" strokeWidth="28" strokeLinecap="round" className="stroke-primary-foreground" />
      <path d="M132 208h248l-22 180a24 24 0 0 1-24 22H178a24 24 0 0 1-24-22z" className="fill-primary-foreground" />
    </svg>
  )
}
