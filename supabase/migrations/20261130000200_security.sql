-- =============================================================================
-- KYVOR CLUB · Migration 0002 · Segurança (Fase 2)
-- Funções de autorização, RLS em todas as tabelas, privilégios por coluna,
-- criação automática de perfil, auditoria, view de sessão e funções LGPD.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Autorização
-- -----------------------------------------------------------------------------
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid and p.role = 'admin' and p.status = 'active'
  );
$$;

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
        s.status in ('active', 'trialing')
        or (s.status in ('past_due', 'grace_period') and s.grace_until > now())
      )
  );
$$;

revoke all on function public.is_admin(uuid) from public, anon;
revoke all on function public.has_active_subscription(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;
grant execute on function public.has_active_subscription(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Auditoria
-- -----------------------------------------------------------------------------
create or replace function private.audit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec_id text;
begin
  rec_id := coalesce(
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
    (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'key'
  );
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    rec_id,
    case when tg_op = 'UPDATE'
      then jsonb_build_object('changed', (
        select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(to_jsonb(new)) k
        where to_jsonb(new) -> k is distinct from to_jsonb(old) -> k and k <> 'updated_at'
      ))
      else '{}'::jsonb end
  );
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['subscription_plans', 'coupons', 'exercise_videos', 'exercises', 'admin_settings', 'educational_materials'] loop
    execute format(
      'create trigger audit after insert or update or delete on public.%I for each row execute function private.audit_change()', t
    );
  end loop;
end $$;

-- Mudanças de função/status no perfil são auditadas.
create or replace function private.audit_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role or new.status is distinct from old.status then
    insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
    values (auth.uid(), 'privilege_change', 'profiles', new.id::text,
      jsonb_build_object('role', jsonb_build_array(old.role, new.role), 'status', jsonb_build_array(old.status, new.status)));
  end if;
  return new;
end;
$$;
create trigger audit_privileges after update on public.profiles
  for each row execute function private.audit_profile_privileges();

-- -----------------------------------------------------------------------------
-- Novo usuário: perfil + configurações padrão + checklist inicial
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), new.email);

  insert into public.hydration_settings (user_id) values (new.id);
  insert into public.notification_settings (user_id) values (new.id);

  insert into public.daily_tasks (user_id, title, system_key, icon, sort_order) values
    (new.id, 'Acordar no horário', 'wake_up', 'sunrise', 1),
    (new.id, 'Beber água', 'water', 'droplets', 2),
    (new.id, 'Fazer cardio', 'cardio', 'heart-pulse', 3),
    (new.id, 'Treinar', 'workout', 'dumbbell', 4),
    (new.id, 'Seguir a alimentação', 'diet', 'salad', 5),
    (new.id, 'Consumir proteínas', 'protein', 'beef', 6),
    (new.id, 'Realizar as refeições', 'meals', 'utensils', 7),
    (new.id, 'Dormir no horário', 'sleep', 'moon', 8),
    (new.id, 'Organizar a rotina', 'plan_day', 'calendar-check', 9);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- View de sessão (usada pelos guards do frontend)
-- -----------------------------------------------------------------------------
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
      else s.status
    end
    from public.subscriptions s
    where s.user_id = p.id
    order by (s.status in ('active', 'trialing', 'grace_period', 'past_due')) desc, s.created_at desc
    limit 1
  ) as subscription_status
from public.profiles p;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'health_profiles', 'food_preferences', 'dietary_restrictions', 'subscription_plans', 'coupons',
    'subscriptions', 'payments', 'webhook_events', 'food_database', 'nutrition_targets', 'ai_generations',
    'meal_plans', 'meals', 'meal_items', 'food_logs', 'exercise_videos', 'exercises', 'workout_plans',
    'workout_sessions', 'workout_exercises', 'workout_logs', 'body_metrics', 'progress_photos',
    'hydration_settings', 'hydration_logs', 'daily_tasks', 'daily_task_logs', 'ai_conversations', 'ai_messages',
    'ai_usage', 'notification_settings', 'push_subscriptions', 'notifications', 'admin_settings',
    'educational_materials', 'audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Tabelas 100% do usuário: CRUD apenas nos próprios registros; admin pode ler.
