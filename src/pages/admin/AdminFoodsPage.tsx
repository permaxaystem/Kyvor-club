import { useEffect, useState } from 'react'
import { Database, Pencil, Plus } from 'lucide-react'
import { Badge, Button, Card, CardHeader, DataTable, ErrorState, Input, PageHeader, SectionSpinner } from '@/components/ui'
import { EntityFormModal, type FieldDef } from '@/components/admin/EntityFormModal'
import { errorMessage } from '@/components/nutrition/totals'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { FOOD_DB_CATEGORIES } from '@/lib/labels'
import { countFoods, listFoodsAdmin, saveFood } from '@/services/admin'
import type { FoodRow } from '@/types/domain'
import { formatNumber } from '@/utils/format'

const fields: FieldDef[] = [
  { name: 'name', label: 'Nome', type: 'text', required: true },
  { name: 'category', label: 'Grupo', type: 'select', required: true, options: FOOD_DB_CATEGORIES.map((c) => ({ value: c, label: c })) },
  { name: 'source', label: 'Fonte dos dados', type: 'select', required: true, options: [{ value: 'TBCA', label: 'TBCA (USP)' }, { value: 'TACO', label: 'TACO (Unicamp)' }, { value: 'USDA', label: 'USDA FoodData Central' }, { value: 'label', label: 'Rótulo do fabricante' }], hint: 'Obrigatório: valores sem fonte não são aceitos.' },
  { name: 'source_code', label: 'Código na fonte', type: 'text' },
  { name: 'source_version', label: 'Versão da fonte', type: 'text' },
  { name: 'kcal', label: 'Energia (kcal/100 g)', type: 'number', required: true, min: 0, max: 900 },
  { name: 'protein_g', label: 'Proteína (g/100 g)', type: 'number', required: true, min: 0, max: 100 },
  { name: 'carbs_g', label: 'Carboidratos (g/100 g)', type: 'number', required: true, min: 0, max: 100 },
  { name: 'fat_g', label: 'Gorduras (g/100 g)', type: 'number', required: true, min: 0, max: 100 },
  { name: 'fiber_g', label: 'Fibras (g/100 g)', type: 'number', min: 0, max: 100 },
  { name: 'sodium_mg', label: 'Sódio (mg/100 g)', type: 'number', min: 0, max: 50000 },
  { name: 'household_measure', label: 'Medida caseira', type: 'text', placeholder: 'Ex.: 1 unidade média' },
  { name: 'grams_per_unit', label: 'Gramas por unidade', type: 'number', min: 0.1, max: 5000 },
  { name: 'is_active', label: 'Disponível para cardápios', type: 'checkbox' },
]

export default function AdminFoodsPage() {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [edit, setEdit] = useState<{ food: FoodRow | null } | null>(null)
  useEffect(() => {
    const t = window.setTimeout(() => setTerm(q), 300)
    return () => window.clearTimeout(t)
  }, [q])
  const foods = useAsync(() => listFoodsAdmin(term), [term])
  const total = useAsync(countFoods, [])

  return (
    <div className="space-y-4">
      <PageHeader title="Alimentos" description="Biblioteca nutricional oficial usada pelos cardápios e pela análise de fotos." actions={<Button leftIcon={<Plus size={16} />} onClick={() => setEdit({ food: null })}>Novo alimento</Button>} />
      <Card className="p-4">
        <CardHeader icon={<Database size={16} />} title={`${formatNumber(total.data ?? 0)} alimentos ativos`} subtitle={(total.data ?? 0) < 30 ? 'A geração de cardápios exige ao menos 30 alimentos. Importe a tabela oficial.' : 'Biblioteca pronta para os cardápios.'} />
        <p className="mt-2 text-xs text-ash">
          Importação em lote: baixe a planilha da TBCA ou TACO, exporte para CSV e rode <code className="rounded bg-surface-2 px-1">npm run foods:import -- --file tabela.csv --source TBCA --version 7.2 &gt; foods.sql</code>, depois execute o SQL no Supabase. Detalhes em docs/integrations.md.
        </p>
      </Card>
      <div className="max-w-md">
        <Input id="food-q" aria-label="Buscar alimento" placeholder="Buscar por nome" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {foods.loading && !foods.data ? <SectionSpinner /> : foods.error ? <ErrorState onRetry={foods.reload} /> : (
        <DataTable
          caption="Alimentos"
          rows={foods.data ?? []}
          rowKey={(f) => f.id}
          empty={<p className="text-sm text-ash">Nenhum alimento encontrado.</p>}
          columns={[
            { key: 'name', header: 'Alimento', cell: (f) => (<div><p>{f.name}</p><p className="text-xs text-ash">{f.category}</p></div>) },
            { key: 'macros', header: 'kcal · P · C · G (100 g)', cell: (f) => `${formatNumber(f.kcal)} · ${formatNumber(f.protein_g, 1)} · ${formatNumber(f.carbs_g, 1)} · ${formatNumber(f.fat_g, 1)}` },
            { key: 'src', header: 'Fonte', cell: (f) => <Badge>{f.source}{f.source_code ? ` ${f.source_code}` : ''}</Badge> },
            { key: 'active', header: 'Status', cell: (f) => (f.is_active ? <Badge tone="lime">Ativo</Badge> : <Badge>Inativo</Badge>) },
            { key: 'edit', header: <span className="sr-only">Editar</span>, cell: (f) => <Button size="sm" variant="ghost" leftIcon={<Pencil size={14} />} onClick={() => setEdit({ food: f })}>Editar</Button> },
          ]}
        />
      )}
      {edit && (
        <EntityFormModal
          open
          title={edit.food ? `Editar ${edit.food.name}` : 'Novo alimento'}
          fields={fields}
          initial={(edit.food as unknown as Record<string, unknown>) ?? { is_active: true }}
          onClose={() => setEdit(null)}
          onSubmit={async (v) => {
            try {
              await saveFood({ ...(v as Partial<FoodRow>), reference_amount_g: 100, id: edit.food?.id })
              toast.success('Alimento salvo')
              setEdit(null)
              await Promise.all([foods.reload(), total.reload()])
            } catch (err) {
              toast.error('Não foi possível salvar', errorMessage(err))
            }
          }}
        />
      )}
    </div>
  )
}
