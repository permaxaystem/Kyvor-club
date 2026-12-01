import { useState } from 'react'
import { Badge, DataTable, ErrorState, PageHeader, SectionSpinner, Select } from '@/components/ui'
import { Tabs } from '@/components/admin/Tabs'
import { useAsync } from '@/hooks/useAsync'
import { listPayments, listWebhookEvents } from '@/services/admin'
import { PAYMENT_STATUS_LABEL } from '@/services/billing'
import { formatCurrencyBRL, formatDate } from '@/utils/format'

const dt = (s: string) => formatDate(s, { dateStyle: 'short', timeStyle: 'short' })

export default function AdminPaymentsPage() {
  const [tab, setTab] = useState<'payments' | 'webhooks'>('payments')
  const [status, setStatus] = useState('')
  const payments = useAsync(() => listPayments(status || undefined), [status])
  const events = useAsync(listWebhookEvents, [])
  return (
    <div className="space-y-4">
      <PageHeader title="Pagamentos" description="Transações confirmadas diretamente no provedor (Mercado Pago ou Kiwify) e eventos de webhook recebidos." />
      <Tabs label="Seções" value={tab} onChange={setTab} tabs={[{ value: 'payments', label: 'Pagamentos' }, { value: 'webhooks', label: 'Webhooks' }]} />
      {tab === 'payments' ? (
        <>
          <div className="max-w-xs">
            <Select id="pay-status" aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Todos os status" options={Object.entries(PAYMENT_STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
          </div>
          {payments.loading && !payments.data ? <SectionSpinner /> : payments.error ? <ErrorState onRetry={payments.reload} /> : (
            <DataTable
              caption="Pagamentos"
              rows={payments.data ?? []}
              rowKey={(p) => p.id}
              empty={<p className="text-sm text-ash">Nenhum pagamento.</p>}
              columns={[
                { key: 'date', header: 'Data', cell: (p) => dt(p.paid_at ?? p.created_at) },
                { key: 'id', header: 'ID no provedor', cell: (p) => <span className="font-mono text-xs">{p.provider_payment_id}</span> },
                { key: 'amount', header: 'Valor', cell: (p) => formatCurrencyBRL(p.amount_cents) },
                { key: 'status', header: 'Status', cell: (p) => <Badge tone={['approved', 'authorized'].includes(p.status) ? 'lime' : ['rejected', 'charged_back'].includes(p.status) ? 'danger' : 'neutral'}>{PAYMENT_STATUS_LABEL[p.status]}</Badge> },
                { key: 'detail', header: 'Detalhe', cell: (p) => <span className="text-xs text-ash">{p.status_detail ?? '—'}</span> },
                { key: 'method', header: 'Método', cell: (p) => p.method ?? '—' },
              ]}
            />
          )}
        </>
      ) : events.loading && !events.data ? (
        <SectionSpinner />
      ) : events.error ? (
        <ErrorState onRetry={events.reload} />
      ) : (
        <DataTable
          caption="Webhooks"
          rows={events.data ?? []}
          rowKey={(e) => e.id}
          empty={<p className="text-sm text-ash">Nenhum evento recebido ainda.</p>}
          columns={[
            { key: 'date', header: 'Recebido', cell: (e) => dt(e.received_at) },
            { key: 'topic', header: 'Tópico', cell: (e) => e.topic ?? '—' },
            { key: 'res', header: 'Recurso', cell: (e) => <span className="font-mono text-xs">{e.resource_id ?? '—'}</span> },
            { key: 'status', header: 'Status', cell: (e) => <Badge tone={e.status === 'processed' ? 'lime' : e.status === 'failed' ? 'danger' : 'neutral'}>{e.status}</Badge> },
            { key: 'err', header: 'Erro', cell: (e) => <span className="text-xs text-ash">{e.error ?? '—'}</span> },
          ]}
        />
      )}
    </div>
  )
}
