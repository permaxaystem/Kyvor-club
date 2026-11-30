import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'

export function useSignOut() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  return useCallback(async () => {
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch {
      toast.error('Não foi possível sair', 'Verifique sua conexão e tente novamente.')
    }
  }, [signOut, navigate, toast])
}
