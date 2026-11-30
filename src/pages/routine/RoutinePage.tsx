import { useState } from 'react'
import { Check, Flame, Plus, Trash2, Undo2 } from 'lucide-react'
import { Button, Card, CardHeader, ErrorState, Input, PageHeader, SectionSpinner, StatCard } from '@/components/ui'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { addTask, dailyRatios, listTaskLogs, listTasks, removeTask, setTaskActive, setTaskDone } from '@/services/routine'
import { addDays, lastNDays, shortDate, todayISO } from '@/utils/dates'
import { consistencyIndex, currentStreak } from '@engine/habits.ts'

export default function RoutinePage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const today = todayISO()
  const [title, setTitle] = useState('')
  const [pending, setPending] = useState<string | null>(null)

  const data = useAsync(async () => {
    const [tasks, logs] = await Promise.all([listTasks(userId, true), listTaskLogs(userId, addDays(today, -29), today)])
    return { tasks, logs }
  }, [userId, today])

  if (data.loading && !data.data) return <SectionSpinner />
  if (data.error || !data.data) return <ErrorState onRetry={data.reload} />
  const active = data.data.tasks.filter((t) => t.is_active)
  const inactive = data.data.tasks.filter((t) => !t.is_active)
  const logs = data.data.logs.filter((l) => active.some((t) => t.id === l.task_id))
  const doneToday = new Set(logs.filter((l) => l.log_date === today).map((l) => l.task_id))
  const ratios = dailyRatios(logs, active.length)
  const ratioByDate = new Map(ratios.map((r) => [r.date, r.ratio]))
  const streak = currentStreak(ratios, today)
  const c7 = consistencyIndex(ratios, today, 7)
  const c30 = consistencyIndex(ratios, today, 30)

  const run = async (id: string, fn: () => Promise<void>, ok?: string) => {
    setPending(id)
    try {
      await fn()
      if (ok) toast.success(ok)
      await data.reload()
    } catch (err) {
      toast.error('Não foi possível atualizar', errorMessage(err))
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Rotina" description="Checklist diário, sequência e índice de consistência." />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Sequência" value={`${streak} ${streak === 1 ? 'dia' : 'dias'}`} icon={<Flame size={18} />} hint="≥ 60% das tarefas" />
        <StatCard label="Consistência 7 dias" value={`${c7}%`} />
        <StatCard label="Consistência 30 dias" value={`${c30}%`} />
      </div>

      <Card className="p-4">
        <CardHeader title="Hoje" subtitle={`${doneToday.size} de ${active.length} concluídas`} />
        <ul className="mt-3 space-y-2">
          {active.map((t) => {
            const done = doneToday.has(t.id)
            return (
              <li key={t.id} className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={done}
                  disabled={pending === t.id}
                  onClick={() => run(t.id, () => setTaskDone(userId, t.id, today, !done))}
                  className={cn('flex flex-1 items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm transition', done ? 'border-lime/50 bg-forest/40 text-white' : 'border-line bg-surface-2 text-ash hover:text-white')}
                >
                  <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border', done ? 'border-lime bg-lime text-graphite' : 'border-ash')}>{done && <Check size={14} />}</span>
                  <span className={cn(done && 'line-through decoration-lime/60')}>{t.title}</span>
                </button>
                <Button variant="ghost" size="icon" aria-label={t.system_key ? `Ocultar ${t.title}` : `Excluir ${t.title}`} onClick={() => run(t.id, () => removeTask(t), t.system_key ? 'Tarefa ocultada' : 'Tarefa excluída')}>
                  <Trash2 size={16} />
                </Button>
              </li>
            )
          })}
        </ul>
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!title.trim()) return
            void run('new', async () => {
              await addTask(userId, title)
              setTitle('')
            }, 'Tarefa adicionada')
          }}
        >
          <Input id="new-task" aria-label="Nova tarefa" placeholder="Nova tarefa (ex.: alongar 10 min)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className="flex-1" />
          <Button type="submit" leftIcon={<Plus size={16} />} loading={pending === 'new'} disabled={!title.trim()}>
            Adicionar
          </Button>
        </form>
        {inactive.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="text-ash">Ocultas:</span>
            {inactive.map((t) => (
              <button key={t.id} type="button" onClick={() => run(t.id, () => setTaskActive(t.id, true), 'Tarefa reativada')} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-1 text-ash hover:text-white">
                <Undo2 size={12} /> {t.title}
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4">
        <CardHeader title="Últimos 30 dias" />
        <div className="mt-3 grid grid-cols-10 gap-1.5" aria-label="Mapa de conclusão diária">
          {lastNDays(30, today).map((d) => {
            const r = ratioByDate.get(d) ?? 0
            return <div key={d} title={`${shortDate(d)}: ${Math.round(r * 100)}%`} className="aspect-square rounded-md" style={{ background: r === 0 ? 'var(--color-surface-2)' : `rgba(180,230,106,${0.2 + r * 0.8})` }} />
          })}
        </div>
      </Card>
    </div>
  )
}
