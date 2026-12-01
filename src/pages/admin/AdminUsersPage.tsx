import { useEffect, useState } from 'react'
import { Gift, Search, ShieldBan, ShieldCheck, UserCog, UserPlus, XCircle } from 'lucide-react'
import { Badge, Button, DataTable, ErrorState, Input, Modal, PageHeader, SectionSpinner } from '@/components/ui'
import { errorMessage } from '@/components/nutrition/totals'
import { CourtesyInviteModal } from '@/components/admin/CourtesyInviteModal'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { revokeCourtesy, searchUsers, setUserAccess, type AdminUserRow } from '@/services/admin'
import { SUBSCRIPTION_STATUS_LABEL } from '@/services/billing'
import { formatDate } from '@/utils/format'

const PAGE = 25

export default function AdminUsersPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
  const [confirm, setConfirm] = useState<{ user: AdminUserRow; role: AdminUserRow['role']; status: AdminUserRow['status']; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState<{ email?: string | null; fullName?: string | null } | null>(null)
  const [revoke, setRevoke] = useState<AdminUserRow | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => (setTerm(q), setPage(0)), 300)
    return () => window.clearTimeout(t)
  }, [q])

  const users = useAsync(() => searchUsers(term, PAGE, page * PAGE), [term, page])
  const total = Number(users.data?.[0]?.total ?? 0)

  const apply = async () => {
    if (!confirm) return
    setBusy(true)
    try {
      await setUserAccess(confirm.user.id, confirm.role, confirm.status)
      toast.success('Acesso atualizado', 'A alteração foi registrada na auditoria.')
      setConfirm(null)
      await users.reload()
    } catch (err) {
      toast.error('Não foi possível atualizar', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const applyRevoke = async () => {
    if (!revoke) return
    setBusy(true)
    try {
      await revokeCourtesy(revoke.id)
      toast.success('Cortesia revogada', 'O acesso foi encerrado e a alteração ficou na auditoria.')
      setRevoke(null)
      await users.reload()
    } catch (err) {
      toast.error('Não foi possível revogar', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Usuários"
        description="Busque contas, veja o status da assinatura e gerencie acessos. Dados de saúde não são exibidos aqui."
        actions={<Button leftIcon={<UserPlus size={16} />} onClick={() => setInvite({})}>Convidar usuário</Button>}
      />
      <div className="max-w-md">
        <Input id="user-search" aria-label="Buscar usuários" placeholder="Nome ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} hint={<span className="inline-flex items-center gap-1"><Search size={12} /> {total} resultado(s)</span>} />
      </div>
      {users.loading && !users.data ? (
        <SectionSpinner />
      ) : users.error ? (
        <ErrorState onRetry={users.reload} />
      ) : (
        <DataTable
          caption="Usuários"
          rows={users.data ?? []}
          rowKey={(u) => u.id}
          empty={<p className="text-sm text-ash">Nenhum usuário encontrado.</p>}
          columns={[
            { key: 'name', header: 'Usuário', cell: (u) => (<div><p className="font-medium">{u.full_name ?? '—'}</p><p className="text-xs text-ash">{u.email}</p></div>) },
            { key: 'created', header: 'Cadastro', cell: (u) => formatDate(u.created_at) },
            {
              key: 'sub',
              header: 'Assinatura',
              cell: (u) => (
                <div className="flex flex-col items-start gap-1">
                  {u.subscription_status ? <Badge tone={['active', 'trialing'].includes(u.subscription_status) ? 'lime' : 'neutral'}>{SUBSCRIPTION_STATUS_LABEL[u.subscription_status]}{u.plan_name ? ` · ${u.plan_name}` : ''}</Badge> : <span className="text-ash">—</span>}
                  {u.courtesy_active && <span className="text-xs text-ash">Cortesia {u.courtesy_until ? `até ${formatDate(u.courtesy_until)}` : 'sem prazo'}</span>}
                </div>
              ),
            },
            { key: 'ai', header: 'IA (30d)', cell: (u) => `US$ ${Number(u.ai_cost_30d_usd).toFixed(2)}` },
            { key: 'access', header: 'Acesso', cell: (u) => (<div className="flex gap-1">{u.role === 'admin' && <Badge tone="info">Admin</Badge>}{u.status === 'blocked' ? <Badge tone="danger">Bloqueado</Badge> : <Badge>Ativo</Badge>}</div>) },
            {
              key: 'actions',
              header: <span className="sr-only">Ações</span>,
              cell: (u) =>
                u.id === profile?.id ? (
                  <span className="text-xs text-ash">Você</span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {u.courtesy_active ? (
                      <Button size="sm" variant="ghost" leftIcon={<XCircle size={14} />} onClick={() => setRevoke(u)}>
                        Revogar cortesia
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" leftIcon={<Gift size={14} />} onClick={() => setInvite({ email: u.email, fullName: u.full_name })}>
                        Liberar cortesia
                      </Button>
                    )}
                    <Button size="sm" variant={u.status === 'blocked' ? 'secondary' : 'danger'} leftIcon={u.status === 'blocked' ? <ShieldCheck size={14} /> : <ShieldBan size={14} />} onClick={() => setConfirm({ user: u, role: u.role, status: u.status === 'blocked' ? 'active' : 'blocked', label: u.status === 'blocked' ? 'Desbloquear' : 'Bloquear' })}>
                      {u.status === 'blocked' ? 'Desbloquear' : 'Bloquear'}
                    </Button>
                    <Button size="sm" variant="ghost" leftIcon={<UserCog size={14} />} onClick={() => setConfirm({ user: u, role: u.role === 'admin' ? 'member' : 'admin', status: u.status, label: u.role === 'admin' ? 'Remover admin' : 'Tornar admin' })}>
                      {u.role === 'admin' ? 'Remover admin' : 'Tornar admin'}
                    </Button>
                  </div>
                ),
            },
          ]}
        />
      )}
      {total > PAGE && (
        <div className="flex items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
          <span className="text-ash">Página {page + 1} de {Math.ceil(total / PAGE)}</span>
          <Button size="sm" variant="outline" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(page + 1)}>Próxima</Button>
        </div>
      )}
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm ? `${confirm.label}: ${confirm.user.full_name ?? confirm.user.email}` : ''} footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Cancelar</Button><Button variant={confirm?.status === 'blocked' ? 'danger' : 'primary'} loading={busy} onClick={apply}>Confirmar</Button></>}>
        <p className="text-sm text-ash">
          {confirm?.status === 'blocked' && confirm.user.status !== 'blocked' ? 'O usuário perde o acesso imediatamente, inclusive aos recursos de IA. A assinatura no Mercado Pago não é cancelada automaticamente.' : 'A alteração vale imediatamente e fica registrada na auditoria.'}
        </p>
      </Modal>
      <Modal open={!!revoke} onClose={() => setRevoke(null)} title={revoke ? `Revogar cortesia: ${revoke.full_name ?? revoke.email}` : ''} footer={<><Button variant="ghost" onClick={() => setRevoke(null)}>Cancelar</Button><Button variant="danger" loading={busy} onClick={applyRevoke}>Revogar</Button></>}>
        <p className="text-sm text-ash">O acesso liberado sem cobrança termina agora. A conta continua existindo e a pessoa pode assinar um plano pago quando quiser.</p>
      </Modal>
      {invite && <CourtesyInviteModal initial={invite} onClose={() => setInvite(null)} onDone={() => void users.reload()} />}
    </div>
  )
}
