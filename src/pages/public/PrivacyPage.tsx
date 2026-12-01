import { LegalLayout } from './LegalLayout'

export default function PrivacyPage() {
  return (
    <LegalLayout title="Política de privacidade" updated="2026-11-30">
      <p className="rounded-xl bg-warning/10 p-3 text-warning">
        Minuta preparada conforme a LGPD (Lei 13.709/2018). Deve ser revisada por advogado e completada com a identificação do controlador e do encarregado (DPO) antes da publicação.
      </p>
      <h2>1. Dados que coletamos</h2>
      <ul>
        <li><strong>Cadastro:</strong> nome, e-mail e senha (armazenada com hash pelo provedor de autenticação).</li>
        <li><strong>Dados de saúde (sensíveis):</strong> idade, sexo, peso, altura, medidas, condições de saúde, medicamentos (opcional), gestação/amamentação, restrições alimentares, fotos de progresso e de refeições.</li>
        <li><strong>Uso do app:</strong> registros de alimentação, treino, hidratação, rotina e conversas com o assistente.</li>
        <li><strong>Pagamentos:</strong> status e valores das transações. Dados de cartão ficam exclusivamente com o processador do pagamento (Mercado Pago ou Kiwify).</li>
      </ul>
      <h2>2. Finalidades e bases legais</h2>
      <ul>
        <li>Prestação do serviço contratado (execução de contrato).</li>
        <li>Dados de saúde: tratados somente com seu <strong>consentimento específico e destacado</strong> (art. 11, I), para calcular metas e personalizar planos.</li>
        <li>Fotos de progresso: armazenadas apenas com seu consentimento, em área privada.</li>
        <li>Prevenção a fraudes e segurança (legítimo interesse) e obrigações legais e fiscais.</li>
      </ul>
      <h2>3. Compartilhamento</h2>
      <ul>
        <li><strong>Supabase</strong> (infraestrutura de banco de dados, autenticação e armazenamento).</li>
        <li><strong>Anthropic</strong> (processamento por IA dos dados estritamente necessários para gerar respostas; não utilizados para treinar modelos, conforme os termos comerciais da API).</li>
        <li><strong>Mercado Pago</strong> e <strong>Kiwify</strong> (pagamentos) e <strong>Vercel</strong> (hospedagem).</li>
      </ul>
      <p>Não vendemos dados pessoais. Pode haver transferência internacional para esses operadores, com as salvaguardas previstas na LGPD.</p>
      <h2>4. Segurança</h2>
      <p>Isolamento por usuário no banco de dados (Row Level Security), armazenamento privado de arquivos com links temporários, criptografia em trânsito (HTTPS), segredos apenas no servidor, logs sem conteúdo sensível e registro de auditoria de ações administrativas. Dados de saúde não ficam em cache compartilhado do aplicativo.</p>
      <h2>5. Seus direitos</h2>
      <ul>
        <li>Confirmar e acessar seus dados, e <strong>exportá-los</strong> em formato JSON pelo Perfil.</li>
        <li>Corrigir dados pela edição da anamnese.</li>
        <li><strong>Revogar o consentimento</strong> de dados de saúde a qualquer momento.</li>
        <li><strong>Excluir sua conta</strong> e todos os dados associados pelo Perfil.</li>
      </ul>
      <h2>6. Retenção</h2>
      <p>Mantemos os dados enquanto a conta estiver ativa. Após a exclusão, os dados pessoais são apagados, exceto registros financeiros que a lei exige guardar.</p>
      <h2>7. Contato do encarregado</h2>
      <p>A ser informado pelo controlador antes da publicação.</p>
    </LegalLayout>
  )
}
