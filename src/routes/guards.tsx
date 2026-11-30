import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { decideAccess, type Requirement } from '@/lib/access'
import { FullPageSpinner } from '@/components/ui'
import { SetupRequired } from '@/components/layout/SetupRequired'

/** Protege um grupo de rotas conforme autenticação, onboarding, assinatura e função. */
export function RequireAccess({ requirements }: { requirements: Requirement[] }) {
  const auth = useAuth()
  const location = useLocation()

  if (!auth.configured) return <SetupRequired />
  if (auth.loading) return <FullPageSpinner />

  const decision = decideAccess(
    { configured: auth.configured, authenticated: Boolean(auth.session), profile: auth.profile },
    requirements,
  )

  if (decision.allow) return <Outlet />

  const redirect = decision.reason === 'unauthenticated' ? `?redirect=${encodeURIComponent(location.pathname + location.search)}` : ''
  // Não redireciona para a própria rota (evita loop).
  if (decision.redirectTo === location.pathname) return <Outlet />
  return <Navigate to={`${decision.redirectTo}${redirect}`} replace />
}

/** Rotas como /login e /register: quem já está logado vai para o dashboard. */
export function GuestOnly() {
  const auth = useAuth()
  if (auth.configured && auth.loading) return <FullPageSpinner />
  if (auth.session) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
