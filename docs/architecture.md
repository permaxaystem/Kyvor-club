# Arquitetura · KYVOR CLUB

## Visão geral

```
┌──────────────────────────── Navegador / PWA ────────────────────────────┐
│ React + Vite (SPA)                                                      │
│  ├─ Área pública (landing, planos, termos, privacidade)                 │
│  ├─ Área do assinante (/dashboard, /nutrition, /workouts, ...)          │
│  └─ Painel administrativo (/admin/*)                                     │
│ Service Worker: só app shell estático (sem dados de saúde em cache)     │
└───────────────┬─────────────────────────────────────┬───────────────────┘
                │ supabase-js (anon key + JWT)        │ functions.invoke (JWT)
                ▼                                     ▼
┌──────────── Supabase ─────────────────────────────────────────────────────┐
│ Auth (e-mail/senha, PKCE)   Postgres + RLS   Storage (buckets privados)   │
│ Edge Functions (Deno):                                                    │
│   claude-assistant · generate-meal-plan · generate-workout ·              │
│   analyze-progress · estimate-food · manage-subscription ·                │
│   send-notification · payment-webhook (sem JWT, valida x-signature)       │
└───────────────┬───────────────────────────────┬──────────────────────────┘
                ▼                               ▼
         Claude API (Anthropic)          Mercado Pago (assinaturas)
```

### Princípios
1. **Backend é a fonte da verdade.** RLS e Edge Functions decidem acesso; o frontend só melhora a UX.
2. **Segredos nunca no navegador.** Anthropic, Mercado Pago e service role ficam em `supabase secrets`.
3. **Cálculo determinístico, IA para linguagem.** Metas nutricionais são calculadas por código testado; a IA monta cardápios e explicações a partir desses números, com saída JSON validada.
4. **Padrão seguro.** Sem perfil carregado, sem assinatura confirmada ou sem consentimento: negar.
5. **LGPD por padrão.** Dados de saúde são sensíveis: consentimento específico, exportação e exclusão.

## Frontend

| Camada | Pasta | Responsabilidade |
|---|---|---|
| Rotas | `src/routes` | Mapa de rotas com `lazy()` e guards `RequireAccess` / `GuestOnly` |
| Layouts | `src/layouts` | Public, Auth, App (sidebar desktop + bottom nav mobile), Admin |
| Páginas | `src/pages/<módulo>` | Uma por rota |
| Design system | `src/components/ui` | Button, Card, Input/Select/Textarea/Checkbox, ProgressBar/Ring, Modal, StatCard, DataTable, EmptyState, Badge, Spinner, Logo, PageHeader |
| Gráficos | `src/components/charts` | Wrappers do Recharts no padrão visual |
| Estado global | `src/contexts` | `AuthContext` (sessão + perfil), `ToastContext` |
| Serviços | `src/services` | Supabase e Edge Functions (`invokeEdgeFunction`) |
| Regras puras | `src/lib`, `src/utils`, `src/validations` | Acesso, env, formatação pt-BR, schemas Zod |

### Proteção de rotas

| Rotas | Requisitos |
|---|---|
| `/`, `/pricing`, `/terms`, `/privacy` | nenhum |
| `/login`, `/register`, `/forgot-password` | visitante (logado vai para `/dashboard`) |
| `/reset-password` | link de recuperação |
| `/onboarding`, `/profile`, `/subscription` | autenticado |
| `/dashboard`, `/nutrition/*`, `/workouts/*`, `/hydration`, `/evolution`, `/routine`, `/assistant` | autenticado + anamnese concluída + assinatura ativa (`active`, `trialing`, `grace_period`) |
| `/admin/*` | autenticado + `role = admin` (verificado também no backend) |

A lógica está em `src/lib/access.ts` (`decideAccess`) e é coberta por testes unitários e de integração.

### PWA
- `public/manifest.webmanifest` + ícones (`any` e `maskable`).
- `vite-plugin-pwa` gera `sw.js` (Workbox) com precache do app shell e `runtimeCaching: []`.
- Atualização com confirmação (`PwaUpdatePrompt`), sem trocar a versão no meio de uma ação.

## Backend (Edge Functions)

Envelope comum (`supabase/functions/_shared`):
- `handler.ts`: CORS/preflight, só `POST`, tratamento de erros padronizado e log de latência.
- `http.ts`: formato `{ ok, data } | { ok: false, error }`, `readJson` com limite de tamanho.
- `supabase.ts`: `requireUser` (valida JWT), `requireAdmin` (consulta `is_admin` no banco), clientes user/admin.
- `env.ts`: `requireSecret` responde 503 claro quando falta credencial.
- `logger.ts`: logs JSON sem dados sensíveis.

## Roadmap

| Fase | Escopo | Status |
|---|---|---|
| 1 | Fundação e arquitetura | ✅ concluída |
| 2 | Banco de dados e segurança (tabelas, RLS, buckets, testes de isolamento) | ✅ concluída |
| 3 | Autenticação e anamnese (cadastro, login, recuperação, onboarding, consentimento) | ✅ concluída |
| 4 | Motor nutricional e cardápio (cálculos, biblioteca TBCA/TACO, cardápio IA, lista de compras) | ✅ concluída |
| 5 | Treinamento e biblioteca de vídeos | ✅ concluída |
| 6 | Dashboard, hidratação, evolução, rotina e notificações | ✅ concluída |
| 7 | Assistente Claude AI e análise de refeição por foto | ✅ concluída |
| 8 | Assinaturas e pagamentos (Mercado Pago, landing de vendas, planos) | ✅ concluída |
| 9 | Painel administrativo | ✅ concluída |
| 10 | PWA final, testes completos e publicação | ✅ concluída |
