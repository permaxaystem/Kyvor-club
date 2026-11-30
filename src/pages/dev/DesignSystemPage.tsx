import { useState } from 'react'
import { Flame, Droplets, Beef } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  DataTable,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  ProgressRing,
  Select,
  StatCard,
} from '@/components/ui'
import { TrendChart } from '@/components/charts/TrendChart'
import { useToast } from '@/contexts/ToastContext'

/**
 * Catálogo visual do design system. Disponível SOMENTE em desenvolvimento
 * (rota /dev/design-system não existe no build de produção).
 * Os valores abaixo são exemplos de demonstração de componentes, não dados de usuários.
 */
const sample = [
  { label: 'Seg', value: 82.4 },
  { label: 'Ter', value: 82.1 },
  { label: 'Qua', value: 81.9 },
  { label: 'Qui', value: 81.6 },
  { label: 'Sex', value: 81.7 },
  { label: 'Sáb', value: 81.3 },
  { label: 'Dom', value: 81.0 },
]

export default function DesignSystemPage() {
  const [open, setOpen] = useState(false)
  const toast = useToast()
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <PageHeader title="Design system" description="Componentes reutilizáveis do KYVOR CLUB (somente desenvolvimento)." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Botões" subtitle="Variantes e estados" />
          <div className="flex flex-wrap gap-2">
            <Button>Primário</Button>
            <Button variant="secondary">Secundário</Button>
            <Button variant="outline">Contorno</Button>
            <Button variant="ghost">Fantasma</Button>
            <Button variant="danger">Excluir</Button>
            <Button loading>Salvando</Button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone="lime">Ativo</Badge>
            <Badge>Neutro</Badge>
            <Badge tone="warning">Carência</Badge>
            <Badge tone="danger">Inadimplente</Badge>
            <Badge tone="info">Info</Badge>
          </div>
        </Card>

        <Card>
          <CardHeader title="Formulários" />
          <div className="grid gap-4">
            <Input label="E-mail" type="email" placeholder="voce@exemplo.com" hint="Usaremos para login." />
            <Input label="Peso atual (kg)" error="Informe um valor entre 30 e 300" defaultValue="0" />
            <Select label="Nível de atividade" placeholder="Selecione" options={[{ value: 'sedentary', label: 'Sedentário' }, { value: 'moderate', label: 'Moderadamente ativo' }]} />
            <Checkbox label="Autorizo o tratamento dos meus dados de saúde" />
          </div>
        </Card>

        <Card>
          <CardHeader title="Indicadores" icon={<Flame size={18} />} />
          <div className="flex flex-wrap items-center gap-6">
            <ProgressRing value={1450} max={2100} label="Calorias">
              <div>
                <p className="text-xl font-bold">69%</p>
                <p className="text-[10px] uppercase text-ash">kcal</p>
              </div>
            </ProgressRing>
            <div className="flex flex-1 flex-col gap-3">
              <div>
                <div className="mb-1 flex justify-between text-xs text-ash"><span>Proteínas</span><span>90 / 140 g</span></div>
                <ProgressBar value={90} max={140} label="Proteínas" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs text-ash"><span>Água</span><span>1,5 / 2,4 L</span></div>
                <ProgressBar value={1500} max={2400} tone="info" label="Água" />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Gráfico" subtitle="Recharts" />
          <TrendChart data={sample} unit="kg" />
        </Card>

        <div className="grid grid-cols-2 gap-4">
          <StatCard label="Proteína" value="90 g" icon={<Beef size={16} />} hint="de 140 g" />
          <StatCard label="Água" value="1,5 L" icon={<Droplets size={16} />} trend={{ value: '+12%', positive: true }} />
        </div>

        <Card>
          <CardHeader title="Modal e notificações" />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setOpen(true)}>Abrir modal</Button>
            <Button variant="outline" onClick={() => toast.success('Registro salvo', 'Seu progresso foi atualizado.')}>Toast sucesso</Button>
            <Button variant="outline" onClick={() => toast.error('Falha ao salvar', 'Tente novamente.')}>Toast erro</Button>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <DataTable
          caption="Exemplo de tabela"
          rows={[{ id: '1', name: 'Arroz branco cozido', kcal: 128 }, { id: '2', name: 'Feijão carioca cozido', kcal: 76 }]}
          rowKey={(r) => r.id}
          columns={[
            { key: 'name', header: 'Alimento', cell: (r) => r.name },
            { key: 'kcal', header: 'kcal / 100 g', cell: (r) => r.kcal },
          ]}
        />
        <EmptyState icon={<Droplets />} title="Nenhum registro hoje" description="Seus registros de água aparecem aqui." />
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Confirmar alteração" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button><Button onClick={() => setOpen(false)}>Confirmar</Button></>}>
        <p className="text-sm text-ash">A IA sugeriu trocar o lanche da tarde. Deseja aplicar?</p>
      </Modal>
    </div>
  )
}
