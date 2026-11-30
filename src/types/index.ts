export type UserRole = 'member' | 'admin'

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'grace_period' | 'canceled' | 'expired'

/** Perfil mínimo que o frontend precisa para decidir rotas. */
export interface SessionProfile {
  id: string
  fullName: string | null
  role: UserRole
  onboardingCompleted: boolean
  subscriptionStatus: SubscriptionStatus | null
}
