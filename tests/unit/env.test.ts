import { describe, expect, it, vi } from 'vitest'
import { parseEnv } from '@/lib/env'

describe('parseEnv', () => {
  it('trata strings vazias como ausentes', () => {
    expect(parseEnv({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' })).toEqual({})
  })

  it('aceita configuração válida', () => {
    const env = parseEnv({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'x'.repeat(40) })
    expect(env.VITE_SUPABASE_URL).toBe('https://abc.supabase.co')
  })

  it('rejeita URL inválida sem quebrar o app', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseEnv({ VITE_SUPABASE_URL: 'nao-e-url' })).toEqual({})
    warn.mockRestore()
  })
})
