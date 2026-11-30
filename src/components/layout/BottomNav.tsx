import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { NavItem } from '@/lib/navigation'
import { Modal } from '@/components/ui'

/** Navegação inferior do mobile: 4 atalhos principais + menu "Mais". */
export function BottomNav({ items, onSignOut }: { items: NavItem[]; onSignOut?: () => void }) {
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()
  const primary = items.filter((i) => i.mobilePrimary)
  const secondary = items.filter((i) => !i.mobilePrimary)
  const secondaryActive = secondary.some((i) => location.pathname.startsWith(i.to))

  return (
    <>
      <nav
        aria-label="Navegação inferior"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-graphite/95 backdrop-blur lg:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {primary.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cn('flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors', isActive ? 'text-lime' : 'text-ash')
                }
              >
                <Icon size={22} />
                {label}
              </NavLink>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={cn('flex w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium', secondaryActive ? 'text-lime' : 'text-ash')}
              aria-haspopup="dialog"
            >
              <Menu size={22} />
              Mais
            </button>
          </li>
        </ul>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Menu">
        <ul className="grid grid-cols-3 gap-3">
          {secondary.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-2 rounded-2xl border border-line p-3 text-center text-xs font-medium',
                    isActive ? 'border-lime/50 text-lime' : 'text-white/90',
                  )
                }
              >
                <Icon size={22} />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
        {onSignOut && (
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false)
              onSignOut()
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-line py-3 text-sm text-danger"
          >
            <LogOut size={18} />
            Sair da conta
          </button>
        )}
      </Modal>
    </>
  )
}
