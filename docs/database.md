# Banco de dados · KYVOR CLUB

> Fase 1: apenas a migration de fundação (`20261130000000_foundation.sql`) com extensões (`pgcrypto`, `citext`), schema `private` e o trigger `private.set_updated_at()`.
> As tabelas abaixo são criadas na **Fase 2**.

## Convenções
- Chave primária `id uuid default gen_random_uuid()`.
- Toda tabela de usuário tem `user_id uuid not null references auth.users(id) on delete cascade` e índice em `user_id`.
- `created_at timestamptz default now()`, `updated_at` mantido por `private.set_updated_at()`.
- RLS habilitado em **todas** as tabelas do schema `public`. Políticas separadas por operação.
- Funções `SECURITY DEFINER` sempre com `set search_path = ''` e nomes totalmente qualificados.
- Nada de dados sensíveis em colunas de texto livre de log.

## Tabelas planejadas (Fase 2)

| Grupo | Tabelas |
|---|---|
| Identidade | `profiles` (role, onboarding, consentimentos), `health_profiles`, `food_preferences`, `dietary_restrictions` |
| Comercial | `subscription_plans`, `subscriptions`, `payments` (+ cupons e eventos de webhook para idempotência) |
| Nutrição | `food_database` (fonte obrigatória: TBCA/TACO/personalizado), `meal_plans`, `meals`, `meal_items`, `food_logs` |
| Treino | `exercises`, `exercise_videos`, `workout_plans`, `workout_sessions`, `workout_logs` |
| Evolução | `body_metrics`, `progress_photos` |
| Hábitos | `hydration_logs`, `daily_tasks`, `daily_task_logs` |
| IA | `ai_conversations`, `ai_messages`, `ai_generations`, `ai_usage` |
| Sistema | `notifications`, `admin_settings`, `audit_logs` |

## Padrões de RLS
- Usuário: `using (user_id = (select auth.uid()))` para select/update/delete; `with check` igual no insert.
- Admin: função `public.is_admin(uid uuid)` lendo `profiles.role`. Usuário nunca pode alterar o próprio `role`.
- Conteúdo de catálogo (alimentos, exercícios, planos ativos): leitura para autenticados, escrita só admin.
- Pagamentos e assinaturas: leitura do próprio usuário; escrita **somente** pelo service role (webhook).

## Storage (Fase 2)
- `progress-photos` (privado): caminho `<user_id>/<arquivo>`, políticas por prefixo.
- `exercise-videos` (privado): leitura por assinantes ativos via URL assinada; escrita admin.
- `meal-photos` (privado): uploads temporários para análise por IA.

## LGPD
- Consentimento de dados de saúde com data/versão do termo.
- Exportação (JSON) de todos os dados do usuário e exclusão em cascata da conta.
