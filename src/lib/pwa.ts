/** Utilitários do convite de instalação do PWA. */
export const DISMISS_KEY = 'kyvor.install.dismissedAt'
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
