import { AlertTriangle } from 'lucide-react'
import { Button } from './Button'

export function ErrorState({ message = 'Não foi possível carregar os dados.', onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-card border border-danger/30 bg-danger/5 px-6 py-10 text-center">
      <AlertTriangle className="text-danger" />
      <p className="text-sm text-white/85">{message}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Tentar novamente</Button>}
    </div>
  )
}

export function SectionSpinner() {
  return (
    <div className="grid place-items-center py-16 text-lime">
      <span role="status" aria-label="Carregando" className="h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent" />
    </div>
  )
}
