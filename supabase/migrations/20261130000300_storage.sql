-- =============================================================================
-- KYVOR CLUB · Migration 0003 · Storage (Fase 2)
-- Todos os buckets são PRIVADOS. Acesso via políticas por prefixo de pasta
-- (<user_id>/arquivo) e URLs assinadas de curta duração.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('progress-photos', 'progress-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('meal-photos', 'meal-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('exercise-videos', 'exercise-videos', false, 209715200, array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Arquivos pessoais: cada usuário só acessa a própria pasta.
create policy "personal_select" on storage.objects for select to authenticated
  using (bucket_id in ('progress-photos', 'meal-photos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "personal_insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('progress-photos', 'meal-photos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "personal_update" on storage.objects for update to authenticated
  using (bucket_id in ('progress-photos', 'meal-photos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "personal_delete" on storage.objects for delete to authenticated
  using (bucket_id in ('progress-photos', 'meal-photos', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Vídeos de exercícios: leitura por assinantes ativos; escrita apenas admin.
create policy "videos_select_subscribers" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-videos' and (select public.has_active_subscription()));
create policy "videos_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-videos' and (select public.is_admin()));
create policy "videos_admin_update" on storage.objects for update to authenticated
  using (bucket_id = 'exercise-videos' and (select public.is_admin()));
create policy "videos_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-videos' and (select public.is_admin()));
