export type UserRole = 'member' | 'admin'

export type SubscriptionStatus = 'pending' | 'trialing' | 'active' | 'past_due' | 'grace_period' | 'canceled' | 'expired'

/** Perfil mínimo que o frontend precisa para decidir rotas. */
export interface SessionProfile {
  id: string
  fullName: string | null
  role: UserRole
  blocked?: boolean
  onboardingCompleted: boolean
  subscriptionStatus: SubscriptionStatus | null
}
