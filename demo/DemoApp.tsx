import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import './demo.css'
import { AuthProvider } from '@/contexts/AuthContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { routes } from '@/routes/router'

function DemoBanner() {
  return (
    <div role="note" className="pointer-events-none fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-full lg:bottom-4 lg:left-auto lg:right-4 lg:translate-x-0 border border-lime/40 bg-graphite/90 px-3 py-1 text-xs text-lime shadow-lg backdrop-blur">
      Demonstração com dados de exemplo · nada é salvo
    </div>
  )
}

export function mount(el: HTMLElement) {
  const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
  createRoot(el).render(
    <StrictMode>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
          <DemoBanner />
        </AuthProvider>
      </ToastProvider>
    </StrictMode>,
  )
}
