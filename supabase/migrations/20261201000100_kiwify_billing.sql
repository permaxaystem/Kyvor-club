-- Kiwify como provedor de assinaturas (alternativa ao Mercado Pago, por plano).
--  * kiwify_checkout_url: link do checkout do produto/plano na Kiwify. Preenchido = o plano é vendido
--    pela Kiwify; vazio = segue no Mercado Pago. Só aceita links https de pay.kiwify.com.br.
--  * user_id_by_email: usada SOMENTE pelo webhook (service_role) para vincular uma compra cujo
--    rastreio (sck) não veio, pelo e-mail do comprador.

alter table public.subscription_plans
  add column kiwify_checkout_url text
  check (kiwify_checkout_url is null or kiwify_checkout_url ~ '^https://pay\.kiwify\.com\.br/[A-Za-z0-9_-]{3,64}/?$');

alter table public.subscriptions
  add constraint subscriptions_provider_check check (provider in ('mercado_pago', 'kiwify'));

alter table public.payments
  add constraint payments_provider_check check (provider in ('mercado_pago', 'kiwify'));

create index if not exists subscriptions_provider_pending_idx
  on public.subscriptions (user_id, provider) where status = 'pending';

create or replace function public.user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
$$;
revoke all on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;
