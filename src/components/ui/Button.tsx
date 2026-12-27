import type { ButtonHTMLAttributes } from 'react'

const VARIANTS = {
  primary: 'bg-emerald-700 text-white shadow-sm hover:bg-emerald-800',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100',
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }

export default function Button({ variant = 'primary', className = '', ...props }: Props) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-xl px-4 font-semibold transition active:scale-95 disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}
