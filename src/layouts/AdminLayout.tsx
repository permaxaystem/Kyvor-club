import { NavLink, Outlet } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Badge, Logo } from '@/components/ui'
import { adminNav } from '@/lib/navigation'
import { useSignOut } from '@/hooks/useSignOut'
import { cn } from '@/lib/cn'

/** Painel administrativo. O acesso é protegido por RequireAccess(['admin']) e, no backend, por RLS/is_admin(). */
export function AdminLayout() {
  const signOut = useSignOut()
  return (
    <div className="min-h-dvh">
      <Sidebar items={adminNav} title="Administração" onSignOut={signOut} footerLink={{ to: '/dashboard', label: 'Voltar ao app', kind: 'back' }} />
      <header className="sticky top-0 z-20 border-b border-line bg-graphite/90 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo />
          <Badge tone="lime">Admin</Badge>
        </div>
        <nav aria-label="Navegação administrativa" className="flex gap-2 overflow-x-auto px-4 pb-3">
          {adminNav.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin'}
              className={({ isActive }) =>
                cn('shrink-0 rounded-full border px-3 py-1.5 text-xs', isActive ? 'border-lime/50 bg-lime-soft text-lime' : 'border-line text-ash')
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="px-4 py-6 sm:px-6 lg:ml-64 lg:px-10">
        <div className="mx-auto max-w-7xl animate-fade-in">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
