-- Busca de alimentos por similaridade (pg_trgm), usada para mapear itens identificados em fotos
-- à biblioteca nutricional. Somente service role (Edge Functions) executa.
create or replace function public.match_foods(q text, uid uuid, lim integer default 5)
returns setof public.food_database
language sql
stable
security definer
set search_path = ''
as $$
  select f.* from public.food_database f
  where f.is_active
    and (f.owner_id is null or f.owner_id = uid)
    and (extensions.similarity(f.name, q) > 0.15 or f.name ilike '%' || q || '%')
  order by extensions.similarity(f.name, q) desc, char_length(f.name)
  limit least(greatest(lim, 1), 10);
$$;
revoke all on function public.match_foods(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.match_foods(text, uuid, integer) to service_role;
