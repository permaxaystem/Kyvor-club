import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { BottomNav } from '@/components/layout/BottomNav'
import { Logo } from '@/components/ui'
import { memberNav } from '@/lib/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useSignOut } from '@/hooks/useSignOut'

/** Área do assinante: sidebar no desktop, navegação inferior no mobile. */
export function AppLayout() {
  const { profile } = useAuth()
  const signOut = useSignOut()
  return (
    <div className="min-h-dvh">
      <Sidebar
        items={memberNav}
        onSignOut={signOut}
        footerLink={profile?.role === 'admin' ? { to: '/admin', label: 'Painel administrativo', kind: 'admin' } : undefined}
      />
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-graphite/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
      </header>
      <main className="px-4 pt-6 pb-28 sm:px-6 lg:ml-64 lg:px-10 lg:pb-10">
        <div className="mx-auto max-w-6xl animate-fade-in">
          <Outlet />
        </div>
      </main>
      <BottomNav items={memberNav} onSignOut={signOut} />
    </div>
  )
}
