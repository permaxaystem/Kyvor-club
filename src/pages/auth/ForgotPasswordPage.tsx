import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { Button, Card, Input } from '@/components/ui'
import { forgotPasswordSchema, type ForgotPasswordInput } from '@/validations/auth'
import { authErrorMessage, requestPasswordReset } from '@/services/auth'

export default function ForgotPasswordPage() {
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) })

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null)
    try {
      await requestPasswordReset(email)
      setDone(true)
    } catch (err) {
      setError(authErrorMessage(err))
    }
  })

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-bold">Recuperar senha</h1>
      {done ? (
        <p role="status" className="mt-4 text-sm text-ash">
          Se houver uma conta com esse e-mail, você receberá um link para criar uma nova senha em alguns minutos. Verifique também a caixa de spam.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          <Input label="E-mail" type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" loading={formState.isSubmitting}>Enviar link</Button>
        </form>
      )}
      <Link to="/login" className="mt-6 block text-center text-sm text-ash hover:text-lime">Voltar ao login</Link>
    </Card>
  )
}
