import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { Button, Card, Checkbox, Input } from '@/components/ui'
import { passwordSchema } from '@/validations/auth'
import { acceptTerms, authErrorMessage, updatePassword } from '@/services/auth'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'

const schema = z
  .object({ password: passwordSchema, confirmPassword: z.string(), acceptTerms: z.boolean().optional() })
  .refine((d) => d.password === d.confirmPassword, { message: 'As senhas não conferem', path: ['confirmPassword'] })

// Quem chega por convite não passou pelo cadastro: cria a senha e aceita os termos aqui.
const welcomeSchema = schema.refine((d) => d.acceptTerms === true, {
  message: 'Você precisa aceitar os termos e a política de privacidade',
  path: ['acceptTerms'],
})

export default function ResetPasswordPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const welcome = useSearchParams()[0].get('welcome') === '1'
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(welcome ? welcomeSchema : schema) })

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null)
    try {
      await updatePassword(password)
      if (welcome && session) await acceptTerms(session.user.id)
      toast.success(welcome ? 'Senha criada' : 'Senha atualizada', welcome ? 'Bem-vindo ao KYVOR CLUB!' : 'As outras sessões foram encerradas.')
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
      <h1 className="text-2xl font-bold">{welcome ? 'Crie sua senha' : 'Nova senha'}</h1>
      {welcome && <p className="mt-2 text-sm text-ash">Você recebeu acesso ao KYVOR CLUB. Defina uma senha para entrar sempre que quiser.</p>}
      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <Input label="Nova senha" type="password" autoComplete="new-password" error={formState.errors.password?.message} {...register('password')} />
        <Input label="Confirmar nova senha" type="password" autoComplete="new-password" error={formState.errors.confirmPassword?.message} {...register('confirmPassword')} />
        {welcome && (
          <Checkbox
            label={<>Li e aceito os <Link to="/terms" target="_blank" className="text-lime underline">termos de uso</Link> e a <Link to="/privacy" target="_blank" className="text-lime underline">política de privacidade</Link>.</>}
            error={formState.errors.acceptTerms?.message}
            {...register('acceptTerms')}
          />
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" loading={formState.isSubmitting}>{welcome ? 'Criar senha e entrar' : 'Salvar nova senha'}</Button>
      </form>
    </Card>
  )
}
