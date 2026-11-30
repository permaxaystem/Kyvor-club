import { useEffect, useState } from 'react'
import { Download, Share, X } from 'lucide-react'
import { Button } from '@/components/ui'

/** Evento não padronizado do Chromium (Android/desktop). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'kyvor.install.dismissedAt'
const DISMISS_DAYS = 14

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true
}

export function isIosSafari(ua: string): boolean {
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && /mobile/i.test(ua))
  return ios && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua)
}

export function recentlyDismissed(now = Date.now()): boolean {
  const raw = window.localStorage.getItem(DISMISS_KEY)
  const at = raw ? Number(raw) : 0
  return Number.isFinite(at) && now - at < DISMISS_DAYS * 86_400_000
}

/**
 * Convite de instalação do PWA. No Chrome/Edge usa o prompt nativo
 * (`beforeinstallprompt`); no Safari do iOS, que não tem esse evento,
 * mostra as instruções de "Adicionar à Tela de Início".
 * Ao dispensar, não volta a aparecer por 14 dias.
 */
export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [hidden, setHidden] = useState(() => isStandalone() || recentlyDismissed())

  useEffect(() => {
    if (hidden) return
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => setHidden(true)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    // oxlint-disable-next-line react/set-state-in-effect
    if (isIosSafari(window.navigator.userAgent)) setIos(true)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [hidden])

  if (hidden || (!deferred && !ios)) return null

  const dismiss = () => {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setHidden(true)
  }

  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    const choice = await deferred.userChoice
    setDeferred(null)
    if (choice.outcome === 'accepted') setHidden(true)
    else dismiss()
  }

  return (
    <div role="dialog" aria-label="Instalar o KYVOR CLUB" className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-2xl animate-slide-up lg:bottom-6">
      <img src="/icons/icon-192.png" alt="" className="size-10 shrink-0 rounded-xl" />
      <div className="flex-1 text-sm">
        <p className="font-semibold">Instale o KYVOR CLUB</p>
        {deferred ? (
          <p className="mt-1 text-ash">Acesso rápido pela tela inicial e lembretes por notificação.</p>
        ) : (
          <p className="mt-1 text-ash">
            No Safari, toque em <Share size={14} className="inline align-text-bottom" aria-label="Compartilhar" /> e depois em <strong>Adicionar à Tela de Início</strong>. No iOS, as notificações só funcionam com o app instalado.
          </p>
        )}
        {deferred && (
          <Button size="sm" className="mt-3" onClick={() => void install()}>
            <Download size={16} /> Instalar
          </Button>
        )}
      </div>
      <button type="button" onClick={dismiss} aria-label="Dispensar" className="rounded-lg p-1 text-ash hover:text-white">
        <X size={18} />
      </button>
    </div>
  )
}
