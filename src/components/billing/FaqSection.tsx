const FAQ = [
  { q: 'O KYVOR substitui nutricionista, médico ou educador físico?', a: 'Não. O KYVOR organiza sua rotina com recomendações automatizadas e seguras, mas não faz diagnóstico nem prescrição. Em caso de condição de saúde, gestação, amamentação ou uso de medicamentos, procure acompanhamento profissional.' },
  { q: 'Como as calorias e os macros são calculados?', a: 'Por um motor determinístico (equação de Mifflin-St Jeor e fator de atividade), com limites mínimos de segurança. Os valores dos alimentos vêm de tabelas oficiais de composição (TACO/TBCA). A IA monta as refeições, mas não define os números.' },
  { q: 'Posso cancelar quando quiser?', a: 'Sim. O cancelamento interrompe as próximas cobranças e você mantém o acesso até o fim do período já pago. Assinaturas pelo Mercado Pago são canceladas na tela Assinatura; pela Kiwify, no link “Gerenciar assinatura” do e-mail da compra.' },
  { q: 'Meus dados de saúde estão seguros?', a: 'Seus dados ficam em banco com controle de acesso por usuário, fotos em área privada e nada de saúde é armazenado em cache. Você pode exportar ou excluir sua conta a qualquer momento, conforme a LGPD.' },
  { q: 'Quais formas de pagamento são aceitas?', a: 'As oferecidas no checkout seguro do nosso parceiro de pagamentos (Mercado Pago ou Kiwify) para assinaturas recorrentes. O pagamento acontece no ambiente do parceiro e o KYVOR não recebe dados do cartão.' },
  { q: 'O que acontece se um pagamento falhar?', a: 'Você entra em um período de carência e é avisado para atualizar o pagamento. Se a cobrança não for regularizada até o fim da carência, o acesso é suspenso até a renovação.' },
]

export function FaqSection() {
  return (
    <section className="mx-auto mt-16 max-w-3xl" aria-labelledby="faq-title">
      <h2 id="faq-title" className="text-center text-2xl font-bold tracking-tight">Perguntas frequentes</h2>
      <div className="mt-6 divide-y divide-line rounded-card border border-line bg-surface">
        {FAQ.map((f) => (
          <details key={f.q} className="group p-5">
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              <span className="flex items-center justify-between gap-3">
                {f.q}
                <span className="text-lime transition group-open:rotate-45">+</span>
              </span>
            </summary>
            <p className="mt-3 text-sm text-ash">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
