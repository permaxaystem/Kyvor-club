import type { SessionProfile, SubscriptionStatus } from '@/types'

/**
 * Regras de acesso às rotas do frontend (camada de UX).
 * A segurança real está no backend: RLS no Postgres e checagens nas Edge Functions.
 * Mesmo assim, o padrão aqui é sempre NEGAR quando falta informação.
 */
export type Requirement = 'auth' | 'onboarded' | 'subscribed' | 'admin'

export type AccessDecision =
  | { allow: true }
  | { allow: false; redirectTo: string; reason: 'unauthenticated' | 'onboarding' | 'subscription' | 'forbidden' | 'not_configured' | 'blocked' }

export interface AccessInput {
  configured: boolean
  authenticated: boolean
  profile: SessionProfile | null
}

export const ACTIVE_SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] = ['trialing', 'active', 'grace_period']

export function hasActiveSubscription(profile: SessionProfile | null): boolean {
  if (!profile) return false
  if (profile.role === 'admin') return true
  return profile.subscriptionStatus !== null && ACTIVE_SUBSCRIPTION_STATUSES.includes(profile.subscriptionStatus)
}

export function decideAccess(input: AccessInput, requirements: Requirement[]): AccessDecision {
  if (!input.configured) return { allow: false, redirectTo: '/login', reason: 'not_configured' }
  if (!input.authenticated) return { allow: false, redirectTo: '/login', reason: 'unauthenticated' }

  const { profile } = input

  if (profile?.blocked) return { allow: false, redirectTo: '/blocked', reason: 'blocked' }

  if (requirements.includes('admin')) {
    return profile?.role === 'admin' ? { allow: true } : { allow: false, redirectTo: '/dashboard', reason: 'forbidden' }
  }

  if (requirements.includes('onboarded') && !profile?.onboardingCompleted) {
    return { allow: false, redirectTo: '/onboarding', reason: 'onboarding' }
  }

  if (requirements.includes('subscribed') && !hasActiveSubscription(profile)) {
    return { allow: false, redirectTo: '/subscription', reason: 'subscription' }
  }

  return { allow: true }
}

/** Evita open redirect: só aceita caminhos internos. */
export function safeRedirectPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return fallback
  return raw
}
