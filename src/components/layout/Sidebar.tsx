import { NavLink } from 'react-router-dom'
import { LogOut, ShieldCheck, ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { NavItem } from '@/lib/navigation'
import { Logo } from '@/components/ui'

interface SidebarProps {
  items: NavItem[]
  footerLink?: { to: string; label: string; kind: 'admin' | 'back' }
  onSignOut?: () => void
  title?: string
}

export function Sidebar({ items, footerLink, onSignOut, title }: SidebarProps) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-graphite/95 px-4 py-6 backdrop-blur lg:flex">
      <div className="mb-8 px-2">
        <Logo showTagline />
        {title && <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-lime">{title}</p>}
      </div>
      <nav aria-label="Navegação principal" className="flex flex-1 flex-col gap-1">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/admin' || to === '/dashboard'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-lime-soft text-lime' : 'text-ash hover:bg-surface hover:text-white',
              )
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="flex flex-col gap-1 border-t border-line pt-4">
        {footerLink && (
          <NavLink to={footerLink.to} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ash hover:bg-surface hover:text-white">
            {footerLink.kind === 'admin' ? <ShieldCheck size={18} /> : <ArrowLeft size={18} />}
            {footerLink.label}
          </NavLink>
        )}
        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-ash hover:bg-surface hover:text-danger"
          >
            <LogOut size={18} />
            Sair
          </button>
        )}
      </div>
    </aside>
  )
}
