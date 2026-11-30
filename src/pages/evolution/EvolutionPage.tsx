import { useState } from 'react'
import { Camera, ImageOff, Lock, Plus, Ruler, Trash2 } from 'lucide-react'
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorState, Input, Modal, PageHeader, SectionSpinner, Select, StatCard } from '@/components/ui'
import { TrendChart } from '@/components/charts/TrendChart'
import { buildReport } from '@/components/evolution/report'
import { ProgressAiCard } from '@/components/evolution/ProgressAiCard'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { addBodyMetric, deleteBodyMetric, deleteProgressPhoto, getPhotoConsent, givePhotoConsent, listBodyMetrics, listProgressPhotos, revokePhotoConsent, uploadProgressPhoto, type MetricInput } from '@/services/evolution'
import { listHydrationLogs } from '@/services/hydration'
import { listFoodLogs } from '@/services/nutrition'
import { listWorkoutLogs } from '@/services/workouts'
import type { BodyMetricRow, ProgressPhotoRow } from '@/types/domain'
import { addDays, shortDate, todayISO } from '@/utils/dates'
import { formatNumber, formatVolume } from '@/utils/format'

const FIELDS: { key: keyof Omit<MetricInput, 'measured_on' | 'notes'>; label: string; unit: string }[] = [
  { key: 'weight_kg', label: 'Peso', unit: 'kg' },
  { key: 'waist_cm', label: 'Cintura', unit: 'cm' },
  { key: 'abdomen_cm', label: 'Abdômen', unit: 'cm' },
  { key: 'hip_cm', label: 'Quadril', unit: 'cm' },
  { key: 'chest_cm', label: 'Peito', unit: 'cm' },
  { key: 'arm_cm', label: 'Braço', unit: 'cm' },
  { key: 'thigh_cm', label: 'Coxa', unit: 'cm' },
  { key: 'calf_cm', label: 'Panturrilha', unit: 'cm' },
]
const POSES = { front: 'Frente', side: 'Lado', back: 'Costas' } as const
type Photo = ProgressPhotoRow & { url: string | null }

