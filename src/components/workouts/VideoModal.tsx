import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Badge, Modal, Spinner } from '@/components/ui'
import { getVideoUrl } from '@/services/workouts'
import type { ExerciseVideoRow } from '@/types/domain'

/** Player do vídeo demonstrativo com URL assinada de curta duração (bucket privado). */
export function VideoModal({ video, onClose }: { video: ExerciseVideoRow | null; onClose: () => void }) {
  const [state, setState] = useState<{ path: string; url: string | null; error: boolean } | null>(null)

  useEffect(() => {
    if (!video) return
    let alive = true
    getVideoUrl(video.storage_path)
      .then((url) => alive && setState({ path: video.storage_path, url, error: false }))
      .catch(() => alive && setState({ path: video.storage_path, url: null, error: true }))
    return () => {
      alive = false
    }
  }, [video])

  const current = video && state?.path === video.storage_path ? state : null
  return (
    <Modal open={!!video} onClose={onClose} title={video?.title ?? 'Vídeo'}>
      {!current ? (
        <div className="flex h-48 items-center justify-center">
          <Spinner />
        </div>
      ) : current.error || !current.url ? (
        <p className="text-sm text-ash">Não foi possível carregar o vídeo. Verifique sua assinatura ou tente novamente.</p>
      ) : (
        <video src={current.url} controls playsInline preload="metadata" className="aspect-video w-full rounded-xl bg-black" controlsList="nodownload">
          <track kind="captions" />
        </video>
      )}
      {video?.ai_generated && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ash">
          <Badge tone="lime">
            <Sparkles size={12} /> Gerado por IA
          </Badge>
          Demonstração ilustrativa. Siga as instruções e, em caso de dúvida, consulte um profissional de educação física.
        </p>
      )}
      {video?.instructions && <p className="mt-3 whitespace-pre-line text-sm text-ash">{video.instructions}</p>}
    </Modal>
  )
}
