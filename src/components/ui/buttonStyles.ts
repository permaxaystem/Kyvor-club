import { cn } from '@/lib/cn'

export type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
export type Size = 'sm' | 'md' | 'lg' | 'icon'

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 select-none ' +
  'active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

const variants: Record<Variant, string> = {
  primary: 'bg-lime text-graphite hover:brightness-105 shadow-[0_0_0_1px_rgba(180,230,106,0.3)]',
  secondary: 'bg-forest text-lime hover:bg-forest/80',
  outline: 'border border-line text-white hover:border-lime/60 hover:text-lime',
  ghost: 'text-ash hover:bg-surface-2 hover:text-white',
  danger: 'bg-danger/15 text-danger hover:bg-danger/25',
}

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-13 px-6 text-base',
  icon: 'h-10 w-10',
}

export function buttonClasses(variant: Variant = 'primary', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className)
}

