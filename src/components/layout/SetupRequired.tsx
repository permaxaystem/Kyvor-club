import { Settings } from 'lucide-react'
import { Card, Logo } from '@/components/ui'

/** Exibida quando as variáveis públicas do Supabase ainda não foram configuradas. */
export function SetupRequired() {
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <Card className="max-w-md text-center">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-warning/15 text-warning">
          <Settings size={22} />
        </span>
        <h1 className="text-lg font-semibold">Configuração pendente</h1>
        <p className="mt-2 text-sm text-ash">
          A conexão com o Supabase ainda não foi configurada. Defina <code className="text-lime">VITE_SUPABASE_URL</code> e{' '}
          <code className="text-lime">VITE_SUPABASE_ANON_KEY</code> no arquivo <code>.env.local</code> e reinicie o servidor.
          Veja <code>docs/deployment.md</code>.
        </p>
      </Card>
    </div>
  )
}
