# CLAUDE.md · KYVOR CLUB

Regras permanentes para qualquer sessão do Claude Code neste repositório.
Idioma do produto e da comunicação com o dono: **português brasileiro**.

## Produto
SaaS PWA de fitness, nutrição e performance com IA. Slogan: *Performance Intelligence*.
Três ambientes: área do assinante, painel administrativo, backend/serviços inteligentes.

## Processo (obrigatório)
- Desenvolvimento em 10 fases (ver `docs/architecture.md#roadmap`). **Ao final de cada fase:** informar o que foi feito, arquivos criados, rodar testes, verificar erros, documentar pendências e **aguardar validação** antes de avançar.
- Nunca remover funcionalidades existentes. Nunca substituir integrações reais por simulações.
- **Nunca inventar chaves de API.** Integração sem credencial: deixar preparada, listar no `.env.example` e documentar em `docs/integrations.md`.
- Funcionalidade só é "concluída" depois de testada. Nada de botões sem função.
- Nada de dados fictícios em produção. Exemplos visuais só em `/dev/*` (rota inexistente no build de produção) e no build separado de demonstração (`demo/`, `npm run build:demo`), que nunca vai para produção.
- Antes de entregar: `npm run check` (typecheck + lint + testes unitários/integração + build). E2E: `npm run test:e2e`.

## Stack
- Frontend: React 19, Vite, TypeScript estrito, Tailwind CSS v4 (tema em `src/index.css`), React Router, React Hook Form + Zod, Recharts, lucide-react.
- Backend: Supabase (Postgres, Auth, Storage, Edge Functions em Deno, RLS, webhooks).
- IA: Claude API (Anthropic) **somente** pelas Edge Functions. Respostas em JSON validado com Zod.
- Pagamentos: Mercado Pago (assinaturas mensais/anuais, webhooks idempotentes).
- Testes: Vitest (+ Testing Library) e Playwright. Deploy: Vercel.

## Arquitetura de pastas
- `src/components/ui`: design system (sem lógica de negócio). Exportar via `src/components/ui/index.ts`.
- `src/components/layout`: Sidebar, BottomNav, placeholders, prompts de PWA.
- `src/layouts`: Public, Auth, App (assinante), Admin.
- `src/pages/<módulo>`: uma página por rota, `export default`, carregada com `lazy()` em `src/routes/router.tsx`.
- `src/services`: acesso a Supabase/Edge Functions. Componentes não chamam `supabase` diretamente.
- `src/lib`: infraestrutura (env, supabase, access, navigation, cn).
- `src/validations`: schemas Zod compartilhados.
- `supabase/migrations`: SQL versionado `YYYYMMDDHHMMSS_descricao.sql`. Nunca editar migration já aplicada; criar nova.
- `supabase/functions/<nome>`: uma Edge Function por pasta; utilitários em `_shared/`.
- Alias `@/` = `src/`.

## Segurança (inegociável)
- **RLS em toda tabela com dado de usuário.** Padrão: `user_id = auth.uid()`. Admin via função `public.is_admin(uid)` (SECURITY DEFINER, `search_path = ''`).
- Guards do frontend (`src/lib/access.ts`) são só UX. A autorização real está no banco e nas Edge Functions (`requireUser`, `requireAdmin`). Padrão: **negar** quando faltar informação.
- Segredos (`ANTHROPIC_API_KEY`, `MERCADO_PAGO_*`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`) **apenas** em `supabase secrets`. Nunca com prefixo `VITE_`.
- Dados de saúde = dados pessoais sensíveis (LGPD art. 11). Exigem consentimento específico registrado. Nunca em logs, nunca em cache do Service Worker.
- Logs: apenas IDs, status e métricas (`_shared/logger.ts`). Nunca conteúdo de mensagens, e-mail, token ou payload.
- Buckets de Storage privados (fotos de progresso, vídeos) com URLs assinadas de curta duração.
- Assinatura só é ativada por webhook validado (x-signature) **e** consulta direta à API do Mercado Pago. Nunca pelo retorno do frontend. Webhooks idempotentes. Nunca armazenar dados de cartão.
- Entradas validadas com Zod no frontend **e** no backend. Limite de tamanho de corpo (`readJson`).
- Redirects internos via `safeRedirectPath` (anti open redirect).

## Regras de IA
- Cálculos nutricionais são **determinísticos no backend** (Mifflin-St Jeor etc.). A IA só usa os números calculados.
- Proibido à IA: diagnosticar, prescrever medicamentos, recomendar substâncias, propor dietas perigosamente restritivas, ignorar alergias/contraindicações.
- Sem dietas restritivas para menores, gestantes, lactantes ou casos que exigem avaliação clínica.
- A IA sugere; alterações em planos ativos exigem confirmação do usuário.
- Toda chamada registra tokens, custo, latência e status em `ai_usage`/`ai_generations`. Limites por plano.
- Estimativas por foto exigem confirmação do usuário e avisam a margem de erro. Nunca estimar % de gordura por foto.

## Design system
- Cores: grafite `#101312` (`graphite`), lima `#B4E66A` (`lime`), verde escuro `#263820` (`forest`), branco, cinza `#858D88` (`ash`). Superfícies: `surface`, `surface-2`, `line`.
- Dark mode padrão (`<html class="dark">`). Mobile-first: navegação inferior < `lg`, sidebar ≥ `lg`.
- Cards `rounded-card`, indicadores circulares (`ProgressRing`), barras (`ProgressBar`), animações suaves (`animate-fade-in`, `animate-slide-up`), respeitar `prefers-reduced-motion`.
- Acessibilidade: labels associados, `aria-invalid`, `role="progressbar"`, foco visível.
- Textos da interface em pt-BR; números/datas com `src/utils/format.ts` (fuso America/Sao_Paulo).

## PWA
- Manifest em `public/manifest.webmanifest`; SW próprio em `src/sw/sw.ts` (`vite-plugin-pwa`, injectManifest): precache do app shell + Web Push.
- O SW cacheia **somente** o app shell estático. Nenhuma resposta de API/Supabase em cache.
- Atualização de versão com confirmação do usuário (`PwaUpdatePrompt`).

## Comandos
```
npm run dev          # desenvolvimento (http://localhost:5173)
npm run check        # typecheck + lint + testes + build
npm run test:e2e     # Playwright (PW_CHROME_CHANNEL=chrome para usar o Chrome instalado)
# Fluxos do app (tests/e2e/app-*.spec.ts) rodam num build separado (dist-e2e) apontado para o
# projeto fictício kyvor-e2e, com respostas simuladas por page.route em tests/e2e/support.
# Esses dados são SÓ de teste: nunca importe tests/e2e/support no código do app.
supabase start       # stack local (requer Docker + Supabase CLI)
supabase db reset    # aplica migrations + seed localmente
supabase functions serve
```
