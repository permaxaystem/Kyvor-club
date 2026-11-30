import { Link, Outlet } from 'react-router-dom'
import { ButtonLink, Logo } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'

const YEAR = new Date().getFullYear()

export function PublicLayout() {
  const { session } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line/60 bg-graphite/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" aria-label="KYVOR CLUB, página inicial">
            <Logo />
          </Link>
          <nav className="flex items-center gap-2">
            <Link to="/pricing" className="hidden px-3 text-sm text-ash hover:text-white sm:block">
              Planos
            </Link>
            {session ? (
              <ButtonLink to="/dashboard" size="sm">
                Abrir app
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/login" size="sm" variant="ghost">
                  Entrar
                </ButtonLink>
                <ButtonLink to="/register" size="sm">
                  Começar
                </ButtonLink>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-ash sm:flex-row sm:px-6">
          <Logo showTagline />
          <nav className="flex gap-5">
            <Link to="/pricing" className="hover:text-white">Planos</Link>
            <Link to="/terms" className="hover:text-white">Termos de uso</Link>
            <Link to="/privacy" className="hover:text-white">Privacidade</Link>
          </nav>
          <p>© {YEAR} KYVOR CLUB</p>
        </div>
      </footer>
    </div>
  )
}
