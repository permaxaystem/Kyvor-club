import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui'

/**
 * Atualização segura de versão: o novo Service Worker só assume após o usuário
 * confirmar, evitando trocar o app no meio de um registro.
 */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-lime/40 bg-surface p-4 shadow-2xl animate-slide-up lg:bottom-6">
      <RefreshCw size={20} className="shrink-0 text-lime" />
      <p className="flex-1 text-sm">Nova versão do KYVOR CLUB disponível.</p>
      <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
        Depois
      </Button>
      <Button size="sm" onClick={() => void updateServiceWorker(true)}>
        Atualizar
      </Button>
    </div>
  )
}
