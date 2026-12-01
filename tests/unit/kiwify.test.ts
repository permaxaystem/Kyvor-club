import { describe, expect, it } from 'vitest'
import { hmacSha1Hex, verifyKiwifySignature } from '../../supabase/functions/_shared/kiwify-signature.ts'
import { buildKiwifyCheckoutUrl, isKiwifyCheckoutUrl, kiwifyAction, kiwifyEventKey, kiwifyPaymentId, parseKiwifyDate, paymentStatusFor, saleConfirms } from '@engine/kiwify.ts'

// Vetor de teste publicado na documentação da Kiwify (webhooks/receiving).
const token = 'kiwify-token-de-teste'
const body = '{"order_id":"9b1c2d3e-0000-4000-8000-000000000001","order_status":"paid","webhook_event_type":"order_approved"}'
const signature = 'bf18f352a4f981b91dfa3f6d8742a81080ab8c86'

describe('assinatura do webhook Kiwify', () => {
  it('confere com o vetor oficial (HMAC-SHA1 do corpo bruto)', async () => {
    expect(await hmacSha1Hex(token, body)).toBe(signature)
    expect(await verifyKiwifySignature({ token, rawBody: body, signature })).toBe(true)
    expect(await verifyKiwifySignature({ token, rawBody: body, signature: signature.toUpperCase() })).toBe(true)
  })
  it('recusa token errado, corpo alterado, reserializado ou assinatura ausente/malformada', async () => {
    expect(await verifyKiwifySignature({ token: 'outro', rawBody: body, signature })).toBe(false)
    expect(await verifyKiwifySignature({ token, rawBody: body.replace('paid', 'refunded'), signature })).toBe(false)
    expect(await verifyKiwifySignature({ token, rawBody: JSON.stringify(JSON.parse(body), null, 1), signature })).toBe(false)
    expect(await verifyKiwifySignature({ token, rawBody: body, signature: null })).toBe(false)
    expect(await verifyKiwifySignature({ token, rawBody: body, signature: 'abc' })).toBe(false)
    expect(await verifyKiwifySignature({ token: '', rawBody: body, signature })).toBe(false)
  })
})

describe('checkout Kiwify', () => {
  it('aceita só links https de pay.kiwify.com.br', () => {
    expect(isKiwifyCheckoutUrl('https://pay.kiwify.com.br/AbC123')).toBe(true)
    expect(isKiwifyCheckoutUrl('http://pay.kiwify.com.br/AbC123')).toBe(false)
    expect(isKiwifyCheckoutUrl('https://pay.kiwify.com.br.evil.com/AbC123')).toBe(false)
    expect(isKiwifyCheckoutUrl('https://evil.com/?pay.kiwify.com.br')).toBe(false)
    expect(isKiwifyCheckoutUrl('https://pay.kiwify.com.br/')).toBe(false)
  })
  it('anexa o sck com o id da assinatura pendente e descarta parâmetros antigos', () => {
    const u = new URL(buildKiwifyCheckoutUrl('https://pay.kiwify.com.br/AbC123?sck=velho&x=1#a', '11111111-2222-4333-8444-555555555555'))
    expect(u.origin + u.pathname).toBe('https://pay.kiwify.com.br/AbC123')
    expect([...u.searchParams.entries()]).toEqual([['sck', '11111111-2222-4333-8444-555555555555']])
    expect(() => buildKiwifyCheckoutUrl('https://evil.com/x', 's')).toThrow()
  })
})

describe('eventos Kiwify', () => {
  it('mapeia cada evento para a ação de acesso', () => {
    expect(kiwifyAction('order_approved')).toBe('approve')
    expect(kiwifyAction('subscription_renewed')).toBe('approve')
    expect(kiwifyAction('order_refunded')).toBe('refund')
    expect(kiwifyAction('chargeback')).toBe('chargeback')
    expect(kiwifyAction('order_rejected')).toBe('reject')
    expect(kiwifyAction('subscription_late')).toBe('late')
    expect(kiwifyAction('subscription_canceled')).toBe('cancel')
    for (const e of ['billet_created', 'pix_created', 'subscription_trial_started', 'qualquer']) expect(kiwifyAction(e)).toBe('ignore')
  })
  it('só libera/estorna quando a venda consultada na API confirma o status', () => {
    expect(saleConfirms('approve', 'paid')).toBe(true)
    expect(saleConfirms('approve', 'waiting_payment')).toBe(false)
    expect(saleConfirms('approve', 'refunded')).toBe(false)
    expect(saleConfirms('refund', 'refunded')).toBe(true)
    expect(saleConfirms('refund', 'paid')).toBe(false)
    expect(saleConfirms('chargeback', 'chargedback')).toBe(true)
    expect(saleConfirms('approve', undefined)).toBe(false)
  })
  it('status de pagamento, chave de idempotência e id do pagamento', () => {
    expect(paymentStatusFor('approve')).toBe('approved')
    expect(paymentStatusFor('refund')).toBe('refunded')
    expect(paymentStatusFor('chargeback')).toBe('charged_back')
    expect(paymentStatusFor('reject')).toBe('rejected')
    expect(paymentStatusFor('cancel')).toBeNull()
    expect(kiwifyEventKey({ webhook_event_type: 'order_approved', order_id: 'o1', subscription_id: 's1' })).toBe('order_approved:o1:s1')
    expect(kiwifyEventKey({ webhook_event_type: 'subscription_canceled', subscription_id: 's1' })).toBe('subscription_canceled::s1')
    expect(kiwifyPaymentId('o1')).toBe('kiwify:o1')
  })
  it('lê datas do webhook (horário de Brasília) e da API (ISO)', () => {
    expect(parseKiwifyDate('2026-12-01 10:30')?.toISOString()).toBe('2026-12-01T13:30:00.000Z')
    expect(parseKiwifyDate('2023-10-31T16:34:35.491Z')?.toISOString()).toBe('2023-10-31T16:34:35.491Z')
    expect(parseKiwifyDate(null)).toBeNull()
    expect(parseKiwifyDate('lixo')).toBeNull()
  })
})