do $$
declare t text;
begin
  foreach t in array array[
    'dietary_restrictions', 'food_logs', 'body_metrics', 'progress_photos', 'hydration_logs',
    'daily_tasks', 'daily_task_logs', 'push_subscriptions', 'workout_logs'
  ] loop
    execute format('create policy "own_select" on public.%I for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()))', t);
    execute format('create policy "own_insert" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own_update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own_delete" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Tabelas 1:1 por usuário (chave = user_id): leitura/escrita do próprio registro.
do $$
declare t text;
begin
  foreach t in array array['health_profiles', 'food_preferences', 'hydration_settings', 'notification_settings'] loop
    execute format('create policy "own_select" on public.%I for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()))', t);
    execute format('create policy "own_insert" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own_update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Planos gerados (dieta/treino): usuário lê, edita e apaga os seus; criação via Edge Function (service role)
-- ou pelo próprio usuário (ex.: ajustes manuais).
do $$
declare t text;
begin
  foreach t in array array['meal_plans', 'meals', 'meal_items', 'workout_plans', 'workout_sessions', 'workout_exercises', 'nutrition_targets'] loop
    execute format('create policy "own_select" on public.%I for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()))', t);
    execute format('create policy "own_update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own_delete" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;
-- Itens de refeição e exercícios da ficha podem ser inseridos pelo dono (substituições manuais),
-- desde que o pai pertença ao mesmo usuário.
create policy "own_insert" on public.meal_items for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.meals m where m.id = meal_id and m.user_id = (select auth.uid())));
create policy "own_insert" on public.workout_exercises for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid())));

-- Perfis
create policy "own_select" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "own_update" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

-- Usuário comum só altera colunas não privilegiadas. role/status só via função admin.
revoke update on public.profiles from authenticated;
grant update (
  full_name, avatar_path, onboarding_completed, onboarding_step, terms_accepted_at, terms_version,
  health_data_consent_at, health_data_consent_version, photo_consent_at, timezone, quiet_hours_start, quiet_hours_end
) on public.profiles to authenticated;

create or replace function public.admin_set_user_access(target uuid, new_role public.app_role, new_status public.account_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if target = auth.uid() and (new_role <> 'admin' or new_status <> 'active') then
    raise exception 'Um administrador não pode remover o próprio acesso.' using errcode = '22023';
  end if;
  update public.profiles set role = new_role, status = new_status where id = target;
end;
$$;
revoke all on function public.admin_set_user_access(uuid, public.app_role, public.account_status) from public, anon;
grant execute on function public.admin_set_user_access(uuid, public.app_role, public.account_status) to authenticated;

-- Comercial: planos ativos são públicos (página de preços); gestão só admin.
create policy "anon_read_active" on public.subscription_plans for select to anon using (is_active);
create policy "read_active" on public.subscription_plans for select to authenticated
  using (is_active or (select public.is_admin()));
create policy "admin_write" on public.subscription_plans for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "admin_all" on public.coupons for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Assinaturas e pagamentos: usuário só lê os próprios; escrita exclusiva do backend (service role).
create policy "own_select" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "own_select" on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "admin_select" on public.webhook_events for select to authenticated using ((select public.is_admin()));

-- Biblioteca de alimentos: catálogo oficial legível; alimentos personalizados só do dono.
create policy "read_catalog_or_own" on public.food_database for select to authenticated
  using ((owner_id is null and is_active) or owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "insert_own_custom" on public.food_database for insert to authenticated
  with check ((owner_id = (select auth.uid()) and source = 'custom') or (select public.is_admin()));
create policy "update_own_or_admin" on public.food_database for update to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()))
  with check ((owner_id = (select auth.uid()) and source = 'custom') or (select public.is_admin()));
create policy "delete_own_or_admin" on public.food_database for delete to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin()));

-- Exercícios e vídeos: leitura para autenticados; escrita só admin.
create policy "read_active" on public.exercises for select to authenticated using (is_active or (select public.is_admin()));
create policy "admin_write" on public.exercises for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "read_active" on public.exercise_videos for select to authenticated using (is_active or (select public.is_admin()));
create policy "admin_write" on public.exercise_videos for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- IA: conversas e mensagens do próprio usuário. Mensagens são escritas pela Edge Function.
create policy "own_select" on public.ai_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy "own_insert" on public.ai_conversations for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own_update" on public.ai_conversations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_delete" on public.ai_conversations for delete to authenticated using (user_id = (select auth.uid()));
create policy "own_select" on public.ai_messages for select to authenticated using (user_id = (select auth.uid()));
create policy "own_select" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "own_select" on public.ai_generations for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Notificações: usuário lê e marca como lida.
create policy "own_select" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "own_update" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own_delete" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Administração
create policy "admin_all" on public.admin_settings for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "read_published" on public.educational_materials for select to authenticated using (is_published or (select public.is_admin()));
create policy "admin_write" on public.educational_materials for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin_select" on public.audit_logs for select to authenticated using ((select public.is_admin()));

