import { describe, expect, it } from 'vitest'
import { decideAccess, hasActiveSubscription, safeRedirectPath } from '@/lib/access'
import type { SessionProfile } from '@/types'

const member = (over: Partial<SessionProfile> = {}): SessionProfile => ({
  id: 'u1',
  fullName: 'Teste',
  role: 'member',
  onboardingCompleted: true,
  subscriptionStatus: 'active',
  ...over,
})

const base = { configured: true, authenticated: true }

describe('decideAccess (permissões de rota)', () => {
  it('bloqueia tudo se o Supabase não estiver configurado', () => {
    expect(decideAccess({ configured: false, authenticated: true, profile: member() }, ['auth'])).toMatchObject({ allow: false, reason: 'not_configured' })
  })

  it('manda visitante para o login', () => {
    expect(decideAccess({ ...base, authenticated: false, profile: null }, ['auth'])).toMatchObject({ allow: false, redirectTo: '/login' })
  })

  it('exige anamnese antes do dashboard', () => {
    expect(decideAccess({ ...base, profile: member({ onboardingCompleted: false }) }, ['auth', 'onboarded'])).toMatchObject({ redirectTo: '/onboarding' })
  })

  it('exige assinatura ativa', () => {
    for (const status of ['canceled', 'expired', 'past_due', null] as const) {
      expect(decideAccess({ ...base, profile: member({ subscriptionStatus: status }) }, ['auth', 'onboarded', 'subscribed'])).toMatchObject({ redirectTo: '/subscription' })
    }
    for (const status of ['active', 'trialing', 'grace_period'] as const) {
      expect(decideAccess({ ...base, profile: member({ subscriptionStatus: status }) }, ['auth', 'onboarded', 'subscribed'])).toEqual({ allow: true })
    }
  })

  it('nega admin para membro comum e para perfil desconhecido', () => {
    expect(decideAccess({ ...base, profile: member() }, ['auth', 'admin'])).toMatchObject({ allow: false, reason: 'forbidden' })
    expect(decideAccess({ ...base, profile: null }, ['auth', 'admin'])).toMatchObject({ allow: false, reason: 'forbidden' })
  })

  it('libera admin para administrador', () => {
    expect(decideAccess({ ...base, profile: member({ role: 'admin' }) }, ['auth', 'admin'])).toEqual({ allow: true })
  })

  it('perfil ausente nunca libera rotas de assinante (padrão seguro)', () => {
    expect(decideAccess({ ...base, profile: null }, ['auth', 'onboarded', 'subscribed']).allow).toBe(false)
  })

  it('admin tem acesso sem assinatura', () => {
    expect(hasActiveSubscription(member({ role: 'admin', subscriptionStatus: null }))).toBe(true)
  })
})

describe('safeRedirectPath (anti open redirect)', () => {
  it.each([
    ['/nutrition', '/nutrition'],
    ['https://malicioso.com', '/dashboard'],
    ['//malicioso.com', '/dashboard'],
    ['/\\malicioso.com', '/dashboard'],
    [null, '/dashboard'],
  ])('%s → %s', (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected)
  })
})
