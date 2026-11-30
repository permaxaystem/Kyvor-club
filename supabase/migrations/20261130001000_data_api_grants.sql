-- =============================================================================
-- Permissões da Data API (PostgREST) para os papéis do Supabase.
--
-- As migrations anteriores assumiam os GRANTs padrão que o Supabase dava a
-- anon/authenticated/service_role em toda tabela nova do schema public. Projetos
-- novos não recebem mais esses GRANTs automaticamente, então todo acesso pelo
-- app (e pelas Edge Functions com service_role) respondia 403 (42501).
--
-- A autorização continua sendo feita pelas políticas RLS (todas as tabelas do
-- public têm RLS; a view v_session_profile é security_invoker). Aqui só
-- restauramos o estado que as migrations esperavam, mantendo as restrições:
--   * anon: apenas SELECT em subscription_plans;
--   * profiles e notifications: UPDATE só nas colunas liberadas.
-- =============================================================================

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Restrições de coluna (iguais a 20261130000200_security.sql)
revoke update on public.profiles from authenticated;
grant update (
  full_name, avatar_path, onboarding_completed, onboarding_step, terms_accepted_at, terms_version,
  health_data_consent_at, health_data_consent_version, photo_consent_at, timezone, quiet_hours_start, quiet_hours_end
) on public.profiles to authenticated;

revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Visitantes (anon): só os planos.
revoke all on all tables in schema public from anon;
grant select on public.subscription_plans to anon;

-- Tabelas criadas por migrations futuras recebem o mesmo padrão (RLS obrigatório continua valendo).
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
