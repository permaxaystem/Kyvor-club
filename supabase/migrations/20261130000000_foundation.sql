-- =============================================================================
-- KYVOR CLUB · Migration 0000 · Fundação
-- Fase 1: apenas extensões, schema privado e utilitários genéricos.
-- As tabelas de domínio, RLS e buckets são criados na Fase 2.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

-- Schema para funções internas que não devem ser expostas pela API REST.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Atualiza automaticamente a coluna updated_at em qualquer tabela que usar o trigger.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

comment on function private.set_updated_at() is 'Trigger genérico: mantém updated_at atualizado.';
