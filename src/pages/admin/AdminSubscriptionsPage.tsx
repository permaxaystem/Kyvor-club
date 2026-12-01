import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Badge, Button, DataTable, ErrorState, PageHeader, SectionSpinner, Select } from '@/components/ui'
import { EntityFormModal, type FieldDef } from '@/components/admin/EntityFormModal'
import { Tabs } from '@/components/admin/Tabs'
import { errorMessage } from '@/components/nutrition/totals'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { listAllPlans, listCoupons, listSubscriptions, saveCoupon, savePlan } from '@/services/admin'
import { SUBSCRIPTION_STATUS_LABEL } from '@/services/billing'
import type { CouponRow, PlanRow } from '@/types/domain'
import { formatCurrencyBRL, formatDate } from '@/utils/format'

type Tab = 'subs' | 'plans' | 'coupons'

const planFields: FieldDef[] = [
  { name: 'name', label: 'Nome', type: 'text', required: true },
  { name: 'slug', label: 'Identificador (slug)', type: 'text', required: true, hint: 'Minúsculas, números e hífen. Ex.: mensal' },
  { name: 'description', label: 'Descrição', type: 'textarea' },
  { name: 'interval', label: 'Periodicidade', type: 'select', required: true, options: [{ value: 'monthly', label: 'Mensal' }, { value: 'yearly', label: 'Anual' }] },
  { name: 'price_cents', label: 'Preço (R$)', type: 'money', required: true },
  { name: 'promo_price_cents', label: 'Preço promocional (R$)', type: 'money' },
  { name: 'promo_ends_at', label: 'Promoção válida até', type: 'datetime' },
  { name: 'trial_days', label: 'Dias de teste grátis', type: 'number', min: 0, max: 60 },
  { name: 'grace_days', label: 'Dias de carência', type: 'number', min: 0, max: 30 },
  { name: 'kiwify_checkout_url', label: 'Link do checkout Kiwify (opcional)', type: 'text', hint: 'Ex.: https://pay.kiwify.com.br/AbC123. Preenchido, o plano é vendido pela Kiwify; vazio, pelo Mercado Pago. O preço deve ser o mesmo do produto na Kiwify.' },
  { name: 'benefits', label: 'Benefícios', type: 'tags' },
  { name: 'assistant_messages_per_day', label: 'Limite: mensagens ao assistente/dia', type: 'number', min: 0, max: 1000 },
  { name: 'food_photos_per_month', label: 'Limite: análises de foto/mês', type: 'number', min: 0, max: 1000 },
  { name: 'plan_generations_per_month', label: 'Limite: gerações de planos/mês', type: 'number', min: 0, max: 100 },
  { name: 'sort_order', label: 'Ordem de exibição', type: 'number', min: 0, max: 100 },
  { name: 'is_active', label: 'Plano ativo (visível na página de preços)', type: 'checkbox' },
]

const LIMIT_KEYS = ['assistant_messages_per_day', 'food_photos_per_month', 'plan_generations_per_month'] as const

function planToForm(p: PlanRow | null): Record<string, unknown> {
  if (!p) return { interval: 'monthly', trial_days: 0, grace_days: 5, sort_order: 0, is_active: false, assistant_messages_per_day: 30, food_photos_per_month: 30, plan_generations_per_month: 8 }
  return { ...(p as unknown as Record<string, unknown>), ...Object.fromEntries(LIMIT_KEYS.map((k) => [k, p.ai_limits?.[k]])) }
}

function formToPlan(v: Record<string, unknown>): Partial<PlanRow> {
  const ai_limits = Object.fromEntries(LIMIT_KEYS.filter((k) => v[k] != null).map((k) => [k, v[k]]))
  const rest = Object.fromEntries(Object.entries(v).filter(([k]) => !(LIMIT_KEYS as readonly string[]).includes(k)))
  return { ...rest, trial_days: (v.trial_days as number | null) ?? 0, grace_days: (v.grace_days as number | null) ?? 5, sort_order: (v.sort_order as number | null) ?? 0, ai_limits } as Partial<PlanRow>
}

