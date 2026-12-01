import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, SectionSpinner } from '@/components/ui'
import { isEmailLinkType, verifyEmailLink } from '@/services/auth'

/**
 * Destino dos links de e-mail do Supabase Auth (modelo "Convite" e, opcionalmente, "Recuperação"):
 *   /auth/confirm?token_hash=...&type=invite
 * Valida o token, abre a sessão e leva o usuário a criar a senha.
 */
export default function ConfirmEmailLinkPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  const started = useRef(false)
  const tokenHash = params.get('token_hash')
  const type = params.get('type')
  const valid = !!tokenHash && isEmailLinkType(type)

  useEffect(() => {
    if (started.current || !tokenHash || !isEmailLinkType(type)) return
    started.current = true
    verifyEmailLink(tokenHash, type).then(
      () => navigate(type === 'invite' ? '/reset-password?welcome=1' : '/reset-password', { replace: true }),
      () => setFailed(true),
    )
  }, [tokenHash, type, navigate])

  if (valid && !failed) return <SectionSpinner />
  return (
    <Card className="p-6 text-center sm:p-8">
      <h1 className="text-xl font-bold">Link inválido ou expirado</h1>
      <p className="mt-2 text-sm text-ash">Peça um novo convite a quem te convidou ou recupere sua senha se já criou uma.</p>
      <Button className="mt-6" onClick={() => navigate('/forgot-password')}>Recuperar senha</Button>
    </Card>
  )
}
