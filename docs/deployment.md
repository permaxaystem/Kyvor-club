# Deploy · KYVOR CLUB

## Frontend na Vercel
1. Importar o repositório na Vercel (framework detectado: Vite). `vercel.json` já define build, rewrites de SPA e headers de segurança (HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy).
2. *Settings > Environment Variables* (Production e Preview): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_URL`, `VITE_MERCADO_PAGO_PUBLIC_KEY`, `VITE_VAPID_PUBLIC_KEY`.
3. *Settings > Domains*: adicionar o domínio próprio e configurar o DNS conforme indicado (A/CNAME). A Vercel emite o certificado HTTPS automaticamente.
4. Atualizar no Supabase (*Auth > URL Configuration*) e em `ALLOWED_ORIGINS` o domínio final.

## Backend no Supabase
```bash
supabase link --project-ref <ref>
supabase db push                       # migrations
supabase secrets set --env-file ./supabase/.env.production   # arquivo local, fora do git
supabase functions deploy              # todas as Edge Functions
```

## Checklist antes de publicar (Fase 10)
- `npm run check` e `npm run test:e2e` verdes.
- Testes de isolamento RLS executados contra o banco.
- Termos de uso e política de privacidade revisados por advogado.
- Webhook do Mercado Pago testado em sandbox.
- Lighthouse PWA/Performance/Accessibility.
