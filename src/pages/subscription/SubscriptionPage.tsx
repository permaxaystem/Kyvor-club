import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, CreditCard, ShieldCheck } from 'lucide-react'
import { Badge, Button, Card, CardHeader, ErrorState, Input, Modal, PageHeader, SectionSpinner } from '@/components/ui'
import { PlanCard } from '@/components/billing/PlanCard'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cancelSubscription, getMySubscriptions, isCheckoutUrl, isCourtesy, listActivePlans, listMyPayments, PAYMENT_STATUS_LABEL, planProviderName, providerName, quotePlan, reactivateSubscription, startCheckout, SUBSCRIPTION_STATUS_LABEL, syncSubscription, type Quote } from '@/services/billing'
import type { SubscriptionRow } from '@/types/domain'
import { formatCurrencyBRL, formatDate } from '@/utils/format'

const hasAccess = (s: SubscriptionRow) =>
  ['active', 'trialing'].includes(s.status) ? !s.current_period_end || new Date(s.current_period_end) > new Date(Date.now() - 86_400_000) : ['past_due', 'grace_period'].includes(s.status) ? !!s.grace_until && new Date(s.grace_until) > new Date() : s.status === 'canceled' && !!s.current_period_end && new Date(s.current_period_end) > new Date()

/** Preposição + nome do provedor ("no Mercado Pago", "na Kiwify"). */
const prep = (name: string, m: string, f: string) => `${name === 'Kiwify' ? f : m} ${name}`

function redirectTo(url: string) {
  if (!isCheckoutUrl(url)) throw new Error('Link de pagamento inválido.')
  window.location.assign(url)
}

