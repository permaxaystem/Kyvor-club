import { AlertTriangle, Cpu, CreditCard, TrendingUp, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardHeader, ErrorState, PageHeader, SectionSpinner, StatCard } from '@/components/ui'
import { TrendChart } from '@/components/charts/TrendChart'
import { useAsync } from '@/hooks/useAsync'
import { getAdminMetrics } from '@/services/admin'
import { shortDate } from '@/utils/dates'
import { formatCurrencyBRL, formatNumber } from '@/utils/format'

const usd = (v: number) => `US$ ${Number(v).toFixed(2)}`
const FEATURE_LABEL: Record<string, string> = { assistant: 'Assistente', meal_plan: 'Cardápio', meal_swap: 'Troca de refeição', workout: 'Treino', progress: 'Progresso', food_photo: 'Foto de refeição', exercise_video: 'Vídeo de exercício' }

export default function AdminDashboardPage() {
  const m = useAsync(getAdminMetrics, [])
  if (m.loading && !m.data) return <SectionSpinner />
  if (m.error || !m.data) return <ErrorState onRetry={m.reload} />
  const d = m.data
  return (
    <div className="space-y-6">
      <PageHeader title="Visão geral" description="Indicadores da plataforma em tempo real." />
      {(d.webhooks_failed > 0 || d.payments_failed_30d > 0) && (
        <Card className="flex gap-3 border-warning/40 p-4 text-sm">
          <AlertTriangle className="shrink-0 text-warning" size={18} />
          <p className="text-ash">
            {d.webhooks_failed > 0 && <><span className="text-white">{d.webhooks_failed} webhook(s) com falha</span> aguardando reenvio do Mercado Pago. </>}
            {d.payments_failed_30d > 0 && <><span className="text-white">{d.payments_failed_30d} pagamento(s) recusado(s)</span> em 30 dias. </>}
            <Link to="/admin/payments" className="text-lime">Ver pagamentos</Link>
          </p>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Usuários" value={formatNumber(d.users_total)} hint={`+${formatNumber(d.users_new_30d)} em 30 dias`} icon={<Users size={18} />} />
        <StatCard label="Assinantes ativos" value={formatNumber(d.subscribers_active)} hint={`${d.subscribers_trialing} em teste · ${d.subscribers_grace} em carência`} icon={<TrendingUp size={18} />} />
        <StatCard label="MRR" value={formatCurrencyBRL(d.mrr_cents)} hint={`${d.cancellations_30d} cancelamento(s) em 30 dias`} icon={<CreditCard size={18} />} />
        <StatCard label="Receita 30 dias" value={formatCurrencyBRL(d.revenue_30d_cents)} />
        <StatCard label="Chamadas de IA (30d)" value={formatNumber(d.ai_calls_30d)} hint={`${d.ai_errors_30d} erro(s)/recusa(s)`} icon={<Cpu size={18} />} />
        <StatCard label="Custo de IA (30d)" value={usd(d.ai_cost_30d_usd)} hint={`hoje: ${usd(d.ai_cost_today_usd)}`} />
        <StatCard label="Contas bloqueadas" value={formatNumber(d.users_blocked)} />
        <StatCard label="Ticket médio" value={d.subscribers_active ? formatCurrencyBRL(Math.round(d.mrr_cents / d.subscribers_active)) : '—'} hint="MRR ÷ assinantes" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <CardHeader title="Novos cadastros (30 dias)" />
          <TrendChart data={d.signups_by_day.map((x) => ({ label: shortDate(x.day), value: x.n }))} height={200} />
        </Card>
        <Card className="p-4">
          <CardHeader title="Receita diária (30 dias)" />
          <TrendChart data={d.revenue_by_day.map((x) => ({ label: shortDate(x.day), value: x.cents / 100 }))} unit="R$" height={200} />
        </Card>
      </div>
      <Card className="p-4">
        <CardHeader title="IA por recurso (30 dias)" action={<Link to="/admin/ai" className="text-sm text-lime">Configurar IA</Link>} />
        {d.ai_by_feature.length === 0 ? (
          <p className="mt-2 text-sm text-ash">Sem uso registrado.</p>
        ) : (
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-ash">
              <tr><th className="p-2">Recurso</th><th className="p-2">Chamadas</th><th className="p-2">Erros</th><th className="p-2 text-right">Custo</th></tr>
            </thead>
            <tbody>
              {d.ai_by_feature.map((f) => (
                <tr key={f.feature} className="border-t border-line">
                  <td className="p-2">{FEATURE_LABEL[f.feature] ?? f.feature}</td>
                  <td className="p-2">{formatNumber(f.calls)}</td>
                  <td className="p-2">{formatNumber(f.errors)}</td>
                  <td className="p-2 text-right">{usd(f.cost_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
