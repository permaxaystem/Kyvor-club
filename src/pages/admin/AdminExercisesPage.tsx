import { useMemo, useState } from 'react'
import { Pencil, Plus, Video } from 'lucide-react'
import { Badge, Button, DataTable, ErrorState, PageHeader, SectionSpinner, Select } from '@/components/ui'
import { EntityFormModal, type FieldDef } from '@/components/admin/EntityFormModal'
import { errorMessage } from '@/components/nutrition/totals'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { EQUIPMENT_OPTIONS, experienceLabels, locationLabels, muscleLabels } from '@/lib/labels'
import { listExercisesAdmin, listVideos, saveExercise } from '@/services/admin'
import type { ExerciseRow } from '@/types/domain'

const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }))

export default function AdminExercisesPage() {
  const toast = useToast()
  const [group, setGroup] = useState('')
  const [edit, setEdit] = useState<{ ex: ExerciseRow | null } | null>(null)
  const exercises = useAsync(listExercisesAdmin, [])
  const videos = useAsync(listVideos, [])
  const rows = useMemo(() => (exercises.data ?? []).filter((e) => !group || e.muscle_group === group), [exercises.data, group])

  const fields: FieldDef[] = [
    { name: 'name', label: 'Nome', type: 'text', required: true },
    { name: 'muscle_group', label: 'Grupo muscular principal', type: 'select', required: true, options: opts(muscleLabels) },
    { name: 'secondary_muscles', label: 'Músculos secundários', type: 'multiselect', options: opts(muscleLabels) },
    { name: 'equipment', label: 'Equipamentos necessários (vazio = peso corporal)', type: 'multiselect', options: EQUIPMENT_OPTIONS.filter((e) => !e.startsWith('Nenhum')).map((e) => ({ value: e, label: e })) },
    { name: 'locations', label: 'Locais', type: 'multiselect', required: true, options: opts(locationLabels) },
    { name: 'difficulty', label: 'Nível', type: 'select', required: true, options: opts(experienceLabels) },
    { name: 'description', label: 'Descrição', type: 'textarea' },
    { name: 'instructions', label: 'Instruções de execução', type: 'textarea' },
    { name: 'video_id', label: 'Vídeo demonstrativo', type: 'select', options: (videos.data ?? []).map((v) => ({ value: v.id, label: v.title })) },
    { name: 'is_active', label: 'Disponível para fichas', type: 'checkbox' },
  ]

  return (
    <div className="space-y-4">
      <PageHeader title="Exercícios" description="Biblioteca usada pela IA para montar as fichas (ela só escolhe exercícios daqui)." actions={<Button leftIcon={<Plus size={16} />} onClick={() => setEdit({ ex: null })}>Novo exercício</Button>} />
      <div className="max-w-xs">
        <Select id="ex-group" aria-label="Filtrar por grupo" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="Todos os grupos" options={opts(muscleLabels)} />
      </div>
      {exercises.loading && !exercises.data ? <SectionSpinner /> : exercises.error ? <ErrorState onRetry={exercises.reload} /> : (
        <DataTable
          caption="Exercícios"
          rows={rows}
          rowKey={(e) => e.id}
          empty={<p className="text-sm text-ash">Nenhum exercício.</p>}
          columns={[
            { key: 'name', header: 'Exercício', cell: (e) => (<div><p>{e.name}</p><p className="text-xs text-ash">{muscleLabels[e.muscle_group]}{e.secondary_muscles.length ? ` + ${e.secondary_muscles.map((m) => muscleLabels[m]).join(', ')}` : ''}</p></div>) },
            { key: 'eq', header: 'Equipamentos', cell: (e) => <span className="text-xs text-ash">{e.equipment.join(', ') || 'peso corporal'}</span> },
            { key: 'loc', header: 'Locais', cell: (e) => e.locations.map((l) => locationLabels[l]).join(', ') },
            { key: 'lvl', header: 'Nível', cell: (e) => experienceLabels[e.difficulty] },
            { key: 'video', header: 'Vídeo', cell: (e) => (e.video_id ? <Badge tone="lime"><Video size={12} /> sim</Badge> : <span className="text-ash">—</span>) },
            { key: 'active', header: 'Status', cell: (e) => (e.is_active ? <Badge tone="lime">Ativo</Badge> : <Badge>Inativo</Badge>) },
            { key: 'edit', header: <span className="sr-only">Editar</span>, cell: (e) => <Button size="sm" variant="ghost" leftIcon={<Pencil size={14} />} onClick={() => setEdit({ ex: e })}>Editar</Button> },
          ]}
        />
      )}
      {edit && (
        <EntityFormModal
          open
          title={edit.ex ? `Editar ${edit.ex.name}` : 'Novo exercício'}
          fields={fields}
          initial={(edit.ex as unknown as Record<string, unknown>) ?? { is_active: true, locations: ['gym'], difficulty: 'beginner', secondary_muscles: [], equipment: [] }}
          onClose={() => setEdit(null)}
          onSubmit={async (v) => {
            try {
              await saveExercise({ ...(v as Partial<ExerciseRow>), id: edit.ex?.id })
              toast.success('Exercício salvo')
              setEdit(null)
              await exercises.reload()
            } catch (err) {
              toast.error('Não foi possível salvar', errorMessage(err))
            }
          }}
        />
      )}
    </div>
  )
}
