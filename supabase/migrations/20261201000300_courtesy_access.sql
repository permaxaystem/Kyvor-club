-- Acesso cortesia: o administrador libera o app para alguém sem cobrança.
--  * provider = 'courtesy', price_cents = 0, sem provider_subscription_id (nada é cobrado em lugar nenhum).
--  * current_period_end = fim da cortesia; NULL = sem prazo (até o admin revogar).
--  * Concessão e revogação só pelo admin (funções SECURITY DEFINER com is_admin()) e sempre auditadas.
--  * O convite por e-mail (auth.admin.inviteUserByEmail) fica na Edge Function admin-invite-user,
--    porque exige service role.

-- Assinaturas pagas continuam exigindo preço > 0; só a cortesia pode ser 0.
alter table public.subscriptions drop constraint if exists subscriptions_price_cents_check;
alter table public.subscriptions
  add constraint subscriptions_price_cents_check check (price_cents > 0 or (provider = 'courtesy' and price_cents = 0));

-- Provedores aceitos. Recria a restrição (a migration da Kiwify pode tê-la criado sem 'courtesy').
alter table public.subscriptions drop constraint if exists subscriptions_provider_check;
alter table public.subscriptions
  add constraint subscriptions_provider_check check (provider in ('mercado_pago', 'kiwify', 'courtesy'));

-- -----------------------------------------------------------------------------
-- Concede (ou substitui) a cortesia de um usuário.
-- Recusa se ele já tem assinatura PAGA com acesso vigente (evita confusão de cobrança).
-- -----------------------------------------------------------------------------
create or replace function public.admin_grant_courtesy(target uuid, plan uuid, months integer default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  sub_id uuid;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = target) then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.subscription_plans where id = plan) then
    raise exception 'Plano não encontrado.' using errcode = 'P0002';
  end if;
  if months is not null and (months < 1 or months > 36) then
    raise exception 'A duração deve ser de 1 a 36 meses.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.subscriptions s
    where s.user_id = target and s.provider <> 'courtesy'
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end >= now() - interval '1 day'))
        or (s.status in ('past_due', 'grace_period') and s.grace_until > now())
        or (s.status = 'canceled' and s.current_period_end > now())
      )
  ) then
    raise exception 'Este usuário já tem uma assinatura paga ativa.' using errcode = '23505';
  end if;

  -- Uma cortesia por vez: a anterior é encerrada e substituída pela nova.
  update public.subscriptions
     set status = 'expired', current_period_end = now(), updated_at = now()
   where user_id = target and provider = 'courtesy' and status = 'active';

  insert into public.subscriptions (user_id, plan_id, status, provider, price_cents, current_period_start, current_period_end)
  values (
    target, plan, 'active', 'courtesy', 0, now(),
    case when months is null then null else now() + make_interval(months => months) end
  )
  returning id into sub_id;

  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (auth.uid(), 'courtesy_granted', 'subscriptions', sub_id::text,
          jsonb_build_object('user_id', target, 'plan_id', plan, 'months', months));
  return sub_id;
end;
$$;
revoke all on function public.admin_grant_courtesy(uuid, uuid, integer) from public, anon;
grant execute on function public.admin_grant_courtesy(uuid, uuid, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- Revoga a cortesia vigente (o acesso termina na hora).
-- -----------------------------------------------------------------------------
create or replace function public.admin_revoke_courtesy(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.subscriptions
     set status = 'expired', current_period_end = now(), updated_at = now()
   where user_id = target and provider = 'courtesy' and status = 'active';
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'Este usuário não tem cortesia ativa.' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (auth.uid(), 'courtesy_revoked', 'profiles', target::text, '{}');
end;
$$;
revoke all on function public.admin_revoke_courtesy(uuid) from public, anon;
grant execute on function public.admin_revoke_courtesy(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Lista de usuários do admin: agora informa se o acesso atual é cortesia e até quando.
-- (Tipo de retorno mudou, então a função é recriada.)
-- -----------------------------------------------------------------------------
drop function if exists public.admin_users(text, integer, integer);
create function public.admin_users(q text default null, lim integer default 50, off integer default 0)
returns table (
  id uuid, full_name text, email text, role public.app_role, status public.account_status,
  onboarding_completed boolean, created_at timestamptz, subscription_status public.subscription_status,
  plan_name text, ai_cost_30d_usd numeric, total bigint,
  courtesy_active boolean, courtesy_until timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with filtered as (
    select p.* from public.profiles p
    where q is null or q = '' or p.full_name ilike '%' || q || '%' or p.email::text ilike '%' || q || '%'
  )
  select
    f.id, f.full_name, f.email::text, f.role, f.status, f.onboarding_completed, f.created_at,
    v.subscription_status,
    (select sp.name from public.subscriptions s join public.subscription_plans sp on sp.id = s.plan_id where s.user_id = f.id order by s.created_at desc limit 1),
    (select coalesce(sum(u.cost_usd), 0) from public.ai_usage u where u.user_id = f.id and u.created_at >= now() - interval '30 days'),
    count(*) over (),
    c.id is not null,
    c.current_period_end
  from filtered f
  left join public.v_session_profile v on v.id = f.id
  left join lateral (
    select s.id, s.current_period_end from public.subscriptions s
    where s.user_id = f.id and s.provider = 'courtesy' and s.status = 'active'
      and (s.current_period_end is null or s.current_period_end > now())
    order by s.created_at desc limit 1
  ) c on true
  order by f.created_at desc
  limit least(greatest(lim, 1), 200) offset greatest(off, 0);
end;
$$;
revoke all on function public.admin_users(text, integer, integer) from public, anon;
grant execute on function public.admin_users(text, integer, integer) to authenticated;
