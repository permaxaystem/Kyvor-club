import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button, Card, Input } from '@/components/ui'
import { passwordSchema } from '@/validations/auth'
import { authErrorMessage, updatePassword } from '@/services/auth'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'

const schema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: 'As senhas não conferem', path: ['confirmPassword'] })

export default function ResetPasswordPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null)
    try {
      await updatePassword(password)
      toast.success('Senha atualizada', 'As outras sessões foram encerradas.')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
    }
  })

  if (!loading && !session) {
    return (
      <Card className="p-6 text-center sm:p-8">
        <h1 className="text-xl font-bold">Link inválido ou expirado</h1>
        <p className="mt-2 text-sm text-ash">Solicite um novo link de recuperação de senha.</p>
        <Button className="mt-6" onClick={() => navigate('/forgot-password')}>Solicitar novo link</Button>
      </Card>
    )
  }

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-bold">Nova senha</h1>
      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <Input label="Nova senha" type="password" autoComplete="new-password" error={formState.errors.password?.message} {...register('password')} />
        <Input label="Confirmar nova senha" type="password" autoComplete="new-password" error={formState.errors.confirmPassword?.message} {...register('confirmPassword')} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" loading={formState.isSubmitting}>Salvar nova senha</Button>
      </form>
    </Card>
  )
}