export default function SubscriptionPage() {
  const { profile, refreshProfile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const [params, setParams] = useSearchParams()
  const [selectedPlan, setSelectedPlan] = useState<string | null>(params.get('plan'))
  const [coupon, setCoupon] = useState('')
  const [quote, setQuote] = useState<{ plan: string; coupon: string; data: Quote } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const synced = useRef(false)

  const data = useAsync(async () => {
    const [subs, plans, payments] = await Promise.all([getMySubscriptions(userId), listActivePlans(), listMyPayments(userId)])
    return { subs, plans, payments }
  }, [userId])

  // Retorno do checkout: confirma o status no provedor (via servidor).
  useEffect(() => {
    if (params.get('checkout') !== 'return' || synced.current) return
    synced.current = true
    void (async () => {
      try {
        const r = await syncSubscription()
        await refreshProfile()
        await data.reload()
        if (r.status === 'active' || r.status === 'trialing') toast.success('Assinatura ativa!', 'Bem-vindo ao KYVOR CLUB.')
        else toast.success('Pagamento em processamento', 'Assim que o pagamento for confirmado, seu acesso é liberado automaticamente.')
      } catch (err) {
        toast.error('Não foi possível confirmar agora', errorMessage(err))
      } finally {
        params.delete('checkout')
        setParams(params, { replace: true })
      }
    })()
  }, [params, setParams, refreshProfile, data, toast])

  if (data.loading && !data.data) return <SectionSpinner />
  if (data.error || !data.data) return <ErrorState onRetry={data.reload} />
  const { subs, plans, payments } = data.data
  const current = subs.find(hasAccess) ?? null
  const pending = subs.find((s) => s.status === 'pending' && s.id !== current?.id)
  const last = subs[0]
  const selected = plans.find((p) => p.id === selectedPlan) ?? null
  const selectedIsKiwify = !!selected?.kiwify_checkout_url

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try {
      await fn()
    } catch (err) {
      toast.error('Não foi possível concluir', errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const applyCoupon = (planId: string) =>
    run(`quote-${planId}`, async () => {
      const q = await quotePlan(planId, coupon.trim() || undefined)
      setQuote({ plan: planId, coupon: coupon.trim(), data: q })
      if (coupon.trim()) toast.success('Cupom aplicado')
    })

  return (
    <div className="space-y-6">
      <PageHeader title="Assinatura" description="Gerencie seu plano, pagamentos e renovação." />

      {current ? (
        <Card className="p-5">
          <CardHeader
            icon={<ShieldCheck size={18} />}
            title={current.subscription_plans?.name ?? 'Plano'}
            subtitle={isCourtesy(current) ? 'Acesso cortesia · sem cobrança' : `${formatCurrencyBRL(current.price_cents)} / ${current.subscription_plans?.interval === 'yearly' ? 'ano' : 'mês'}`}
            action={<Badge tone={current.status === 'active' || current.status === 'trialing' ? 'lime' : 'warning'}>{current.cancel_at_period_end ? 'Cancelamento agendado' : SUBSCRIPTION_STATUS_LABEL[current.status]}</Badge>}
          />
          <div className="mt-3 space-y-1 text-sm text-ash">
            {isCourtesy(current) && <p>{current.current_period_end ? <>Acesso liberado até <span className="text-white">{formatDate(current.current_period_end, { dateStyle: 'long' })}</span>.</> : 'Acesso liberado sem data de término.'} Nenhum valor será cobrado.</p>}
            {!isCourtesy(current) && current.current_period_end && <p>{current.cancel_at_period_end || current.status === 'canceled' ? 'Acesso até' : current.status === 'trialing' ? 'Teste grátis até' : 'Próxima renovação'}: <span className="text-white">{formatDate(current.current_period_end, { dateStyle: 'long' })}</span></p>}
            {current.grace_until && ['past_due', 'grace_period'].includes(current.status) && (
              <p className="flex items-center gap-2 text-warning">
                <AlertTriangle size={14} /> Pagamento não confirmado. Regularize {prep(providerName(current), 'no', 'na')} até {formatDate(current.grace_until, { dateStyle: 'long' })} para não perder o acesso.
              </p>
            )}
          </div>
          {!isCourtesy(current) && <div className="mt-4 flex flex-wrap gap-2">
            {current.cancel_at_period_end || current.status === 'canceled' ? (
              <Button loading={busy === 'reactivate'} onClick={() => run('reactivate', async () => redirectTo((await reactivateSubscription()).init_point))}>
                Reativar assinatura
              </Button>
            ) : current.provider === 'kiwify' ? (
              <p className="text-sm text-ash">Para cancelar, use o link “Gerenciar assinatura” no e-mail da compra ou a sua área de cliente na Kiwify. Seu acesso continua até o fim do período pago.</p>
            ) : (
              <Button variant="ghost" onClick={() => setCancelOpen(true)}>
                Cancelar assinatura
              </Button>
            )}
          </div>}
        </Card>
      ) : (
        <>
          {last && last.status !== 'pending' && (
            <Card className="border-warning/40 p-4 text-sm">
              <p className="font-semibold text-warning">Sua assinatura está {SUBSCRIPTION_STATUS_LABEL[last.status].toLowerCase()}.</p>
              <p className="text-ash">Escolha um plano abaixo para voltar a usar todos os recursos.</p>
            </Card>
          )}
          {pending && (
            <Card className="p-4 text-sm text-ash">
              Existe um pagamento aguardando confirmação {prep(providerName(pending), 'do', 'da')}.{' '}
              <button type="button" className="text-lime underline" onClick={() => run('sync', async () => (await syncSubscription(), await refreshProfile(), await data.reload()))}>
                Verificar agora
              </button>
            </Card>
          )}
          {selectedIsKiwify ? (
            <p className="text-sm text-ash">Tem cupom? Aplique direto no checkout da Kiwify.</p>
          ) : (
          <div className="flex max-w-md items-end gap-2">
            <Input id="coupon" label="Cupom de desconto" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} maxLength={30} placeholder="Opcional" />
            <Button variant="outline" disabled={!selectedPlan || !coupon.trim()} loading={!!selectedPlan && busy === `quote-${selectedPlan}`} onClick={() => selectedPlan && applyCoupon(selectedPlan)}>
              Aplicar
            </Button>
          </div>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {plans.map((p) => {
              const q = quote?.plan === p.id ? quote.data : null
              return (
                <PlanCard
                  key={p.id}
                  plan={p}
                  highlight={selectedPlan === p.id}
                  action={
                    <div className="space-y-2">
                      {q && q.price.discountCents > 0 && <p className="text-sm text-lime">Com cupom: {formatCurrencyBRL(q.price.finalCents)}</p>}
                      <Button variant={selectedPlan === p.id ? 'primary' : 'outline'} className="w-full" onClick={() => setSelectedPlan(p.id)} aria-pressed={selectedPlan === p.id}>
                        {selectedPlan === p.id ? 'Selecionado' : 'Selecionar'}
                      </Button>
                    </div>
                  }
                />
              )
            })}
          </div>
          <Button
            size="lg"
            leftIcon={<CreditCard size={18} />}
            disabled={!selectedPlan}
            loading={busy === 'checkout'}
            onClick={() =>
              run('checkout', async () => {
                const code = selectedIsKiwify ? undefined : quote?.plan === selectedPlan && quote.coupon ? quote.coupon : coupon.trim() || undefined
                redirectTo((await startCheckout(selectedPlan!, code)).init_point)
              })
            }
          >
            Continuar para o pagamento
          </Button>
          <p className="text-xs text-ash">Você será direcionado {prep(planProviderName(selected), 'ao', 'à')}. O KYVOR CLUB não recebe nem armazena dados do seu cartão.</p>
        </>
      )}

      <Card className="p-4">
        <CardHeader title="Histórico de pagamentos" />
        {payments.length === 0 ? (
          <p className="mt-3 text-sm text-ash">Nenhum pagamento registrado.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-ash">
                <tr>
                  <th className="p-2">Data</th>
                  <th className="p-2">Valor</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Método</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="p-2">{formatDate(p.paid_at ?? p.created_at)}</td>
                    <td className="p-2">{formatCurrencyBRL(p.amount_cents)}</td>
                    <td className="p-2">
                      <Badge tone={p.status === 'approved' || p.status === 'authorized' ? 'lime' : p.status === 'rejected' || p.status === 'charged_back' ? 'danger' : 'neutral'}>{PAYMENT_STATUS_LABEL[p.status]}</Badge>
                    </td>
                    <td className="p-2 text-ash">{p.method ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancelar assinatura?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              Manter assinatura
            </Button>
            <Button
              variant="danger"
              loading={busy === 'cancel'}
              onClick={() =>
                run('cancel', async () => {
                  await cancelSubscription()
                  setCancelOpen(false)
                  toast.success('Cancelamento agendado', 'Você mantém o acesso até o fim do período pago.')
                  await refreshProfile()
                  await data.reload()
                })
              }
            >
              Confirmar cancelamento
            </Button>
          </>
        }
      >
        <p className="text-sm text-ash">As próximas cobranças serão interrompidas no Mercado Pago. Seu acesso continua até {current?.current_period_end ? formatDate(current.current_period_end, { dateStyle: 'long' }) : 'o fim do período pago'}.</p>
      </Modal>
    </div>
  )
}
