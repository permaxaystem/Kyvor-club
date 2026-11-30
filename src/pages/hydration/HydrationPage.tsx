import { useState } from 'react'
import { Bell, Droplets, Trash2 } from 'lucide-react'
import { Button, Card, CardHeader, Checkbox, ErrorState, Input, Modal, PageHeader, SectionSpinner } from '@/components/ui'
import { WaterCup } from '@/components/hydration/WaterCup'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { requireSupabase } from '@/lib/supabase'
import { QUICK_AMOUNTS, addWater, deleteHydrationLog, getHydrationSettings, listHydrationLogs, saveHydrationSettings, totalByDay } from '@/services/hydration'
import { autoCompleteSystemTask } from '@/services/routine'
import { addDays, lastNDays, shortDate, todayISO } from '@/utils/dates'
import { formatVolume } from '@/utils/format'
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const sourceLabel = { default: 'padrão', calculated: 'calculada pelo seu peso (35 ml/kg)', custom: 'definida por você', professional: 'definida por profissional' } as const

export default function HydrationPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const today = todayISO()
  const [customOpen, setCustomOpen] = useState(false)
  const [custom, setCustom] = useState('')
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalDraft, setGoalDraft] = useState('')
  const [goalProfessional, setGoalProfessional] = useState(false)
  const [busy, setBusy] = useState<number | 'custom' | 'goal' | 'rem' | null>(null)

  const data = useAsync(async () => {
    const [settings, logs, restriction] = await Promise.all([
      getHydrationSettings(userId),
      listHydrationLogs(userId, addDays(today, -6), today),
      requireSupabase().from('health_profiles').select('hydration_restriction').eq('user_id', userId).maybeSingle(),
    ])
    return { settings, logs, restricted: !!(restriction.data as { hydration_restriction?: boolean } | null)?.hydration_restriction }
  }, [userId, today])

  if (data.loading && !data.data) return <SectionSpinner />
  if (data.error || !data.data) return <ErrorState onRetry={data.reload} />
  const { settings, logs, restricted } = data.data
  const totals = totalByDay(logs)
  const consumed = totals.get(today) ?? 0
  const todayLogs = logs.filter((l) => l.log_date === today).reverse()
  const chart = lastNDays(7, today).map((d) => ({ label: shortDate(d), value: totals.get(d) ?? 0 }))

  const add = async (amount: number, key: number | 'custom') => {
    setBusy(key)
    try {
      await addWater(userId, amount, today)
      if (consumed < settings.daily_goal_ml && consumed + amount >= settings.daily_goal_ml) {
        toast.success('Meta de água atingida!', 'Excelente constância.')
        await autoCompleteSystemTask(userId, 'water', today)
      } else toast.success(`+${formatVolume(amount)}`)
      await data.reload()
      return true
    } catch (err) {
      toast.error('Não foi possível registrar', errorMessage(err))
      return false
    } finally {
      setBusy(null)
    }
  }

  const save = async (patch: Parameters<typeof saveHydrationSettings>[1], key: 'goal' | 'rem', ok: string) => {
    setBusy(key)
    try {
      await saveHydrationSettings(userId, patch)
      toast.success(ok)
      await data.reload()
    } catch (err) {
      toast.error('Não foi possível salvar', errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Hidratação" description={`Meta ${sourceLabel[settings.goal_source]}.`} />

      {restricted && (
        <Card className="border-warning/40 p-4 text-sm text-ash">
          <p className="font-semibold text-warning">Restrição hídrica informada</p>
          Você informou orientação médica sobre ingestão de líquidos. Siga a meta definida pelo seu profissional de saúde e registre-a abaixo como “definida por profissional”.
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="flex flex-col items-center gap-5 p-6">
          <WaterCup consumed={consumed} goal={settings.daily_goal_ml} />
          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
            {QUICK_AMOUNTS.map((a) => (
              <Button key={a} variant="secondary" loading={busy === a} onClick={() => add(a, a)} leftIcon={<Droplets size={16} />}>
                {a} ml
              </Button>
            ))}
          </div>
          <div className="flex w-full gap-2">
            <Button variant="outline" className="flex-1" onClick={() => (setCustom(''), setCustomOpen(true))}>
              Outra quantidade
            </Button>
            <Button variant="ghost" className="flex-1" onClick={() => (setGoalDraft(String(settings.daily_goal_ml)), setGoalProfessional(settings.goal_source === 'professional'), setGoalOpen(true))}>
              Ajustar meta
            </Button>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-4">
            <CardHeader title="Últimos 7 dias" subtitle={`Média ${formatVolume(Math.round(chart.reduce((a, c) => a + c.value, 0) / 7))} por dia`} />
            <div className="mt-2 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <XAxis dataKey="label" stroke="var(--color-ash)" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis stroke="var(--color-ash)" tickLine={false} axisLine={false} fontSize={12} />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} contentStyle={{ background: 'var(--color-surface-2)', border: '1px solid var(--color-line)', borderRadius: 12 }} formatter={(v) => [formatVolume(Number(v)), '']} separator="" />
                  <ReferenceLine y={settings.daily_goal_ml} stroke="var(--color-lime)" strokeDasharray="4 4" />
                  <Bar dataKey="value" fill="var(--color-lime)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-4">
            <CardHeader title="Registros de hoje" subtitle={todayLogs.length ? `${todayLogs.length} registro(s)` : 'Nenhum registro ainda'} />
            <ul className="mt-2 divide-y divide-line">
              {todayLogs.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    {formatVolume(l.amount_ml)} <span className="text-ash">· {new Date(l.logged_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remover ${l.amount_ml} ml`}
                    onClick={async () => {
                      try {
                        await deleteHydrationLog(l.id)
                        await data.reload()
                      } catch (err) {
                        toast.error('Não foi possível remover', errorMessage(err))
                      }
                    }}
                  >
                    <Trash2 size={16} />
                  </Button>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-4">
            <CardHeader icon={<Bell size={18} />} title="Lembretes" subtitle="Enviados no intervalo escolhido, respeitando seu horário de silêncio." />
            <form
              className="mt-3 grid gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                void save(
                  { reminders_enabled: f.get('enabled') === 'on', reminder_interval_min: Number(f.get('interval')), reminder_start: String(f.get('start')), reminder_end: String(f.get('end')) },
                  'rem',
                  'Lembretes atualizados',
                )
              }}
            >
              <div className="sm:col-span-3">
                <Checkbox id="rem-enabled" name="enabled" label="Ativar lembretes de água" defaultChecked={settings.reminders_enabled} />
              </div>
              <Input id="rem-interval" name="interval" type="number" min={30} max={240} step={15} label="A cada (min)" defaultValue={settings.reminder_interval_min} />
              <Input id="rem-start" name="start" type="time" label="Início" defaultValue={settings.reminder_start.slice(0, 5)} />
              <Input id="rem-end" name="end" type="time" label="Fim" defaultValue={settings.reminder_end.slice(0, 5)} />
              <Button type="submit" size="sm" variant="outline" loading={busy === 'rem'} className="sm:col-span-3 sm:justify-self-start">
                Salvar lembretes
              </Button>
            </form>
            <p className="mt-2 text-xs text-ash">Para receber no celular, ative as notificações push em Perfil.</p>
          </Card>
        </div>
      </div>

      <Modal
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        title="Registrar quantidade"
        footer={
          <Button
            loading={busy === 'custom'}
            disabled={!(Number(custom) >= 10 && Number(custom) <= 3000)}
            onClick={async () => {
              if (await add(Number(custom), 'custom')) setCustomOpen(false)
            }}
          >
            Registrar
          </Button>
        }
      >
        <Input id="custom-ml" label="Quantidade (ml)" type="number" min={10} max={3000} inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value)} autoFocus />
      </Modal>

      <Modal
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        title="Meta diária de água"
        footer={
          <Button
            loading={busy === 'goal'}
            disabled={!(Number(goalDraft) >= 500 && Number(goalDraft) <= 6000)}
            onClick={async () => {
              await save({ daily_goal_ml: Math.round(Number(goalDraft)), goal_source: goalProfessional ? 'professional' : 'custom' }, 'goal', 'Meta atualizada')
              setGoalOpen(false)
            }}
          >
            Salvar meta
          </Button>
        }
      >
        <div className="space-y-3">
          <Input id="goal-ml" label="Meta (ml)" type="number" min={500} max={6000} step={50} value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} hint="Entre 500 ml e 6.000 ml." />
          <Checkbox id="goal-pro" label="Meta definida por um profissional de saúde" checked={goalProfessional} onChange={(e) => setGoalProfessional(e.target.checked)} />
        </div>
      </Modal>
    </div>
  )
}