export default function EvolutionPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const today = todayISO()
  const [metricOpen, setMetricOpen] = useState(false)
  const [chartField, setChartField] = useState<(typeof FIELDS)[number]['key']>('weight_kg')
  const [period, setPeriod] = useState<7 | 30>(7)
  const [compare, setCompare] = useState<[string | null, string | null]>([null, null])
  const [uploadOpen, setUploadOpen] = useState(false)
  const [consentChecked, setConsentChecked] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const data = useAsync(async () => {
    const since = addDays(today, -60)
    const [metrics, consent, food, water, workouts] = await Promise.all([
      listBodyMetrics(userId),
      getPhotoConsent(userId),
      listFoodLogs(userId, since, today),
      listHydrationLogs(userId, since, today),
      listWorkoutLogs(userId, since),
    ])
    const photos = consent ? await listProgressPhotos(userId) : []
    return { metrics, consent, photos, food, water, workouts }
  }, [userId, today])

  if (data.loading && !data.data) return <SectionSpinner />
  if (data.error || !data.data) return <ErrorState onRetry={data.reload} />
  const { metrics, consent, photos } = data.data
  const report = buildReport(period, today, data.data)
  const field = FIELDS.find((f) => f.key === chartField)!
  const series = metrics.filter((m) => m[chartField] != null).map((m) => ({ label: shortDate(m.measured_on), value: Number(m[chartField]) }))
  const latest = [...metrics].reverse().find((m) => m.weight_kg != null)

  const run = async (key: string, fn: () => Promise<void>, ok: string) => {
    setBusy(key)
    try {
      await fn()
      toast.success(ok)
      await data.reload()
      return true
    } catch (err) {
      toast.error('Não foi possível concluir', errorMessage(err))
      return false
    } finally {
      setBusy(null)
    }
  }

  const photoDates = [...new Set(photos.map((p) => p.taken_on))]
  const [cmpA, cmpB] = [compare[0] ?? photoDates.at(-1) ?? null, compare[1] ?? photoDates[0] ?? null]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evolução"
        description="Peso, medidas, fotos privadas e relatórios do seu progresso."
        actions={
          <Button leftIcon={<Plus size={16} />} onClick={() => setMetricOpen(true)}>
            Registrar medidas
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Peso atual" value={latest?.weight_kg != null ? `${formatNumber(latest.weight_kg, 1)} kg` : '—'} hint={latest ? `em ${shortDate(latest.measured_on)}` : 'sem registro'} />
        <StatCard label={`Variação ${period} dias`} value={report.weightDelta != null ? `${report.weightDelta > 0 ? '+' : ''}${formatNumber(report.weightDelta, 1)} kg` : '—'} />
        <StatCard label="Cintura" value={report.waistDelta != null ? `${report.waistDelta > 0 ? '+' : ''}${formatNumber(report.waistDelta, 1)} cm` : '—'} hint={`no período`} />
        <StatCard label="Treinos" value={formatNumber(report.workouts)} hint={`em ${period} dias`} />
      </div>

      <Card className="p-4">
        <CardHeader
          title="Gráfico"
          action={<Select id="chart-field" aria-label="Medida" value={chartField} onChange={(e) => setChartField(e.target.value as typeof chartField)} options={FIELDS.map((f) => ({ value: f.key, label: f.label }))} />}
        />
        {series.length > 1 ? <TrendChart data={series} unit={field.unit} /> : <p className="mt-3 text-sm text-ash">Registre ao menos duas medições de {field.label.toLowerCase()} para ver a tendência.</p>}
      </Card>

      <Card className="p-4">
        <CardHeader
          title={period === 7 ? 'Relatório semanal' : 'Relatório mensal'}
          subtitle={`${shortDate(report.from)} a ${shortDate(report.to)} · baseado apenas nos seus registros`}
          action={
            <div className="flex gap-1 rounded-xl bg-surface-2 p-1 text-xs">
              {([7, 30] as const).map((p) => (
                <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} className={cn('rounded-lg px-3 py-1.5 font-medium', period === p ? 'bg-lime text-graphite' : 'text-ash')}>
                  {p === 7 ? 'Semana' : 'Mês'}
                </button>
              ))}
            </div>
          }
        />
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><dt className="text-ash">Peso</dt><dd className="font-semibold">{report.weightStart != null ? `${formatNumber(report.weightStart, 1)} → ${formatNumber(report.weightEnd ?? report.weightStart, 1)} kg` : '—'}</dd></div>
          <div><dt className="text-ash">Média calórica</dt><dd className="font-semibold">{report.avgKcal != null ? `${formatNumber(report.avgKcal)} kcal` : '—'}</dd><dd className="text-xs text-ash">{report.loggedDays} dia(s) registrados</dd></div>
          <div><dt className="text-ash">Água média</dt><dd className="font-semibold">{report.avgWaterMl != null ? formatVolume(report.avgWaterMl) : '—'}</dd></div>
          <div><dt className="text-ash">Dias de treino</dt><dd className="font-semibold">{report.workouts}</dd></div>
        </dl>
      </Card>

      <ProgressAiCard period={period} />

      <Card className="p-4">
        <CardHeader icon={<Lock size={16} />} title="Fotos de progresso" subtitle="Privadas: só você acessa, por links temporários." action={consent ? <Button size="sm" leftIcon={<Camera size={16} />} onClick={() => setUploadOpen(true)}>Adicionar foto</Button> : undefined} />
        {!consent ? (
          <div className="mt-3 space-y-3 text-sm text-ash">
            <p>As fotos são armazenadas em área privada e criptografada em trânsito. Elas não são analisadas para estimar percentual de gordura e você pode excluí-las a qualquer momento.</p>
            <Checkbox id="photo-consent" label="Autorizo o armazenamento das minhas fotos de progresso para meu acompanhamento pessoal." checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} />
            <Button size="sm" disabled={!consentChecked} loading={busy === 'consent'} onClick={() => run('consent', () => givePhotoConsent(userId), 'Consentimento registrado')}>
              Ativar fotos de progresso
            </Button>
          </div>
        ) : photos.length === 0 ? (
          <EmptyState icon={<ImageOff />} title="Nenhuma foto ainda" description="Tire fotos com a mesma luz, roupa e posição para comparar ao longo do tempo." />
        ) : (
          <div className="mt-3 space-y-4">
            {photoDates.length > 1 && (
              <div>
                <p className="mb-2 text-sm font-medium">Comparar</p>
                <div className="mb-2 grid grid-cols-2 gap-2">
                  {[0, 1].map((i) => (
                    <Select key={i} id={`cmp-${i}`} aria-label={i === 0 ? 'Data inicial' : 'Data final'} value={(i === 0 ? cmpA : cmpB) ?? ''} onChange={(e) => setCompare((c) => (i === 0 ? [e.target.value, c[1]] : [c[0], e.target.value]))} options={photoDates.map((d) => ({ value: d, label: shortDate(d) }))} />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[cmpA, cmpB].map((d, i) => {
                    const ph = photos.find((p) => p.taken_on === d && p.pose === 'front') ?? photos.find((p) => p.taken_on === d)
                    return <PhotoTile key={i} photo={ph} />
                  })}
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {photos.map((p) => (
                <div key={p.id} className="group relative">
                  <PhotoTile photo={p} />
                  <button type="button" aria-label="Excluir foto" onClick={() => run(p.id, () => deleteProgressPhoto(p), 'Foto excluída')} className="absolute right-1 top-1 rounded-lg bg-black/60 p-1.5 text-white opacity-80 hover:opacity-100">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                run('revoke', async () => {
                  for (const p of photos) await deleteProgressPhoto(p)
                  await revokePhotoConsent(userId)
                }, 'Fotos excluídas e consentimento revogado')
              }
              loading={busy === 'revoke'}
            >
              Revogar consentimento e excluir todas as fotos
            </Button>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <CardHeader icon={<Ruler size={16} />} title="Histórico de medidas" />
        {metrics.length === 0 ? (
          <p className="mt-3 text-sm text-ash">Nenhuma medição registrada.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-ash">
                <tr>
                  <th className="p-2">Data</th>
                  {FIELDS.map((f) => (
                    <th key={f.key} className="p-2">{f.label}</th>
                  ))}
                  <th className="p-2"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {[...metrics].reverse().map((m: BodyMetricRow) => (
                  <tr key={m.id} className="border-t border-line">
                    <td className="p-2 font-medium">{shortDate(m.measured_on)}</td>
                    {FIELDS.map((f) => (
                      <td key={f.key} className="p-2 text-ash">{m[f.key] != null ? formatNumber(Number(m[f.key]), 1) : '—'}</td>
                    ))}
                    <td className="p-2 text-right">
                      <Button variant="ghost" size="icon" aria-label={`Excluir medição de ${shortDate(m.measured_on)}`} onClick={() => run(m.id, () => deleteBodyMetric(m.id), 'Medição excluída')}>
                        <Trash2 size={14} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <MetricModal open={metricOpen} onClose={() => setMetricOpen(false)} today={today} busy={busy === 'metric'} onSave={async (input) => {
        if (await run('metric', () => addBodyMetric(userId, input), 'Medidas registradas')) setMetricOpen(false)
      }} />

      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} today={today} busy={busy === 'upload'} onUpload={async (file, pose, date) => {
        if (await run('upload', () => uploadProgressPhoto(userId, file, pose, date), 'Foto salva')) setUploadOpen(false)
      }} />
    </div>
  )
}

function PhotoTile({ photo }: { photo?: Photo }) {
  if (!photo?.url) return <div className="flex aspect-[3/4] items-center justify-center rounded-xl bg-surface-2 text-xs text-ash">Sem foto</div>
  return (
    <figure className="overflow-hidden rounded-xl bg-surface-2">
      <img src={photo.url} alt={`Foto ${POSES[photo.pose].toLowerCase()} em ${shortDate(photo.taken_on)}`} className="aspect-[3/4] w-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
      <figcaption className="flex items-center justify-between px-2 py-1 text-[11px] text-ash">
        <span>{shortDate(photo.taken_on)}</span>
        <Badge>{POSES[photo.pose]}</Badge>
      </figcaption>
    </figure>
  )
}

function MetricModal({ open, onClose, today, busy, onSave }: { open: boolean; onClose: () => void; today: string; busy: boolean; onSave: (input: MetricInput) => Promise<void> }) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [date, setDate] = useState(today)
  const parsed = Object.fromEntries(FIELDS.map((f) => [f.key, values[f.key]?.trim() ? Number(values[f.key]!.replace(',', '.')) : null])) as Record<string, number | null>
  const invalid = Object.values(parsed).some((v) => v != null && (!Number.isFinite(v) || v <= 0))
  const empty = Object.values(parsed).every((v) => v == null)
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar medidas"
      footer={
        <Button loading={busy} disabled={invalid || empty || date > today} onClick={() => onSave({ measured_on: date, ...parsed }).then(() => setValues({}))}>
          Salvar
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Input id="m-date" type="date" label="Data" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="col-span-2" />
        {FIELDS.map((f) => (
          <Input key={f.key} id={`m-${f.key}`} label={`${f.label} (${f.unit})`} inputMode="decimal" value={values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
        ))}
      </div>
      <p className="mt-3 text-xs text-ash">Meça sempre no mesmo horário, de preferência pela manhã e em jejum. Preencha apenas o que mediu.</p>
    </Modal>
  )
}

function UploadModal({ open, onClose, today, busy, onUpload }: { open: boolean; onClose: () => void; today: string; busy: boolean; onUpload: (file: File, pose: ProgressPhotoRow['pose'], date: string) => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null)
  const [pose, setPose] = useState<ProgressPhotoRow['pose']>('front')
  const [date, setDate] = useState(today)
  return (
    <Modal open={open} onClose={onClose} title="Adicionar foto de progresso" footer={<Button loading={busy} disabled={!file} onClick={() => file && onUpload(file, pose, date)}>Enviar</Button>}>
      <div className="space-y-3">
        <Input id="ph-file" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" label="Imagem (até 8 MB)" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Select id="ph-pose" label="Posição" value={pose} onChange={(e) => setPose(e.target.value as ProgressPhotoRow['pose'])} options={Object.entries(POSES).map(([value, label]) => ({ value, label }))} />
        <Input id="ph-date" type="date" label="Data" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      </div>
    </Modal>
  )
}
