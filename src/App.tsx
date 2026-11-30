import { RouterProvider } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { createAppRouter } from '@/routes/router'
import { PwaUpdatePrompt } from '@/components/layout/PwaUpdatePrompt'
import { InstallPrompt } from '@/components/layout/InstallPrompt'

const router = createAppRouter()

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
        {import.meta.env.PROD && <PwaUpdatePrompt />}
        <InstallPrompt />
      </AuthProvider>
    </ToastProvider>
  )
}
