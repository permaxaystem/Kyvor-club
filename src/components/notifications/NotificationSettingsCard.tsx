import { useEffect, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { Badge, Button, Card, CardHeader, Input } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import {
  disablePush,
  enablePush,
  loadNotificationSettings,
  NOTIFICATION_KINDS,
  pushSupported,
  saveNotificationSettings,
} from '@/services/notifications'
import type { NotificationSettingsRow } from '@/types/domain'
import { invokeEdgeFunction } from '@/services/edgeFunctions'

/** Configuração de lembretes: por tipo, horários, push (com autorização) e horário de silêncio. */
export function NotificationSettingsCard() {
  const { user } = useAuth()
  const toast = useToast()
  const [settings, setSettings] = useState<NotificationSettingsRow | null>(null)
  const [quiet, setQuiet] = useState({ start: '22:00', end: '07:00' })
  const [saving, setSaving] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    loadNotificationSettings(user.id)
      .then(({ settings, quiet }) => {
        setSettings(settings)
        setQuiet({ start: quiet.quiet_hours_start?.slice(0, 5) ?? '22:00', end: quiet.quiet_hours_end?.slice(0, 5) ?? '07:00' })
      })
      .catch(() => undefined)
  }, [user])

  if (!user || !settings) return <Card><CardHeader title="Notificações" icon={<Bell size={18} />} /><p className="text-sm text-ash">Carregando…</p></Card>

  const prefs = settings.preferences ?? {}
  const setPref = (key: string, patch: { enabled?: boolean; times?: string[] }) => {
    const def = NOTIFICATION_KINDS.find((k) => k.key === key)!
    const cur = prefs[key as keyof typeof prefs] ?? { enabled: false, times: [...def.defaultTimes] }
    setSettings({ ...settings, preferences: { ...prefs, [key]: { ...cur, ...patch } } })
  }

  const save = async () => {
    setSaving(true)
    try {
      await saveNotificationSettings(user.id, { preferences: settings.preferences, in_app_enabled: settings.in_app_enabled }, quiet)
      toast.success('Lembretes salvos')
    } catch {
      toast.error('Não foi possível salvar')
    } finally {
      setSaving(false)
    }
  }

  const togglePush = async () => {
    setPushBusy(true)
    try {
      if (settings.push_enabled) {
        await disablePush(user.id)
        setSettings({ ...settings, push_enabled: false })
      } else {
        const r = await enablePush(user.id)
        if (r === 'granted') {
          setSettings({ ...settings, push_enabled: true })
          toast.success('Notificações ativadas')
        } else if (r === 'denied') toast.error('Permissão negada', 'Ative as notificações nas configurações do navegador.')
        else if (r === 'unsupported') toast.error('Não suportado', 'Seu navegador não suporta notificações push. Os lembretes aparecem dentro do app.')
        else toast.error('Push ainda não configurado', 'Os lembretes continuam disponíveis dentro do app.')
      }
    } catch {
      toast.error('Falha ao configurar notificações')
    } finally {
      setPushBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Notificações e lembretes"
        icon={<Bell size={18} />}
        action={settings.push_enabled ? <Badge tone="lime">Push ativo</Badge> : <Badge>Somente no app</Badge>}
      />
      <div className="flex flex-col gap-3">
        {NOTIFICATION_KINDS.map((k) => {
          const p = prefs[k.key] ?? { enabled: false, times: [...k.defaultTimes] }
          return (
            <div key={k.key} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 px-3 py-2">
              <label className="flex flex-1 items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-lime" checked={p.enabled} onChange={(e) => setPref(k.key, { enabled: e.target.checked })} />
                {k.label}
              </label>
              {p.enabled &&
                p.times.map((t, i) => (
                  <input
                    key={i}
                    type="time"
                    aria-label={`${k.label} horário ${i + 1}`}
                    value={t}
                    onChange={(e) => setPref(k.key, { times: p.times.map((x, j) => (j === i ? e.target.value : x)) })}
                    className="h-8 rounded-lg border border-line bg-surface px-2 text-xs"
                  />
                ))}
            </div>
          )
        })}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Silêncio a partir de" type="time" value={quiet.start} onChange={(e) => setQuiet({ ...quiet, start: e.target.value })} />
          <Input label="Silêncio até" type="time" value={quiet.end} onChange={(e) => setQuiet({ ...quiet, end: e.target.value })} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} loading={saving}>Salvar lembretes</Button>
          {pushSupported() && (
            <Button variant="outline" onClick={togglePush} loading={pushBusy} leftIcon={settings.push_enabled ? <BellOff size={16} /> : <Bell size={16} />}>
              {settings.push_enabled ? 'Desativar push' : 'Ativar push neste aparelho'}
            </Button>
          )}
          {settings.push_enabled && (
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await invokeEdgeFunction<{ sent: number }>('send-notification', { action: 'test' })
                  toast.success('Notificação de teste enviada')
                } catch (err) {
                  toast.error('Não foi possível enviar', err instanceof Error ? err.message : undefined)
                }
              }}
            >
              Enviar teste
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
