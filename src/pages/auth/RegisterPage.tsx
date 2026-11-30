import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { Button, Card, Checkbox, Input } from '@/components/ui'
import { registerSchema, type RegisterInput } from '@/validations/auth'
import { authErrorMessage, signUp } from '@/services/auth'
import { useAuth } from '@/contexts/AuthContext'

export default function RegisterPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { refreshProfile } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) })

  // Plano escolhido na página de preços é lembrado para depois da anamnese.
  const plan = params.get('plan')
  if (plan) sessionStorage.setItem('kyvor.selectedPlan', plan)

  const onSubmit = handleSubmit(async (values) => {
    setError(null)
    try {
      const { needsConfirmation } = await signUp(values)
      if (needsConfirmation) setSentTo(values.email)
      else {
        await refreshProfile()
        navigate('/onboarding', { replace: true })
      }
    } catch (err) {
      setError(authErrorMessage(err))
    }
  })

  if (sentTo) {
    return (
      <Card className="p-6 text-center sm:p-8">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-lime-soft text-lime"><MailCheck /></span>
        <h1 className="mt-4 text-xl font-bold">Confirme seu e-mail</h1>
        <p className="mt-2 text-sm text-ash">
          Enviamos um link de confirmação para <strong className="text-white">{sentTo}</strong>. Ao confirmar, você vai direto para a anamnese.
        </p>
        <Link to="/login" className="mt-6 inline-block text-sm font-semibold text-lime">Ir para o login</Link>
      </Card>
    )
  }

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-bold">Criar conta</h1>
      <p className="mt-1 text-sm text-ash">Comece sua jornada no KYVOR CLUB.</p>
      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <Input label="Nome" autoComplete="name" error={formState.errors.fullName?.message} {...register('fullName')} />
        <Input label="E-mail" type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Input label="Senha" type="password" autoComplete="new-password" hint="Mínimo de 8 caracteres, com letras e números." error={formState.errors.password?.message} {...register('password')} />
        <Input label="Confirmar senha" type="password" autoComplete="new-password" error={formState.errors.confirmPassword?.message} {...register('confirmPassword')} />
        <Checkbox
          label={<>Li e aceito os <Link to="/terms" target="_blank" className="text-lime underline">termos de uso</Link> e a <Link to="/privacy" target="_blank" className="text-lime underline">política de privacidade</Link>.</>}
          error={formState.errors.acceptTerms?.message}
          {...register('acceptTerms')}
        />
        {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" loading={formState.isSubmitting}>Criar conta</Button>
      </form>
      <p className="mt-6 text-center text-sm text-ash">
        Já tem conta? <Link to="/login" className="font-semibold text-lime">Entrar</Link>
      </p>
    </Card>
  )
}
