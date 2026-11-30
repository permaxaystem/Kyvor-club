# KYVOR CLUB

**Performance Intelligence.** Plataforma SaaS (PWA) de fitness, nutrição, emagrecimento e performance com inteligência artificial.

> Status: **Fase 1 concluída** (fundação e arquitetura). Veja o roadmap em [`docs/architecture.md`](docs/architecture.md#roadmap).

## Stack
React 19 · Vite · TypeScript · Tailwind CSS v4 · React Router · React Hook Form · Zod · Recharts · Supabase (Postgres, Auth, Storage, Edge Functions, RLS) · Claude API · Mercado Pago · Vitest · Playwright · Vercel.

## Começando

Pré-requisitos: Node.js 22+, npm. Para o backend local: Docker e [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
npm install
cp .env.example .env.local   # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:5173
```

Sem as variáveis do Supabase o app abre normalmente nas páginas públicas e mostra **"Configuração pendente"** nas áreas protegidas.

Catálogo de componentes (somente em desenvolvimento): http://localhost:5173/dev/design-system

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Type check + build de produção (gera o Service Worker) |
| `npm run preview` | Serve o build localmente |
| `npm run typecheck` | Verificação de tipos |
| `npm run lint` | Lint (oxlint) |
| `npm test` | Testes unitários e de integração (Vitest) |
| `npm run test:e2e` | Testes end-to-end (Playwright, desktop e mobile) |
| `npm run check` | Tudo acima, exceto E2E |

## Estrutura

```
kyvor-club/
├── public/            manifest, ícones, favicon
├── src/
│   ├── components/    ui/ (design system), layout/, charts/
│   ├── contexts/      AuthContext, ToastContext
│   ├── hooks/  lib/  services/  types/  utils/  validations/
│   ├── layouts/       Public, Auth, App (assinante), Admin
│   ├── pages/         auth, onboarding, dashboard, nutrition, workouts, hydration,
│   │                  evolution, routine, assistant, subscription, profile, admin, public
│   └── routes/        router + guards
├── supabase/          config.toml, migrations/, functions/, seed.sql
├── tests/             unit/, integration/, e2e/
└── docs/              architecture, database, integrations, deployment
```

## Documentação
- [Arquitetura e roadmap](docs/architecture.md)
- [Banco de dados](docs/database.md)
- [Integrações e credenciais](docs/integrations.md)
- [Deploy](docs/deployment.md)
- [Regras para o Claude Code](CLAUDE.md)
