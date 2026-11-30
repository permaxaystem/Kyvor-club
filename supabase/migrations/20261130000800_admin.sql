-- Funções do painel administrativo. Todas verificam is_admin() internamente
-- (SECURITY DEFINER), retornam somente dados agregados ou cadastrais (nunca dados de saúde).

create or replace function public.admin_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  with active_subs as (
    select s.*, p.interval from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
    where (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end >= now() - interval '1 day'))
       or (s.status in ('past_due', 'grace_period') and s.grace_until > now())
       or (s.status = 'canceled' and s.current_period_end > now())
  )
  select jsonb_build_object(
    'users_total', (select count(*) from public.profiles),
    'users_new_30d', (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    'users_blocked', (select count(*) from public.profiles where status = 'blocked'),
    'subscribers_active', (select count(distinct user_id) from active_subs where status in ('active', 'canceled')),
    'subscribers_trialing', (select count(distinct user_id) from active_subs where status = 'trialing'),
    'subscribers_grace', (select count(distinct user_id) from active_subs where status in ('past_due', 'grace_period')),
    'mrr_cents', (select coalesce(sum(case when interval = 'yearly' then price_cents / 12.0 else price_cents end), 0)::bigint from active_subs where status in ('active', 'past_due', 'grace_period') and not cancel_at_period_end),
    'cancellations_30d', (select count(*) from public.subscriptions where canceled_at >= now() - interval '30 days'),
    'revenue_30d_cents', (select coalesce(sum(amount_cents), 0) from public.payments where status in ('approved', 'authorized') and coalesce(paid_at, created_at) >= now() - interval '30 days'),
    'payments_failed_30d', (select count(*) from public.payments where status in ('rejected', 'charged_back') and created_at >= now() - interval '30 days'),
    'webhooks_failed', (select count(*) from public.webhook_events where status = 'failed'),
    'ai_calls_30d', (select count(*) from public.ai_usage where created_at >= now() - interval '30 days' and status = 'success'),
    'ai_cost_30d_usd', (select coalesce(sum(cost_usd), 0) from public.ai_usage where created_at >= now() - interval '30 days'),
    'ai_cost_today_usd', (select coalesce(sum(cost_usd), 0) from public.ai_usage where created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'ai_errors_30d', (select count(*) from public.ai_usage where created_at >= now() - interval '30 days' and status in ('error', 'rejected')),
    'signups_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'n', (select count(*) from public.profiles p where (p.created_at at time zone 'America/Sao_Paulo')::date = d::date)) order by d), '[]')
      from generate_series((now() at time zone 'America/Sao_Paulo')::date - 29, (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') d
    ),
    'revenue_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'cents', (select coalesce(sum(amount_cents), 0) from public.payments pm where pm.status in ('approved', 'authorized') and (coalesce(pm.paid_at, pm.created_at) at time zone 'America/Sao_Paulo')::date = d::date)) order by d), '[]')
      from generate_series((now() at time zone 'America/Sao_Paulo')::date - 29, (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') d
    ),
    'ai_by_feature', (
      select coalesce(jsonb_agg(jsonb_build_object('feature', feature, 'calls', calls, 'cost_usd', cost, 'errors', errors)), '[]') from (
        select feature, count(*) filter (where status = 'success') calls, coalesce(sum(cost_usd), 0) cost, count(*) filter (where status in ('error', 'rejected')) errors
        from public.ai_usage where created_at >= now() - interval '30 days' group by feature order by 3 desc
      ) x
    )
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_metrics() from public, anon;
grant execute on function public.admin_metrics() to authenticated;

create or replace function public.admin_users(q text default null, lim integer default 50, off integer default 0)
returns table (
  id uuid, full_name text, email text, role public.app_role, status public.account_status,
  onboarding_completed boolean, created_at timestamptz, subscription_status public.subscription_status,
  plan_name text, ai_cost_30d_usd numeric, total bigint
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
    count(*) over ()
  from filtered f
  left join public.v_session_profile v on v.id = f.id
  order by f.created_at desc
  limit least(greatest(lim, 1), 200) offset greatest(off, 0);
end;
$$;
revoke all on function public.admin_users(text, integer, integer) from public, anon;
grant execute on function public.admin_users(text, integer, integer) to authenticated;
