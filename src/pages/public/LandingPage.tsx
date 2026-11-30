import { Bot, Droplets, Dumbbell, LineChart, Salad, ShieldCheck, CalendarCheck, Camera } from 'lucide-react'
import { cn } from '@/lib/cn'
import { ButtonLink, Card } from '@/components/ui'
import { PlanCard } from '@/components/billing/PlanCard'
import { FaqSection } from '@/components/billing/FaqSection'
import { useAsync } from '@/hooks/useAsync'
import { isSupabaseConfigured } from '@/lib/env'
import { listActivePlans } from '@/services/billing'

const features = [
  { icon: Salad, title: 'Cardápio semanal com IA', text: 'Planejamento alimentar de segunda a domingo, baseado em metas calculadas pelo sistema e nas suas preferências.' },
  { icon: Dumbbell, title: 'Treino personalizado', text: 'Fichas montadas para seu objetivo, nível, tempo disponível e equipamentos, com vídeos demonstrativos.' },
  { icon: LineChart, title: 'Evolução visível', text: 'Peso, medidas e fotos privadas em gráficos claros, com relatórios semanais e mensais.' },
  { icon: Droplets, title: 'Hidratação inteligente', text: 'Meta individualizada e um copo digital que enche a cada registro.' },
  { icon: CalendarCheck, title: 'Minha rotina', text: 'Checklist diário, sequência de dias e índice de consistência para criar hábitos.' },
  { icon: Bot, title: 'Assistente Claude AI', text: 'Tire dúvidas sobre sua alimentação e treino com um assistente que conhece seu plano.' },
  { icon: Camera, title: 'Refeição por foto', text: 'Fotografe o prato e receba uma estimativa de calorias para confirmar antes de salvar.' },
  { icon: ShieldCheck, title: 'Privacidade em primeiro lugar', text: 'Dados de saúde tratados como dados sensíveis, conforme a LGPD, com consentimento e controle total.' },
]

/** Capturas reais das telas do app (geradas com dados de exemplo pelos testes E2E). */
const screens = [
  { src: '/landing/mobile-painel.webp', title: 'Painel do dia', text: 'Metas, macros, água e treino de hoje em uma tela.' },
  { src: '/landing/mobile-cardapio.webp', title: 'Cardápio semanal', text: 'Refeições com quantidades e troca por outra opção.' },
  { src: '/landing/mobile-treinos.webp', title: 'Treinos', text: 'Séries, cargas sugeridas e vídeos dos exercícios.' },
  { src: '/landing/mobile-hidratacao.webp', title: 'Hidratação', text: 'Um copo digital que enche a cada registro.' },
  { src: '/landing/mobile-evolucao.webp', title: 'Evolução', text: 'Gráficos de peso e medidas ao longo do tempo.' },
]

const steps = [
  { n: '01', title: 'Conte sobre você', text: 'Responda à anamnese: rotina, objetivos, preferências e saúde.' },
  { n: '02', title: 'Receba seu plano', text: 'Metas nutricionais calculadas, cardápio e treino personalizados.' },
  { n: '03', title: 'Acompanhe e ajuste', text: 'Registre o dia a dia e veja sua evolução. O plano se adapta a você.' },
]

export default function LandingPage() {
  const plans = useAsync(() => (isSupabaseConfigured ? listActivePlans() : Promise.resolve([])), [])
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -top-32 right-0 h-[28rem] w-[28rem] rounded-full bg-lime/10 blur-3xl" />
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-4 py-20 sm:px-6 sm:py-28">
          <span className="rounded-full border border-lime/30 bg-lime-soft px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-lime">
            Performance Intelligence
          </span>
          <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            Seu assistente pessoal de <span className="text-lime">fitness, nutrição e performance</span>.
          </h1>
          <p className="max-w-2xl text-lg text-ash">
            O KYVOR CLUB usa inteligência artificial para criar planos personalizados de alimentação, treino e rotina, e acompanha sua evolução todos os dias.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to="/register" size="lg">
              Começar agora
            </ButtonLink>
            <ButtonLink to="/pricing" size="lg" variant="outline">
              Ver planos
            </ButtonLink>
          </div>
        </div>
        <div className="mx-auto hidden max-w-6xl px-4 pb-8 sm:px-6 md:block">
          <figure className="animate-slide-up overflow-hidden rounded-card border border-line bg-surface shadow-2xl shadow-lime/5">
            <div aria-hidden className="flex items-center gap-1.5 border-b border-line px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
            </div>
            <img
              src="/landing/desktop-painel.webp"
              alt="Painel do KYVOR CLUB no computador, com objetivo, peso, meta calórica, macros do dia, próxima refeição, treino e hidratação"
              width={1600}
              height={1000}
              loading="lazy"
              className="block h-auto w-full"
            />
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="screens-title">
        <h2 id="screens-title" className="text-2xl font-bold sm:text-3xl">
          Por dentro do app
        </h2>
        <p className="mt-2 max-w-2xl text-ash">Funciona no celular como um aplicativo: instale direto pelo navegador, sem loja.</p>
        <ul className="-mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
          {screens.map((s) => (
            <li key={s.src} className="w-[62%] shrink-0 snap-center sm:w-[40%] lg:w-auto">
              <figure>
                <div className="overflow-hidden rounded-[1.75rem] border-4 border-surface-2 bg-surface shadow-xl">
                  <img src={s.src} alt={`Tela ${s.title} do KYVOR CLUB no celular`} width={780} height={1688} loading="lazy" className="block h-auto w-full" />
                </div>
                <figcaption className="mt-3">
                  <span className="block font-semibold">{s.title}</span>
                  <span className="text-sm text-ash">{s.text}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-ash">Imagens ilustrativas das telas reais do app, com dados de exemplo.</p>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="features-title">
        <h2 id="features-title" className="mb-8 text-2xl font-bold sm:text-3xl">
          Tudo o que você precisa, em um só app
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, text }) => (
            <Card key={title} className="flex flex-col gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-lime-soft text-lime">
                <Icon size={20} />
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-ash">{text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="how-title">
        <h2 id="how-title" className="mb-8 text-2xl font-bold sm:text-3xl">
          Como funciona
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n}>
              <Card highlight className="h-full">
                <span className="text-3xl font-extrabold text-lime">{s.n}</span>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-ash">{s.text}</p>
              </Card>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-xs text-ash">
          O KYVOR CLUB não substitui o acompanhamento de médicos, nutricionistas ou profissionais de educação física.
        </p>
      </section>

      {!!plans.data?.length && (
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="plans-title">
          <h2 id="plans-title" className="text-2xl font-bold tracking-tight sm:text-3xl">Planos</h2>
          <div className={cn('mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3', plans.data.length === 2 && 'mx-auto max-w-4xl lg:grid-cols-2')}>
            {plans.data.map((p) => (
              <PlanCard key={p.id} plan={p} highlight={p.interval === 'yearly'} action={<ButtonLink className="w-full" to={`/register?plan=${p.id}`} variant={p.interval === 'yearly' ? 'primary' : 'outline'}>Começar agora</ButtonLink>} />
            ))}
          </div>
        </section>
      )}

      <div className="px-4 pb-16 sm:px-6">
        <FaqSection />
      </div>
    </>
  )
}
