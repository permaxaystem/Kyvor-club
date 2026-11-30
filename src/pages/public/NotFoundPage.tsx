import { ButtonLink, Logo } from '@/components/ui'

export default function NotFoundPage() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div className="flex flex-col items-center gap-4">
        <Logo />
        <p className="text-6xl font-extrabold text-lime">404</p>
        <h1 className="text-xl font-semibold">Página não encontrada</h1>
        <p className="text-sm text-ash">O endereço acessado não existe ou foi movido.</p>
        <ButtonLink to="/">Voltar ao início</ButtonLink>
      </div>
    </div>
  )
}
