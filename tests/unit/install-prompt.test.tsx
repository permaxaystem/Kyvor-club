import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InstallPrompt } from '@/components/layout/InstallPrompt'
import { isIosSafari, recentlyDismissed } from '@/lib/pwa'

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const IOS_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'

beforeEach(() => {
  localStorage.clear()
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as never
})
afterEach(() => vi.restoreAllMocks())

describe('InstallPrompt', () => {
  it('detecta Safari do iOS e ignora outros navegadores', () => {
    expect(isIosSafari(IOS)).toBe(true)
    expect(isIosSafari(IOS_CHROME)).toBe(false)
    expect(isIosSafari(ANDROID)).toBe(false)
  })

  it('respeita o período de dispensa de 14 dias', () => {
    const now = Date.now()
    localStorage.setItem('kyvor.install.dismissedAt', String(now - 13 * 86_400_000))
    expect(recentlyDismissed(now)).toBe(true)
    localStorage.setItem('kyvor.install.dismissedAt', String(now - 15 * 86_400_000))
    expect(recentlyDismissed(now)).toBe(false)
  })

  it('não aparece sem o evento beforeinstallprompt fora do iOS', () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(ANDROID)
    render(<InstallPrompt />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('usa o prompt nativo e some quando aceito', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(ANDROID)
    render(<InstallPrompt />)
    const prompt = vi.fn().mockResolvedValue(undefined)
    const evt = Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) })
    act(() => void window.dispatchEvent(evt))
    fireEvent.click(await screen.findByRole('button', { name: /instalar/i }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(prompt).toHaveBeenCalledOnce()
  })

  it('mostra instruções no iOS e grava a dispensa', () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(IOS)
    render(<InstallPrompt />)
    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem('kyvor.install.dismissedAt')).not.toBeNull()
  })
})
