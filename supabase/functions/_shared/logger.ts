/**
 * Log estruturado em JSON. Regra: nunca registrar conteúdo de mensagens, dados
 * de saúde, tokens, e-mails ou payloads completos. Use apenas IDs e métricas.
 */
type Level = 'info' | 'warn' | 'error'

export function log(level: Level, fn: string, msg: string, meta: Record<string, string | number | boolean | null> = {}) {
  console[level === 'info' ? 'log' : level](JSON.stringify({ level, fn, msg, ts: new Date().toISOString(), ...meta }))
}
