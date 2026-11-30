import { formatVolume } from '@/utils/format'

/** Copo animado: o nível de água sobe conforme o consumo do dia. */
export function WaterCup({ consumed, goal, size = 180 }: { consumed: number; goal: number; size?: number }) {
  const ratio = goal > 0 ? Math.min(1, consumed / goal) : 0
  const pct = Math.round(ratio * 100)
  const top = 20 + (1 - ratio) * 160 // y do nível dentro do copo (20..180)
  return (
    <div className="flex flex-col items-center" role="img" aria-label={`${pct}% da meta de água: ${formatVolume(consumed)} de ${formatVolume(goal)}`}>
      <svg width={size} height={size * 1.1} viewBox="0 0 160 200" className="drop-shadow-[0_0_24px_rgba(180,230,106,0.15)]">
        <defs>
          <clipPath id="cup-clip">
            <path d="M20 12 L140 12 L124 188 Q123 196 115 196 L45 196 Q37 196 36 188 Z" />
          </clipPath>
          <linearGradient id="water" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#B4E66A" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#263820" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <g clipPath="url(#cup-clip)">
          <rect x="0" y="0" width="160" height="200" fill="#1a1f1d" />
          <g style={{ transform: `translateY(${top}px)`, transition: 'transform 900ms cubic-bezier(.2,.8,.2,1)' }}>
            <path className="animate-wave" d="M-160 6 Q-140 0 -120 6 T-80 6 T-40 6 T0 6 T40 6 T80 6 T120 6 T160 6 T200 6 T240 6 T280 6 T320 6 V260 H-160 Z" fill="url(#water)" />
          </g>
        </g>
        <path d="M20 12 L140 12 L124 188 Q123 196 115 196 L45 196 Q37 196 36 188 Z" fill="none" stroke="#858D88" strokeOpacity="0.5" strokeWidth="3" />
      </svg>
      <p className="mt-3 text-3xl font-bold tabular-nums">{pct}%</p>
      <p className="text-sm text-ash">
        {formatVolume(consumed)} de {formatVolume(goal)}
      </p>
    </div>
  )
}
