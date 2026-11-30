import { Link, Outlet } from 'react-router-dom'
import { Logo } from '@/components/ui'

export function AuthLayout() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-lime/10 blur-3xl" />
      <Link to="/" className="mb-8" aria-label="KYVOR CLUB, página inicial">
        <Logo showTagline />
      </Link>
      <div className="w-full max-w-md animate-slide-up">
        <Outlet />
      </div>
    </div>
  )
}
