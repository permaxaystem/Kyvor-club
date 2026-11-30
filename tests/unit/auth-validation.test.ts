import { describe, expect, it } from 'vitest'
import { loginSchema, registerSchema } from '@/validations/auth'

const valid = {
  fullName: 'Maria Silva',
  email: '  Maria@Exemplo.com ',
  password: 'senhaForte1',
  confirmPassword: 'senhaForte1',
  acceptTerms: true as const,
}

describe('validações de autenticação', () => {
  it('aceita cadastro válido e normaliza o e-mail', () => {
    const r = registerSchema.parse(valid)
    expect(r.email).toBe('maria@exemplo.com')
  })

  it('rejeita senha fraca', () => {
    const r = registerSchema.safeParse({ ...valid, password: 'abcdefgh', confirmPassword: 'abcdefgh' })
    expect(r.success).toBe(false)
  })

  it('rejeita senhas diferentes', () => {
    const r = registerSchema.safeParse({ ...valid, confirmPassword: 'outraSenha1' })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues[0]?.path).toEqual(['confirmPassword'])
  })

  it('exige aceite dos termos', () => {
    expect(registerSchema.safeParse({ ...valid, acceptTerms: false }).success).toBe(false)
  })

  it('rejeita e-mail inválido no login', () => {
    expect(loginSchema.safeParse({ email: 'invalido', password: 'x' }).success).toBe(false)
  })
})
