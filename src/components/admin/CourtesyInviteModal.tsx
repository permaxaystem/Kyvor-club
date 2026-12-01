import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button, Input, Modal, Select } from '@/components/ui'
import { errorMessage } from '@/components/nutrition/totals'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { inviteCourtesyUser, listAllPlans } from '@/services/admin'
import { COURTESY_DURATIONS, courtesyInviteSchema, durationToMonths, type CourtesyInviteForm } from '@/validations/courtesy'

interface Props {
  onClose: () => void
  onDone: () => void
  /** Pré-preenche o formulário (ex.: liberar cortesia para um usuário da lista). */
  initial?: { email?: string | null; fullName?: string | null }
}

/**
 * Convite com acesso cortesia: libera o app sem cobrança e envia o e-mail de convite se a conta não existir.
 * Monte só quando for abrir (o formulário começa limpo a cada abertura).
 */
export function CourtesyInviteModal({ onClose, onDone, initial }: Props) {
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const plans = useAsync(() => listAllPlans(), [])
  const { register, handleSubmit, formState } = useForm<CourtesyInviteForm>({
    resolver: zodResolver(courtesyInviteSchema),
    defaultValues: { email: initial?.email ?? '', fullName: initial?.fullName ?? '', planId: '', duration: '1' },
  })

  const onSubmit = handleSubmit(async (v) => {
    setError(null)
    try {
      const r = await inviteCourtesyUser({ email: v.email, fullName: v.fullName, planId: v.planId, months: durationToMonths(v.duration) })
      toast.success(
        'Acesso cortesia liberado',
        r.invite_sent ? 'Enviamos o convite por e-mail para criar a senha.' : 'A pessoa já tem conta e pode entrar com o login dela.',
      )
      onDone()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    }
  })

  const planOptions = (plans.data ?? []).map((p) => ({ value: p.id, label: `${p.name}${p.is_active ? '' : ' (inativo)'}` }))

  return (
    <Modal
      open
      onClose={onClose}
      title="Convidar com acesso cortesia"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="courtesy-invite" loading={formState.isSubmitting}>Liberar e enviar convite</Button>
        </>
      }
    >
      <form id="courtesy-invite" onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <p className="text-sm text-ash">
          A pessoa ganha acesso completo sem nenhuma cobrança. Se ainda não tiver conta, recebe um e-mail para criar a senha. Você pode revogar a cortesia a qualquer momento.
        </p>
        <Input label="Nome" autoComplete="off" error={formState.errors.fullName?.message} {...register('fullName')} />
        <Input label="E-mail *" type="email" autoComplete="off" error={formState.errors.email?.message} {...register('email')} />
        <Select
          label="Plano liberado *"
          placeholder={plans.loading ? 'Carregando planos…' : 'Escolha o plano'}
          options={planOptions}
          error={formState.errors.planId?.message ?? (plans.error ? 'Não foi possível carregar os planos.' : undefined)}
          hint={!plans.loading && !planOptions.length ? 'Cadastre um plano em Assinaturas > Planos.' : 'Define os limites de IA da pessoa.'}
          {...register('planId')}
        />
        <Select label="Duração *" options={[...COURTESY_DURATIONS]} error={formState.errors.duration?.message} {...register('duration')} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </form>
    </Modal>
  )
}
