import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatNumber } from '@/utils/format'

interface TrendChartProps {
  data: { label: string; value: number }[]
  unit?: string
  height?: number
}

/** Gráfico de tendência (peso, medidas, consumo) no padrão visual KYVOR. */
export function TrendChart({ data, unit = '', height = 220 }: TrendChartProps) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="kyvorTrend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-lime)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--color-lime)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" stroke="var(--color-ash)" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis stroke="var(--color-ash)" tickLine={false} axisLine={false} fontSize={12} domain={['auto', 'auto']} />
          <Tooltip
            contentStyle={{ background: 'var(--color-surface-2)', border: '1px solid var(--color-line)', borderRadius: 12, color: '#fff' }}
            formatter={(v) => [`${formatNumber(Number(v), 1)} ${unit}`.trim(), '']}
            separator=""
          />
          <Area type="monotone" dataKey="value" stroke="var(--color-lime)" strokeWidth={2.5} fill="url(#kyvorTrend)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
