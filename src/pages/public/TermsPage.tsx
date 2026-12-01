import { LegalLayout } from './LegalLayout'

export default function TermsPage() {
  return (
    <LegalLayout title="Termos de uso" updated="2026-11-30">
      <p className="rounded-xl bg-warning/10 p-3 text-warning">
        Minuta preparada pela equipe do produto. Deve ser revisada por advogado antes da publicação comercial, incluindo a razão social, o CNPJ e o foro.
      </p>
      <h2>1. O serviço</h2>
      <p>O KYVOR CLUB é uma plataforma digital de apoio a hábitos de alimentação, treino, hidratação e rotina, que usa cálculos determinísticos e inteligência artificial para sugerir planejamentos personalizados.</p>
      <h2>2. Não é serviço de saúde</h2>
      <p>O KYVOR CLUB não presta serviço médico, nutricional ou de educação física, não realiza diagnósticos e não prescreve medicamentos ou suplementos. As sugestões são informativas e não substituem a avaliação de profissionais habilitados. Procure um profissional antes de iniciar mudanças relevantes, especialmente em caso de condições de saúde, gestação, amamentação ou idade inferior a 18 anos.</p>
      <h2>3. Cadastro e conta</h2>
      <ul>
        <li>Você deve fornecer informações verdadeiras e manter sua senha em sigilo.</li>
        <li>Menores de 18 anos só podem usar a plataforma com autorização do responsável legal, e não recebem planos restritivos.</li>
        <li>Podemos suspender contas usadas de forma abusiva, automatizada ou em violação destes termos.</li>
      </ul>
      <h2>4. Assinaturas e pagamentos</h2>
      <ul>
        <li>O acesso às funcionalidades é liberado por assinatura mensal ou anual, processada pelo Mercado Pago ou pela Kiwify. Não armazenamos dados de cartão.</li>
        <li>A renovação é automática até o cancelamento, que pode ser feito a qualquer momento na área "Assinatura"; o acesso permanece até o fim do período pago.</li>
        <li>Em caso de falha de pagamento, há um período de carência informado no plano; após esse prazo o acesso é suspenso até a regularização.</li>
        <li>O direito de arrependimento de 7 dias (art. 49 do CDC) é garantido para a primeira contratação.</li>
      </ul>
      <h2>5. Uso de inteligência artificial</h2>
      <p>Respostas e planos gerados por IA podem conter imprecisões. Estimativas por foto têm margem de erro e só são registradas após sua confirmação. Alterações em planos ativos sugeridas pelo assistente exigem sua confirmação. Há limites de uso conforme o plano contratado.</p>
      <h2>6. Conteúdo e propriedade intelectual</h2>
      <p>Vídeos, textos e marca KYVOR CLUB são protegidos. O uso é pessoal e intransferível; é proibido copiar, redistribuir ou fazer engenharia reversa da plataforma.</p>
      <h2>7. Responsabilidade</h2>
      <p>Você é responsável por respeitar seus limites físicos e por informar corretamente suas condições de saúde, alergias e restrições.</p>
      <h2>8. Alterações</h2>
      <p>Estes termos podem ser atualizados; mudanças relevantes serão comunicadas no app e, quando necessário, solicitaremos novo aceite.</p>
      <h2>9. Contato</h2>
      <p>Dúvidas: canal de suporte informado no aplicativo.</p>
    </LegalLayout>
  )
}