-- Visitantes (anon) não acessam nada além dos planos ativos.
revoke all on all tables in schema public from anon;
grant select on public.subscription_plans to anon;

-- -----------------------------------------------------------------------------
-- LGPD: exportação dos dados do próprio usuário
-- -----------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'health_profile', (select to_jsonb(h) from public.health_profiles h where h.user_id = uid),
    'food_preferences', (select to_jsonb(f) from public.food_preferences f where f.user_id = uid),
    'dietary_restrictions', (select coalesce(jsonb_agg(d), '[]') from public.dietary_restrictions d where d.user_id = uid),
    'nutrition_targets', (select coalesce(jsonb_agg(n), '[]') from public.nutrition_targets n where n.user_id = uid),
    'meal_plans', (select coalesce(jsonb_agg(m), '[]') from public.meal_plans m where m.user_id = uid),
    'meals', (select coalesce(jsonb_agg(m), '[]') from public.meals m where m.user_id = uid),
    'meal_items', (select coalesce(jsonb_agg(m), '[]') from public.meal_items m where m.user_id = uid),
    'food_logs', (select coalesce(jsonb_agg(f), '[]') from public.food_logs f where f.user_id = uid),
    'custom_foods', (select coalesce(jsonb_agg(f), '[]') from public.food_database f where f.owner_id = uid),
    'workout_plans', (select coalesce(jsonb_agg(w), '[]') from public.workout_plans w where w.user_id = uid),
    'workout_sessions', (select coalesce(jsonb_agg(w), '[]') from public.workout_sessions w where w.user_id = uid),
    'workout_exercises', (select coalesce(jsonb_agg(w), '[]') from public.workout_exercises w where w.user_id = uid),
    'workout_logs', (select coalesce(jsonb_agg(w), '[]') from public.workout_logs w where w.user_id = uid),
    'body_metrics', (select coalesce(jsonb_agg(b), '[]') from public.body_metrics b where b.user_id = uid),
    'progress_photos', (select coalesce(jsonb_agg(p), '[]') from public.progress_photos p where p.user_id = uid),
    'hydration_settings', (select to_jsonb(h) from public.hydration_settings h where h.user_id = uid),
    'hydration_logs', (select coalesce(jsonb_agg(h), '[]') from public.hydration_logs h where h.user_id = uid),
    'daily_tasks', (select coalesce(jsonb_agg(d), '[]') from public.daily_tasks d where d.user_id = uid),
    'daily_task_logs', (select coalesce(jsonb_agg(d), '[]') from public.daily_task_logs d where d.user_id = uid),
    'ai_conversations', (select coalesce(jsonb_agg(c), '[]') from public.ai_conversations c where c.user_id = uid),
    'ai_messages', (select coalesce(jsonb_agg(m), '[]') from public.ai_messages m where m.user_id = uid),
    'notification_settings', (select to_jsonb(n) from public.notification_settings n where n.user_id = uid),
    'subscriptions', (select coalesce(jsonb_agg(s), '[]') from public.subscriptions s where s.user_id = uid),
    'payments', (select coalesce(jsonb_agg(p), '[]') from public.payments p where p.user_id = uid)
  );
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- -----------------------------------------------------------------------------
-- Controle de uso de IA (consultado pelas Edge Functions)
-- -----------------------------------------------------------------------------
create or replace function public.ai_usage_count(uid uuid, feat public.ai_feature, since timestamptz)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.ai_usage u
  where u.user_id = uid and u.feature = feat and u.created_at >= since and u.status in ('success', 'error');
$$;
revoke all on function public.ai_usage_count(uuid, public.ai_feature, timestamptz) from public, anon, authenticated;
grant execute on function public.ai_usage_count(uuid, public.ai_feature, timestamptz) to service_role;
