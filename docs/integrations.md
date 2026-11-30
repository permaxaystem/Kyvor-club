# Integrações e credenciais · KYVOR CLUB

Nenhuma credencial foi inventada. Abaixo, o que precisa ser configurado e onde.

## Supabase · necessário a partir da Fase 2
1. Criar projeto em https://supabase.com (região recomendada: São Paulo, `sa-east-1`).
2. *Project Settings > API*: copiar **Project URL** e **anon public key** para `.env.local`:
   ```
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   ```
3. Vincular o CLI: `supabase link --project-ref <ref>` e aplicar migrations: `supabase db push`.
4. *Authentication > URL Configuration*: Site URL = domínio do app; Redirect URLs: `/reset-password`, `/onboarding`.
5. `SUPABASE_SERVICE_ROLE_KEY` **nunca** vai para o frontend (as Edge Functions já recebem automaticamente).

## Anthropic (Claude API) · Fases 4, 5 e 7
- Criar chave em https://console.anthropic.com → `supabase secrets set ANTHROPIC_API_KEY=...`
- Modelo padrão: `ANTHROPIC_MODEL` (configurável depois pelo admin).
- Chamadas apenas pelas Edge Functions, com saída JSON validada, limite de tokens, registro de uso e custo.

## Mercado Pago · Fase 8
- Painel de desenvolvedor > Suas integrações > Credenciais.
- `VITE_MERCADO_PAGO_PUBLIC_KEY` (pública) no `.env.local`/Vercel.
- `supabase secrets set MERCADO_PAGO_ACCESS_TOKEN=... MERCADO_PAGO_WEBHOOK_SECRET=...`
- Webhook: `https://<ref>.supabase.co/functions/v1/payment-webhook` (eventos de pagamento e assinatura).

## Web Push (VAPID) · Fase 6
- `npx web-push generate-vapid-keys`
- Pública em `VITE_VAPID_PUBLIC_KEY`; privada em `supabase secrets set VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:...`

## CORS
- `supabase secrets set ALLOWED_ORIGINS=https://seu-dominio.com.br,http://localhost:5173`

## Status

| Integração | Status na Fase 1 |
|---|---|
| Supabase client | Preparado (`src/lib/supabase.ts`); aguarda URL/anon key |
| Edge Functions | Estrutura e utilitários compartilhados prontos; endpoints respondem `501` até suas fases |
| Claude API | Aguarda `ANTHROPIC_API_KEY` (Fase 4+) |
| Mercado Pago | Aguarda credenciais (Fase 8) |
| Web Push | Aguarda chaves VAPID (Fase 6) |
