# Deploy · KYVOR CLUB

Passo a passo para colocar o KYVOR CLUB em produção. Nenhuma credencial vem no código: cada chave abaixo é criada por você no painel do provedor.

## 1. Supabase (banco, Auth, Storage, Edge Functions)

1. Crie o projeto em https://supabase.com (região recomendada: São Paulo, `sa-east-1`).
2. Vincule e aplique as migrations (tabelas, RLS, buckets privados, funções, biblioteca de 60 exercícios e configurações padrão):
   ```bash
   supabase link --project-ref <PROJECT_REF>
   supabase db push
   ```
3. *Authentication > URL Configuration*: **Site URL** = domínio do app; **Redirect URLs**: `https://<domínio>/reset-password`, `https://<domínio>/onboarding` e `https://<domínio>/auth/confirm`.
   *Authentication > Emails > Invite user*: cole o conteúdo de `supabase/templates/invite.html` (assunto sugerido: "Seu acesso ao KYVOR CLUB está liberado"). Esse modelo é usado pelo botão **Convidar usuário** do painel (acesso cortesia); sem ele, o link padrão do Supabase não abre a sessão no app, que usa o fluxo PKCE. Para enviar mais que poucos e-mails por hora, configure um SMTP próprio em *Authentication > Emails > SMTP Settings*.
4. Segredos das Edge Functions (use um arquivo local fora do git, ex.: `supabase/.env.production`, com as chaves da seção *BACKEND* do `.env.example`):
   ```bash
   supabase secrets set --env-file ./supabase/.env.production
   ```
5. Deploy das funções (o `config.toml` já desliga a verificação de JWT apenas em `payment-webhook`, que valida a assinatura do Mercado Pago, e `send-notification`, que valida `x-cron-secret` ou o JWT do usuário):
   ```bash
   supabase functions deploy
   ```

## 2. Biblioteca de alimentos (obrigatória para gerar cardápios)

O cardápio só usa alimentos com fonte oficial. Com menos de 30 alimentos ativos, a geração responde `409` com uma mensagem clara.

```bash
node scripts/import-foods.mjs --source TACO --version "4a edicao 2011" --file taco.csv > supabase/foods_taco.sql
psql "$DATABASE_URL" -f supabase/foods_taco.sql     # ou cole no SQL Editor
```
O cabeçalho do CSV esperado está documentado no topo de `scripts/import-foods.mjs`. Alimentos avulsos podem ser cadastrados em *Admin > Alimentos* (fonte obrigatória).

## 3. Primeiro administrador

Cadastre-se normalmente pelo app e, no SQL Editor do Supabase:
```sql
update public.profiles set role = 'admin' where email = 'seu-email@dominio.com';
```
A mudança fica registrada em `audit_logs`. Depois disso, outros administradores são promovidos pelo próprio painel (*Admin > Usuários*).

## 4. Planos e preços

Em *Admin > Assinaturas > Planos*, crie os planos (valor em reais, intervalo, dias de teste, carência, benefícios e limites de IA). A landing page e a página de planos leem só planos ativos.

### Acesso cortesia (sem cobrança)

Em *Admin > Usuários*, **Convidar usuário** libera o app para um e-mail sem cobrar nada: escolha o plano (define os limites de IA) e a duração (1, 3, 6 ou 12 meses, ou sem prazo). Se a pessoa ainda não tem conta, recebe o e-mail de convite para criar a senha e aceitar os termos; se já tem, o acesso vale na hora. Na lista, **Liberar cortesia** e **Revogar cortesia** fazem o mesmo para contas existentes. Tudo fica em `audit_logs` (`courtesy_granted`/`courtesy_revoked`). A cortesia não entra no MRR (valor zero) e não é aceita para quem já tem assinatura paga ativa.

## 5. Mercado Pago

1. *Suas integrações > Credenciais*: copie o **Access Token** (`MERCADO_PAGO_ACCESS_TOKEN`) e a **Public Key** (`VITE_MERCADO_PAGO_PUBLIC_KEY`).
2. *Webhooks*: URL `https://<PROJECT_REF>.supabase.co/functions/v1/payment-webhook`, eventos **Planos e assinaturas** e **Pagamentos**. Copie a **assinatura secreta** para `MERCADO_PAGO_WEBHOOK_SECRET`.
3. Teste em sandbox com usuários de teste antes de trocar para as credenciais de produção.

### 5.1 Kiwify (opcional, por plano)

Para vender um plano pela Kiwify, siga [kiwify.md](kiwify.md): produto de assinatura, webhook `kiwify-webhook`, chave de API e os segredos `KIWIFY_*` no Supabase. Depois cole o link do checkout no plano em *Admin > Assinaturas > Planos*.

## 6. Lembretes (Web Push + agendador)

1. `npx web-push generate-vapid-keys` → `VAPID_PUBLIC_KEY`/`VITE_VAPID_PUBLIC_KEY` (mesma chave pública) e `VAPID_PRIVATE_KEY`; defina `VAPID_SUBJECT=mailto:...`.
2. Gere `CRON_SECRET` (`openssl rand -hex 32`) e configure nas Edge Functions.
3. Ative as extensões `pg_cron` e `pg_net`, crie os dois segredos no Vault e rode `supabase/cron.sql` uma vez no SQL Editor (instruções no topo do arquivo). O disparo roda a cada 15 minutos, respeita horário de silêncio e remove inscrições expiradas.

## 7. Frontend na Vercel

1. Importe o repositório (framework Vite). `vercel.json` já define build, rewrites de SPA e headers de segurança.
2. *Settings > Environment Variables* (Production e Preview): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_URL`, `VITE_MERCADO_PAGO_PUBLIC_KEY`, `VITE_VAPID_PUBLIC_KEY`.
3. *Settings > Domains*: adicione o domínio e configure o DNS. O HTTPS é automático.
4. Atualize `APP_URL` e `ALLOWED_ORIGINS` nas Edge Functions com o domínio final.

## Checklist antes de publicar

- [ ] `npm run check` e `npm run test:e2e` verdes.
- [ ] Biblioteca TACO/TBCA importada e cardápio gerado com um usuário de teste.
- [ ] Checkout, webhook, cancelamento e reativação testados no sandbox do Mercado Pago.
- [ ] Notificação de teste recebida (Perfil > Notificações > Enviar teste) em Android e iPhone (app instalado).
- [ ] Orçamento global de IA definido em *Admin > Inteligência artificial*.
- [ ] Termos de uso e política de privacidade revisados por um advogado (LGPD, dados de saúde).
- [ ] Lighthouse (PWA, Performance, Acessibilidade) no domínio final.
