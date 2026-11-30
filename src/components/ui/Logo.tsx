import { cn } from '@/lib/cn'

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" className={className}>
      <rect width="512" height="512" rx="112" fill="#263820" />
      <path d="M150 112h64v118l108-118h80L282 244l128 156h-82l-92-114-22 24v90h-64z" fill="#B4E66A" />
    </svg>
  )
}

export function Logo({ className, showTagline = false }: { className?: string; showTagline?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="text-base font-extrabold tracking-[0.18em] text-white">
          KYVOR <span className="text-lime">CLUB</span>
        </span>
        {showTagline && <span className="mt-1 whitespace-nowrap text-[9px] uppercase tracking-[0.2em] text-ash">Performance Intelligence</span>}
      </span>
    </span>
  )
}
