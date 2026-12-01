import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { FullPageSpinner } from '@/components/ui'
import { PublicLayout } from '@/layouts/PublicLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { AppLayout } from '@/layouts/AppLayout'
import { AdminLayout } from '@/layouts/AdminLayout'
import { GuestOnly, RequireAccess } from './guards'

const page = (factory: () => Promise<{ default: ComponentType }>) => {
  const Component: LazyExoticComponent<ComponentType> = lazy(factory)
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Component />
    </Suspense>
  )
}

/**
 * Mapa de rotas. Proteções:
 *  - públicas: sem guard
 *  - /login, /register, /forgot-password: GuestOnly
 *  - /onboarding, /profile, /subscription: autenticado
 *  - demais rotas do assinante: autenticado + anamnese concluída + assinatura ativa
 *  - /admin/*: autenticado + função admin (verificada também no backend)
 */
export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: page(() => import('@/pages/public/LandingPage')) },
      { path: '/pricing', element: page(() => import('@/pages/public/PricingPage')) },
      { path: '/terms', element: page(() => import('@/pages/public/TermsPage')) },
      { path: '/privacy', element: page(() => import('@/pages/public/PrivacyPage')) },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          { path: '/login', element: page(() => import('@/pages/auth/LoginPage')) },
          { path: '/register', element: page(() => import('@/pages/auth/RegisterPage')) },
          { path: '/forgot-password', element: page(() => import('@/pages/auth/ForgotPasswordPage')) },
        ],
      },
      // Acessada pelo link de recuperação (sessão temporária de recovery).
      { path: '/reset-password', element: page(() => import('@/pages/auth/ResetPasswordPage')) },
      // Destino do link do e-mail de convite (token_hash, compatível com PKCE).
      { path: '/auth/confirm', element: page(() => import('@/pages/auth/ConfirmEmailLinkPage')) },
    ],
  },
  {
    element: <RequireAccess requirements={['auth']} />,
    children: [
      {
        element: <AuthLayout />,
        children: [{ path: '/onboarding', element: page(() => import('@/pages/onboarding/OnboardingPage')) }],
      },
      {
        element: <AppLayout />,
        children: [
          { path: '/profile', element: page(() => import('@/pages/profile/ProfilePage')) },
          { path: '/subscription', element: page(() => import('@/pages/subscription/SubscriptionPage')) },
          {
            element: <RequireAccess requirements={['auth', 'onboarded', 'subscribed']} />,
            children: [
              { path: '/dashboard', element: page(() => import('@/pages/dashboard/DashboardPage')) },
              { path: '/nutrition', element: page(() => import('@/pages/nutrition/NutritionPage')) },
              { path: '/nutrition/weekly', element: page(() => import('@/pages/nutrition/WeeklyMenuPage')) },
              { path: '/nutrition/food-log', element: page(() => import('@/pages/nutrition/FoodLogPage')) },
              { path: '/workouts', element: page(() => import('@/pages/workouts/WorkoutsPage')) },
              { path: '/workouts/history', element: page(() => import('@/pages/workouts/WorkoutHistoryPage')) },
              { path: '/hydration', element: page(() => import('@/pages/hydration/HydrationPage')) },
              { path: '/evolution', element: page(() => import('@/pages/evolution/EvolutionPage')) },
              { path: '/routine', element: page(() => import('@/pages/routine/RoutinePage')) },
              { path: '/assistant', element: page(() => import('@/pages/assistant/AssistantPage')) },
            ],
          },
        ],
      },
    ],
  },
  {
    element: <RequireAccess requirements={['auth', 'admin']} />,
    children: [
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: page(() => import('@/pages/admin/AdminDashboardPage')) },
          { path: 'users', element: page(() => import('@/pages/admin/AdminUsersPage')) },
          { path: 'subscriptions', element: page(() => import('@/pages/admin/AdminSubscriptionsPage')) },
          { path: 'payments', element: page(() => import('@/pages/admin/AdminPaymentsPage')) },
          { path: 'foods', element: page(() => import('@/pages/admin/AdminFoodsPage')) },
          { path: 'exercises', element: page(() => import('@/pages/admin/AdminExercisesPage')) },
          { path: 'videos', element: page(() => import('@/pages/admin/AdminVideosPage')) },
          { path: 'ai', element: page(() => import('@/pages/admin/AdminAIPage')) },
          { path: 'settings', element: page(() => import('@/pages/admin/AdminSettingsPage')) },
        ],
      },
    ],
  },
  ...(import.meta.env.DEV ? [{ path: '/dev/design-system', element: page(() => import('@/pages/dev/DesignSystemPage')) }] : []),
  { path: '/blocked', element: page(() => import('@/pages/public/BlockedPage')) },
  { path: '*', element: page(() => import('@/pages/public/NotFoundPage')) },
]

export const createAppRouter = () => createBrowserRouter(routes)
