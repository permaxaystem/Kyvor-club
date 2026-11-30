import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge, Button, Card, CardHeader, DataTable, ErrorState, Input, PageHeader, SectionSpinner, Select } from '@/components/ui'
import { EntityFormModal, type FieldDef } from '@/components/admin/EntityFormModal'
import { Tabs } from '@/components/admin/Tabs'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { deleteMaterial, listAuditLogs, listMaterials, listSettings, saveMaterial, saveSetting, type MaterialRow } from '@/services/admin'
import { formatDate } from '@/utils/format'

const materialFields: FieldDef[] = [
  { name: 'title', label: 'Título', type: 'text', required: true },
  { name: 'category', label: 'Categoria', type: 'select', required: true, options: ['Alimentação', 'Treino', 'Hidratação', 'Sono e recuperação', 'Hábitos', 'Uso do app'].map((c) => ({ value: c, label: c })) },
  { name: 'body', label: 'Conteúdo', type: 'textarea', required: true },
  { name: 'is_published', label: 'Publicado para os assinantes', type: 'checkbox' },
]

export default function AdminSettingsPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const [tab, setTab] = useState<'general' | 'materials' | 'audit'>('general')
  const settings = useAsync(listSettings, [])
  const materials = useAsync(listMaterials, [])
  const [entity, setEntity] = useState('')
  const audit = useAsync(() => listAuditLogs(entity || undefined), [entity])
  const [edit, setEdit] = useState<{ m: MaterialRow | null } | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})

  const general = (settings.data ?? []).filter((s) => !s.key.startsWith('ai.'))

  return (
    <div className="space-y-4">
      <PageHeader title="Configurações" description="Parâmetros gerais, materiais educativos e trilha de auditoria." />
      <Tabs label="Seções" value={tab} onChange={setTab} tabs={[{ value: 'general', label: 'Gerais' }, { value: 'materials', label: 'Materiais educativos' }, { value: 'audit', label: 'Auditoria' }]} />

      {tab === 'general' && (settings.loading && !settings.data ? <SectionSpinner /> : settings.error ? <ErrorState onRetry={settings.reload} /> : (
        <Card className="p-4">
          <CardHeader title="Parâmetros" subtitle="Valores em JSON (texto entre aspas, números sem aspas)." />
          <div className="mt-3 space-y-3">
            {general.map((s) => {
              const current = values[s.key] ?? JSON.stringify(s.value)
              return (
                <div key={s.key} className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
                  <Input id={`s-${s.key}`} label={s.key} hint={s.description ?? undefined} value={current} onChange={(e) => setValues({ ...values, [s.key]: e.target.value })} className="font-mono text-sm" />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={values[s.key] == null}
                    onClick={async () => {
                      try {
                        await saveSetting(s.key, JSON.parse(current), profile!.id)
                        toast.success('Configuração salva')
                        setValues(({ [s.key]: _drop, ...rest }) => rest)
                        await settings.reload()
                      } catch (err) {
                        toast.error('Não foi possível salvar', err instanceof SyntaxError ? 'JSON inválido.' : errorMessage(err))
                      }
                    }}
                  >
                    Salvar
                  </Button>
                </div>
              )
            })}
          </div>
        </Card>
      ))}

      {tab === 'materials' && (
        <>
          <Button leftIcon={<Plus size={16} />} onClick={() => setEdit({ m: null })}>Novo material</Button>
          {materials.loading && !materials.data ? <SectionSpinner /> : materials.error ? <ErrorState onRetry={materials.reload} /> : (
            <DataTable
              caption="Materiais"
              rows={materials.data ?? []}
              rowKey={(m) => m.id}
              empty={<p className="text-sm text-ash">Nenhum material.</p>}
              columns={[
                { key: 'title', header: 'Título', cell: (m) => m.title },
                { key: 'cat', header: 'Categoria', cell: (m) => m.category },
                { key: 'pub', header: 'Status', cell: (m) => (m.is_published ? <Badge tone="lime">Publicado</Badge> : <Badge>Rascunho</Badge>) },
                { key: 'date', header: 'Criado', cell: (m) => formatDate(m.created_at) },
                {
                  key: 'actions',
                  header: <span className="sr-only">Ações</span>,
                  cell: (m) => (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" leftIcon={<Pencil size={14} />} onClick={() => setEdit({ m })}>Editar</Button>
                      <Button size="icon" variant="ghost" aria-label={`Excluir ${m.title}`} onClick={async () => { try { await deleteMaterial(m.id); toast.success('Material excluído'); await materials.reload() } catch (err) { toast.error('Não foi possível excluir', errorMessage(err)) } }}><Trash2 size={14} /></Button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </>
      )}

      {tab === 'audit' && (
        <>
          <div className="max-w-xs">
            <Select id="audit-entity" aria-label="Filtrar por entidade" value={entity} onChange={(e) => setEntity(e.target.value)} placeholder="Todas as entidades" options={['profiles', 'subscriptions', 'subscription_plans', 'coupons', 'food_database', 'exercises', 'exercise_videos', 'admin_settings', 'educational_materials', 'auth.users'].map((v) => ({ value: v, label: v }))} />
          </div>
          {audit.loading && !audit.data ? <SectionSpinner /> : audit.error ? <ErrorState onRetry={audit.reload} /> : (
            <DataTable
              caption="Auditoria"
              rows={audit.data ?? []}
              rowKey={(a) => String(a.id)}
              empty={<p className="text-sm text-ash">Nenhum registro.</p>}
              columns={[
                { key: 'when', header: 'Quando', cell: (a) => formatDate(a.created_at, { dateStyle: 'short', timeStyle: 'short' }) },
                { key: 'action', header: 'Ação', cell: (a) => a.action },
                { key: 'entity', header: 'Entidade', cell: (a) => <span className="text-xs">{a.entity}{a.entity_id ? ` · ${a.entity_id.slice(0, 8)}` : ''}</span> },
                { key: 'actor', header: 'Autor', cell: (a) => <span className="font-mono text-xs">{a.actor_id ? a.actor_id.slice(0, 8) : 'sistema'}</span> },
                { key: 'meta', header: 'Detalhes', cell: (a) => <code className="block max-w-xs truncate text-[11px] text-ash">{JSON.stringify(a.metadata)}</code> },
              ]}
            />
          )}
        </>
      )}

      {edit && (
        <EntityFormModal
          open
          title={edit.m ? `Editar ${edit.m.title}` : 'Novo material'}
          fields={materialFields}
          initial={(edit.m as unknown as Record<string, unknown>) ?? { is_published: false }}
          onClose={() => setEdit(null)}
          onSubmit={async (v) => {
            try {
              await saveMaterial({ ...(v as Partial<MaterialRow>), id: edit.m?.id })
              toast.success('Material salvo')
              setEdit(null)
              await materials.reload()
            } catch (err) {
              toast.error('Não foi possível salvar', errorMessage(err))
            }
          }}
        />
      )}
    </div>
  )
}
