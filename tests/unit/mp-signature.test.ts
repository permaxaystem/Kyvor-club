// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { _hmacHexForTests, buildManifest, parseSignatureHeader, verifyMercadoPagoSignature } from '../../supabase/functions/_shared/mp-signature.ts'

const secret = 'segredo-de-teste'
const ts = '1764460800'
const now = Number(ts) * 1000 + 5000

async function header(dataId: string, requestId: string) {
  const v1 = await _hmacHexForTests(secret, buildManifest(dataId, requestId, ts))
  return `ts=${ts},v1=${v1}`
}

describe('assinatura do webhook Mercado Pago', () => {
  it('monta o manifesto oficial (id em minúsculas)', () => {
    expect(buildManifest('ABC123', 'req-1', ts)).toBe(`id:abc123;request-id:req-1;ts:${ts};`)
  })
  it('interpreta o header x-signature', () => {
    expect(parseSignatureHeader('ts=1,v1=abc')).toEqual({ ts: '1', v1: 'abc' })
    expect(parseSignatureHeader('invalido')).toBeNull()
  })
  it('aceita assinatura válida', async () => {
    expect(await verifyMercadoPagoSignature({ secret, signatureHeader: await header('123', 'req-1'), requestId: 'req-1', dataId: '123', now })).toBe(true)
  })
  it('rejeita assinatura de outro recurso (adulteração)', async () => {
    expect(await verifyMercadoPagoSignature({ secret, signatureHeader: await header('123', 'req-1'), requestId: 'req-1', dataId: '999', now })).toBe(false)
  })
  it('rejeita segredo errado', async () => {
    expect(await verifyMercadoPagoSignature({ secret: 'outro', signatureHeader: await header('123', 'req-1'), requestId: 'req-1', dataId: '123', now })).toBe(false)
  })
  it('rejeita replay antigo', async () => {
    expect(await verifyMercadoPagoSignature({ secret, signatureHeader: await header('123', 'req-1'), requestId: 'req-1', dataId: '123', now: now + 3600_000 })).toBe(false)
  })
  it('rejeita header ausente', async () => {
    expect(await verifyMercadoPagoSignature({ secret, signatureHeader: null, requestId: null, dataId: '1', now })).toBe(false)
  })
})