export default function AdminSubscriptionsPage() {
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('subs')
  const [status, setStatus] = useState('')
  const [editPlan, setEditPlan] = useState<{ plan: PlanRow | null } | null>(null)
  const [editCoupon, setEditCoupon] = useState<{ coupon: CouponRow | null } | null>(null)
  const plans = useAsync(listAllPlans, [])
  const coupons = useAsync(listCoupons, [])
  const subs = useAsync(() => listSubscriptions(status || undefined), [status])

  const couponFields: FieldDef[] = [
    { name: 'code', label: 'Código', type: 'text', required: true, hint: '3 a 30 caracteres: letras, números, _ ou -' },
    { name: 'description', label: 'Descrição interna', type: 'text' },
    { name: 'discount_percent', label: 'Desconto (%)', type: 'number', min: 1, max: 100, hint: 'Preencha percentual OU valor fixo' },
    { name: 'discount_cents', label: 'Desconto fixo (R$)', type: 'money' },
    { name: 'valid_from', label: 'Válido a partir de', type: 'datetime' },
    { name: 'valid_until', label: 'Válido até', type: 'datetime' },
    { name: 'max_redemptions', label: 'Máximo de usos', type: 'number', min: 1, max: 1000000 },
    { name: 'plan_ids', label: 'Planos (vazio = todos)', type: 'multiselect', options: (plans.data ?? []).map((p) => ({ value: p.id, label: p.name })) },
    { name: 'is_active', label: 'Cupom ativo', type: 'checkbox' },
  ]

  const save = async (fn: () => Promise<void>, ok: string, close: () => void, reload: () => Promise<void>) => {
    try {
      await fn()
      toast.success(ok)
      close()
      await reload()
    } catch (err) {
      toast.error('Não foi possível salvar', errorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Assinaturas" description="Assinantes, planos e cupons. Alterações de plano valem para novas assinaturas." />
      <Tabs label="Seções" value={tab} onChange={setTab} tabs={[{ value: 'subs', label: 'Assinantes' }, { value: 'plans', label: 'Planos' }, { value: 'coupons', label: 'Cupons' }]} />

      {tab === 'subs' && (
        <>
          <div className="max-w-xs">
            <Select id="sub-status" aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Todos os status" options={Object.entries(SUBSCRIPTION_STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
          </div>
          {subs.loading && !subs.data ? <SectionSpinner /> : subs.error ? <ErrorState onRetry={subs.reload} /> : (
            <DataTable
              caption="Assinaturas"
              rows={subs.data ?? []}
              rowKey={(s) => s.id}
              empty={<p className="text-sm text-ash">Nenhuma assinatura.</p>}
              columns={[
                { key: 'user', header: 'Usuário', cell: (s) => (<div><p>{s.profile?.full_name ?? '—'}</p><p className="text-xs text-ash">{s.profile?.email}</p></div>) },
                { key: 'plan', header: 'Plano', cell: (s) => s.subscription_plans?.name ?? '—' },
                { key: 'price', header: 'Valor', cell: (s) => formatCurrencyBRL(s.price_cents) },
                { key: 'status', header: 'Status', cell: (s) => <Badge tone={['active', 'trialing'].includes(s.status) ? 'lime' : ['past_due', 'grace_period'].includes(s.status) ? 'warning' : 'neutral'}>{SUBSCRIPTION_STATUS_LABEL[s.status]}{s.cancel_at_period_end ? ' · cancelamento agendado' : ''}</Badge> },
                { key: 'end', header: 'Fim do período', cell: (s) => (s.current_period_end ? formatDate(s.current_period_end) : '—') },
                { key: 'created', header: 'Criada', cell: (s) => formatDate(s.created_at) },
              ]}
            />
          )}
        </>
      )}

      {tab === 'plans' && (
        <>
          <Button leftIcon={<Plus size={16} />} onClick={() => setEditPlan({ plan: null })}>Novo plano</Button>
          {plans.loading && !plans.data ? <SectionSpinner /> : plans.error ? <ErrorState onRetry={plans.reload} /> : (
            <DataTable
              caption="Planos"
              rows={plans.data ?? []}
              rowKey={(p) => p.id}
              empty={<p className="text-sm text-ash">Nenhum plano cadastrado. Crie o primeiro para liberar a página de preços.</p>}
              columns={[
                { key: 'name', header: 'Plano', cell: (p) => (<div><p className="font-medium">{p.name}</p><p className="text-xs text-ash">{p.slug}</p></div>) },
                { key: 'interval', header: 'Periodicidade', cell: (p) => (p.interval === 'yearly' ? 'Anual' : 'Mensal') },
                { key: 'price', header: 'Preço', cell: (p) => (<span>{formatCurrencyBRL(p.price_cents)}{p.promo_price_cents ? <span className="block text-xs text-lime">promo {formatCurrencyBRL(p.promo_price_cents)}</span> : null}</span>) },
                { key: 'trial', header: 'Teste', cell: (p) => (p.trial_days ? `${p.trial_days} dias` : '—') },
                { key: 'active', header: 'Status', cell: (p) => (p.is_active ? <Badge tone="lime">Ativo</Badge> : <Badge>Inativo</Badge>) },
                { key: 'edit', header: <span className="sr-only">Editar</span>, cell: (p) => <Button size="sm" variant="ghost" leftIcon={<Pencil size={14} />} onClick={() => setEditPlan({ plan: p })}>Editar</Button> },
              ]}
            />
          )}
        </>
      )}

      {tab === 'coupons' && (
        <>
          <Button leftIcon={<Plus size={16} />} onClick={() => setEditCoupon({ coupon: null })}>Novo cupom</Button>
          {coupons.loading && !coupons.data ? <SectionSpinner /> : coupons.error ? <ErrorState onRetry={coupons.reload} /> : (
            <DataTable
              caption="Cupons"
              rows={coupons.data ?? []}
              rowKey={(c) => c.id}
              empty={<p className="text-sm text-ash">Nenhum cupom.</p>}
              columns={[
                { key: 'code', header: 'Código', cell: (c) => <span className="font-mono">{c.code}</span> },
                { key: 'discount', header: 'Desconto', cell: (c) => (c.discount_percent ? `${c.discount_percent}%` : formatCurrencyBRL(c.discount_cents ?? 0)) },
                { key: 'uses', header: 'Usos', cell: (c) => `${c.redemptions}${c.max_redemptions ? ` / ${c.max_redemptions}` : ''}` },
                { key: 'valid', header: 'Validade', cell: (c) => (c.valid_until ? `até ${formatDate(c.valid_until)}` : 'sem prazo') },
                { key: 'active', header: 'Status', cell: (c) => (c.is_active ? <Badge tone="lime">Ativo</Badge> : <Badge>Inativo</Badge>) },
                { key: 'edit', header: <span className="sr-only">Editar</span>, cell: (c) => <Button size="sm" variant="ghost" leftIcon={<Pencil size={14} />} onClick={() => setEditCoupon({ coupon: c })}>Editar</Button> },
              ]}
            />
          )}
        </>
      )}

      {editPlan && (
        <EntityFormModal
          open
          title={editPlan.plan ? `Editar ${editPlan.plan.name}` : 'Novo plano'}
          fields={planFields}
          initial={planToForm(editPlan.plan)}
          onClose={() => setEditPlan(null)}
          onSubmit={(v) => save(() => savePlan({ ...formToPlan(v), id: editPlan.plan?.id }), 'Plano salvo', () => setEditPlan(null), plans.reload)}
        />
      )}
      {editCoupon && (
        <EntityFormModal
          open
          title={editCoupon.coupon ? `Editar ${editCoupon.coupon.code}` : 'Novo cupom'}
          fields={couponFields}
          initial={(editCoupon.coupon as unknown as Record<string, unknown> | null) ?? { is_active: true, plan_ids: [] }}
          onClose={() => setEditCoupon(null)}
          onSubmit={async (v) => {
            if ((v.discount_percent == null) === (v.discount_cents == null)) {
              toast.error('Desconto inválido', 'Informe percentual OU valor fixo (apenas um).')
              return
            }
            await save(() => saveCoupon({ ...(v as Partial<CouponRow>), valid_from: (v.valid_from as string | null) ?? new Date().toISOString(), code: String(v.code).toUpperCase(), id: editCoupon.coupon?.id }), 'Cupom salvo', () => setEditCoupon(null), coupons.reload)
          }}
        />
      )}
    </div>
  )
}
