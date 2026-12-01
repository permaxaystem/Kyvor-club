import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, PlayCircle, Replace, Trash2, Upload } from 'lucide-react'
import { Badge, Button, Card, CardHeader, ErrorState, Input, Modal, PageHeader, SectionSpinner, Select, Textarea } from '@/components/ui'
import { VideoModal } from '@/components/workouts/VideoModal'
import { errorMessage } from '@/components/nutrition/totals'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { experienceLabels, muscleLabels } from '@/lib/labels'
import { deleteVideo, listVideos, replaceVideoFile, updateVideo, uploadVideo } from '@/services/admin'
import type { ExerciseVideoRow, ExperienceLevel, MuscleGroup } from '@/types/domain'

const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }))

export default function AdminVideosPage() {
  const toast = useToast()
  const videos = useAsync(listVideos, [])
  const [preview, setPreview] = useState<ExerciseVideoRow | null>(null)
  const [toDelete, setToDelete] = useState<ExerciseVideoRow | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [form, setForm] = useState({ title: '', category: 'chest' as MuscleGroup, difficulty: 'beginner' as ExperienceLevel, instructions: '', duration: '' })
  const [file, setFile] = useState<File | null>(null)
  const replaceInput = useRef<HTMLInputElement>(null)
  const [replacing, setReplacing] = useState<ExerciseVideoRow | null>(null)

  const run = async (key: string, fn: () => Promise<void>, ok: string) => {
    setBusy(key)
    try {
      await fn()
      toast.success(ok)
      await videos.reload()
      return true
    } catch (err) {
      toast.error('Não foi possível concluir', errorMessage(err))
      return false
    } finally {
      setBusy(null)
    }
  }

  const list = videos.data ?? []
  const move = (v: ExerciseVideoRow, dir: -1 | 1) => {
    const same = list.filter((x) => x.category === v.category)
    const i = same.findIndex((x) => x.id === v.id)
    const other = same[i + dir]
    if (!other) return
    void run(v.id, async () => {
      await updateVideo(v.id, { sort_order: other.sort_order === v.sort_order ? v.sort_order + dir : other.sort_order })
      await updateVideo(other.id, { sort_order: v.sort_order })
    }, 'Ordem atualizada')
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Vídeos" description="Vídeos demonstrativos (bucket privado; assinantes assistem por link temporário)." />
      <Card className="p-4">
        <CardHeader icon={<Upload size={16} />} title="Enviar vídeo" subtitle="MP4, WEBM ou MOV, até 200 MB." />
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!file || form.title.trim().length < 2) return
            const ok = await run('upload', () => uploadVideo({ title: form.title.trim(), category: form.category, difficulty: form.difficulty, instructions: form.instructions.trim() || null, duration_s: form.duration ? Number(form.duration) : null, sort_order: list.filter((x) => x.category === form.category).length }, file), 'Vídeo enviado')
            if (ok) {
              setForm({ ...form, title: '', instructions: '', duration: '' })
              setFile(null)
              ;(e.target as HTMLFormElement).reset()
            }
          }}
        >
          <Input id="v-title" label="Título *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={120} />
          <Input id="v-file" label="Arquivo *" type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <Select id="v-cat" label="Categoria" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as MuscleGroup })} options={opts(muscleLabels)} />
          <Select id="v-lvl" label="Nível" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as ExperienceLevel })} options={opts(experienceLabels)} />
          <Input id="v-dur" label="Duração (segundos)" inputMode="numeric" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value.replace(/\D/g, '') })} />
          <Textarea id="v-ins" label="Instruções" rows={2} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} className="sm:col-span-2" />
          <Button type="submit" loading={busy === 'upload'} disabled={!file || form.title.trim().length < 2} className="sm:col-span-2 sm:justify-self-start">
            Enviar
          </Button>
        </form>
      </Card>

      <input
        ref={replaceInput}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        className="sr-only"
        aria-label="Novo arquivo de vídeo"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f && replacing) void run(replacing.id, () => replaceVideoFile(replacing, f), 'Vídeo substituído')
          e.target.value = ''
          setReplacing(null)
        }}
      />

      {videos.loading && !videos.data ? <SectionSpinner /> : videos.error ? <ErrorState onRetry={videos.reload} /> : list.length === 0 ? (
        <p className="text-sm text-ash">Nenhum vídeo enviado.</p>
      ) : (
        Object.entries(muscleLabels)
          .filter(([k]) => list.some((v) => v.category === k))
          .map(([k, label]) => (
            <Card key={k} className="p-4">
              <CardHeader title={label} />
              <ul className="mt-2 divide-y divide-line">
                {list.filter((v) => v.category === k).map((v, i, arr) => (
                  <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div>
                      <p className="font-medium">{v.title}</p>
                      <p className="text-xs text-ash">{experienceLabels[v.difficulty]}{v.duration_s ? ` · ${v.duration_s}s` : ''} {!v.is_active && <Badge>Oculto</Badge>} {v.ai_generated && <Badge tone="lime">IA</Badge>}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button size="icon" variant="ghost" aria-label={`Assistir ${v.title}`} onClick={() => setPreview(v)}><PlayCircle size={16} /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Subir ${v.title}`} disabled={i === 0 || busy === v.id} onClick={() => move(v, -1)}><ArrowUp size={16} /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Descer ${v.title}`} disabled={i === arr.length - 1 || busy === v.id} onClick={() => move(v, 1)}><ArrowDown size={16} /></Button>
                      <Button size="icon" variant="ghost" aria-label={v.is_active ? `Ocultar ${v.title}` : `Publicar ${v.title}`} onClick={() => run(v.id, () => updateVideo(v.id, { is_active: !v.is_active }), v.is_active ? 'Vídeo ocultado' : 'Vídeo publicado')}>{v.is_active ? <EyeOff size={16} /> : <Eye size={16} />}</Button>
                      <Button size="icon" variant="ghost" aria-label={`Substituir arquivo de ${v.title}`} onClick={() => (setReplacing(v), replaceInput.current?.click())}><Replace size={16} /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Excluir ${v.title}`} onClick={() => setToDelete(v)}><Trash2 size={16} /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))
      )}

      <VideoModal video={preview} onClose={() => setPreview(null)} />
      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Excluir vídeo?" footer={<><Button variant="ghost" onClick={() => setToDelete(null)}>Cancelar</Button><Button variant="danger" loading={busy === 'delete'} onClick={async () => { if (toDelete && (await run('delete', () => deleteVideo(toDelete), 'Vídeo excluído'))) setToDelete(null) }}>Excluir</Button></>}>
        <p className="text-sm text-ash">O arquivo é removido do armazenamento e os exercícios vinculados ficam sem vídeo.</p>
      </Modal>
    </div>
  )
}
