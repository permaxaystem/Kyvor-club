import { Ban } from 'lucide-react'
import { Card, Logo } from '@/components/ui'
import { useSignOut } from '@/hooks/useSignOut'
import { Button } from '@/components/ui'

export default function BlockedPage() {
  const signOut = useSignOut()
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <Card className="max-w-md text-center">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-danger/15 text-danger"><Ban size={22} /></span>
        <h1 className="text-lg font-semibold">Conta bloqueada</h1>
        <p className="mt-2 text-sm text-ash">Seu acesso foi suspenso pela administração. Se acredita que é um engano, entre em contato com o suporte.</p>
        <Button variant="outline" className="mt-6" onClick={signOut}>Sair</Button>
      </Card>
    </div>
  )
}
