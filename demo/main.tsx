/**
 * Entrada do MODO DEMONSTRAÇÃO (build separado: `npm run build:demo`).
 * Não faz parte do app de produção: usa roteamento em memória, dados de
 * exemplo e nenhum backend real.
 */
import { DEMO_STORAGE_KEY, demoSession, installMockFetch } from './mock-fetch.ts'

function ensureStorage() {
  try {
    const k = '__kyvor_probe'
    window.localStorage.setItem(k, '1')
    window.localStorage.removeItem(k)
  } catch {
    const mem = new Map<string, string>()
    const shim = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size } }
    Object.defineProperty(window, 'localStorage', { value: shim, configurable: true })
  }
}

ensureStorage()
installMockFetch()
window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoSession()))
window.localStorage.setItem('kyvor.install.dismissedAt', String(Date.now()))

void import('./DemoApp.tsx').then(({ mount }) => mount(document.getElementById('root')!))
