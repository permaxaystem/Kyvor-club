import { requireSupabase } from '@/lib/supabase'
import { env } from '@/lib/env'
import type { LoginInput, RegisterInput } from '@/validations/auth'

const appUrl = () => env.VITE_APP_URL ?? window.location.origin

/** Mensagens neutras: não revelam se um e-mail existe (proteção contra enumeração). */
export function authErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message.toLowerCase() : ''
  if (msg.includes('invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (msg.includes('email not confirmed')) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.'
  if (msg.includes('rate limit') || msg.includes('too many')) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
  if (msg.includes('weak') || msg.includes('password')) return 'Senha fraca ou inválida. Use ao menos 8 caracteres com letras e números.'
  if (msg.includes('network') || msg.includes('fetch')) return 'Sem conexão com o servidor. Verifique sua internet.'
  return 'Não foi possível concluir a operação. Tente novamente.'
}

export async function signIn({ email, password }: LoginInput) {
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signUp(input: RegisterInput) {
  const { data, error } = await requireSupabase().auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${appUrl()}/onboarding`,
      data: { full_name: input.fullName },
    },
  })
  if (error) throw error
  // Registra o aceite dos termos se a sessão já existir (confirmação de e-mail desativada).
  if (data.session && data.user) {
    await requireSupabase()
      .from('profiles')
      .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
      .eq('id', data.user.id)
  }
  return { needsConfirmation: !data.session }
}

export const TERMS_VERSION = '2026-11-30'
export const HEALTH_CONSENT_VERSION = '2026-11-30'

export async function requestPasswordReset(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${appUrl()}/reset-password` })
  // Erros de "usuário não encontrado" não são mostrados (anti-enumeração).
  if (error && /rate limit/i.test(error.message)) throw error
}

export async function updatePassword(password: string) {
  const { error } = await requireSupabase().auth.updateUser({ password })
  if (error) throw error
  // Encerra as outras sessões após trocar a senha.
  await requireSupabase().auth.signOut({ scope: 'others' })
}

/** Tipos de link de e-mail aceitos em /auth/confirm (token_hash do Supabase Auth). */
export type EmailLinkType = 'invite' | 'recovery'
export const isEmailLinkType = (v: string | null): v is EmailLinkType => v === 'invite' || v === 'recovery'

/**
 * Valida o link recebido por e-mail (convite ou recuperação) e abre a sessão.
 * Funciona com o fluxo PKCE: o link traz token_hash em vez de tokens no fragmento da URL.
 */
export async function verifyEmailLink(tokenHash: string, type: EmailLinkType) {
  const { error } = await requireSupabase().auth.verifyOtp({ token_hash: tokenHash, type })
  if (error) throw error
}

/** Registra o aceite dos termos para quem entrou por convite (não passou pelo cadastro). */
export async function acceptTerms(userId: string) {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
    .eq('id', userId)
  if (error) throw error
}
