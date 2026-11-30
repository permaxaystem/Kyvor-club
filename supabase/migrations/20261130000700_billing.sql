-- Acesso por assinatura: alinhado à view de sessão.
--  * active/trialing valem até o fim do período (+1 dia de tolerância para atraso de webhook);
--  * past_due/grace_period valem até grace_until (carência);
--  * cancelada com período pago ainda vigente mantém o acesso até o fim.
create or replace function public.has_active_subscription(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin(uid) or exists (
    select 1 from public.subscriptions s
    where s.user_id = uid
      and (
        (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end >= now() - interval '1 day'))
        or (s.status in ('past_due', 'grace_period') and s.grace_until > now())
        or (s.status = 'canceled' and s.current_period_end > now())
      )
  );
$$;

create or replace view public.v_session_profile
with (security_invoker = true)
as
select
  p.id,
  p.full_name,
  p.role,
  p.status,
  p.onboarding_completed,
  (
    select case
      when s.status in ('past_due', 'grace_period') and s.grace_until > now() then 'grace_period'::public.subscription_status
      when s.status in ('past_due', 'grace_period') then 'past_due'::public.subscription_status
      when s.status in ('active', 'trialing') and s.current_period_end is not null and s.current_period_end < now() - interval '1 day'
        then 'expired'::public.subscription_status
      when s.status = 'canceled' and s.current_period_end > now() then 'active'::public.subscription_status
      else s.status
    end
    from public.subscriptions s
    where s.user_id = p.id
    order by
      (s.status in ('active', 'trialing', 'grace_period', 'past_due') or (s.status = 'canceled' and s.current_period_end > now())) desc,
      s.created_at desc
    limit 1
  ) as subscription_status
from public.profiles p;

-- Resgate atômico de cupom (somente servidor).
create or replace function public.redeem_coupon(cid uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare ok boolean;
begin
  update public.coupons set redemptions = redemptions + 1
  where id = cid and is_active and (max_redemptions is null or redemptions < max_redemptions)
  returning true into ok;
  return coalesce(ok, false);
end;
$$;
revoke all on function public.redeem_coupon(uuid) from public, anon, authenticated;
grant execute on function public.redeem_coupon(uuid) to service_role;
