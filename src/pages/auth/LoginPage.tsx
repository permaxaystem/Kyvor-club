import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, Input } from '@/components/ui'
import { loginSchema, type LoginInput } from '@/validations/auth'
import { authErrorMessage, signIn } from '@/services/auth'
import { safeRedirectPath } from '@/lib/access'
import { useAuth } from '@/contexts/AuthContext'

export default function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { refreshProfile } = useAuth()
  const [error, setError] = useState<string | null>(params.get('blocked') ? 'Sua conta está bloqueada. Entre em contato com o suporte.' : null)
  const { register, handleSubmit, formState } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) })

  const onSubmit = handleSubmit(async (values) => {
    setError(null)
    try {
      await signIn(values)
      await refreshProfile()
      navigate(safeRedirectPath(params.get('redirect')), { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
    }
  })

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-bold">Entrar</h1>
      <p className="mt-1 text-sm text-ash">Acesse sua conta KYVOR CLUB.</p>
      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <Input label="E-mail" type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Input label="Senha" type="password" autoComplete="current-password" error={formState.errors.password?.message} {...register('password')} />
        {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" loading={formState.isSubmitting}>Entrar</Button>
      </form>
      <div className="mt-6 flex flex-col items-center gap-2 text-sm">
        <Link to="/forgot-password" className="text-ash hover:text-lime">Esqueci minha senha</Link>
        <p className="text-ash">
          Ainda não tem conta? <Link to="/register" className="font-semibold text-lime">Criar conta</Link>
        </p>
      </div>
    </Card>
  )
}
