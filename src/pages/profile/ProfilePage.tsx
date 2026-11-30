import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, FileHeart, LogOut, ShieldAlert, Trash2, UserRound } from 'lucide-react'
import { Button, ButtonLink, Card, CardHeader, Input, Modal, PageHeader } from '@/components/ui'
import { NotificationSettingsCard } from '@/components/notifications/NotificationSettingsCard'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { deleteMyAccount, exportMyData, updateProfileName } from '@/services/account'
import { giveHealthConsent, loadAnamnesis } from '@/services/anamnesis'
import { useSignOut } from '@/hooks/useSignOut'
import { formatDate } from '@/utils/format'

const DELETE_WORD = 'EXCLUIR'

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth()
  const toast = useToast()
  const signOut = useSignOut()
  const [name, setName] = useState(profile?.fullName ?? '')
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [consentAt, setConsentAt] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [revokeOpen, setRevokeOpen] = useState(false)

  useEffect(() => {
    if (user) loadAnamnesis(user.id).then((d) => setConsentAt(d.consentAt)).catch(() => undefined)
  }, [user])

  if (!user) return null

  const saveName = async () => {
    if (name.trim().length < 2) return toast.error('Nome inválido', 'Informe ao menos 2 caracteres.')
    setSaving(true)
    try {
      await updateProfileName(user.id, name)
      await refreshProfile()
      toast.success('Perfil atualizado')
    } catch {
      toast.error('Não foi possível salvar')
    } finally {
      setSaving(false)
    }
  }

  const doExport = async () => {
    setExporting(true)
    try {
      await exportMyData()
      toast.success('Exportação concluída', 'O arquivo JSON foi baixado.')
    } catch {
      toast.error('Falha na exportação')
    } finally {
      setExporting(false)
    }
  }

  const revoke = async () => {
    try {
      await giveHealthConsent(user.id, false)
      setConsentAt(null)
      setRevokeOpen(false)
      toast.success('Consentimento revogado', 'A personalização por IA fica suspensa até você autorizar novamente.')
    } catch {
      toast.error('Não foi possível revogar')
    }
  }

  const doDelete = async () => {
    setDeleting(true)
    try {
      await deleteMyAccount(confirmText)
      window.location.assign('/')
    } catch {
      toast.error('Não foi possível excluir a conta', 'Tente novamente ou fale com o suporte.')
      setDeleting(false)
    }
  }

  return (
    <>
      <PageHeader title="Perfil" description="Seus dados, privacidade e conta." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Dados da conta" icon={<UserRound size={18} />} />
          <div className="flex flex-col gap-4">
            <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            <Input label="E-mail" value={user.email ?? ''} disabled hint="Para alterar o e-mail, fale com o suporte." />
            <Button onClick={saveName} loading={saving} className="self-start">Salvar</Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Anamnese" subtitle="Seus dados de saúde, rotina e preferências" icon={<FileHeart size={18} />} />
          <p className="text-sm text-ash">Atualize suas informações sempre que algo mudar. Suas metas serão recalculadas automaticamente.</p>
          <ButtonLink to="/onboarding?edit=1" variant="outline" className="mt-4">Editar anamnese</ButtonLink>
        </Card>

        <NotificationSettingsCard />

        <Card>
          <CardHeader title="Privacidade (LGPD)" icon={<ShieldAlert size={18} />} />
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <p className="font-medium">Consentimento de dados de saúde</p>
              <p className="text-ash">
                {consentAt ? `Concedido em ${formatDate(consentAt, { dateStyle: 'long' })}.` : 'Não concedido. Sem ele, não personalizamos planos com seus dados de saúde.'}
              </p>
              {consentAt ? (
                <Button variant="ghost" size="sm" className="mt-2 px-0 text-danger" onClick={() => setRevokeOpen(true)}>Revogar consentimento</Button>
              ) : (
                <ButtonLink to="/onboarding?edit=1" size="sm" variant="outline" className="mt-2">Revisar e autorizar</ButtonLink>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" leftIcon={<Download size={16} />} loading={exporting} onClick={doExport}>Exportar meus dados</Button>
              <Button variant="danger" leftIcon={<Trash2 size={16} />} onClick={() => setDeleteOpen(true)}>Excluir conta</Button>
            </div>
            <p className="text-xs text-ash">
              Leia a <Link to="/privacy" className="text-lime underline">política de privacidade</Link> e os <Link to="/terms" className="text-lime underline">termos de uso</Link>.
            </p>
          </div>
        </Card>
      </div>

      <Button variant="ghost" leftIcon={<LogOut size={16} />} className="mt-6" onClick={signOut}>Sair da conta</Button>

      <Modal open={revokeOpen} onClose={() => setRevokeOpen(false)} title="Revogar consentimento" footer={<><Button variant="ghost" onClick={() => setRevokeOpen(false)}>Cancelar</Button><Button variant="danger" onClick={revoke}>Revogar</Button></>}>
        <p className="text-sm text-ash">Sem o consentimento, novas gerações de cardápio, treino e o assistente deixam de usar seus dados de saúde. Seus registros continuam salvos até você excluí-los.</p>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Excluir conta definitivamente"
        footer={<><Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancelar</Button><Button variant="danger" disabled={confirmText !== DELETE_WORD} loading={deleting} onClick={doDelete}>Excluir para sempre</Button></>}
      >
        <p className="text-sm text-ash">
          Todos os seus dados (anamnese, cardápios, treinos, fotos, conversas e histórico) serão apagados de forma permanente.
          Assinaturas ativas são canceladas. Esta ação não pode ser desfeita.
        </p>
        <Input className="mt-4" label={`Digite ${DELETE_WORD} para confirmar`} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
      </Modal>
    </>
  )
}
