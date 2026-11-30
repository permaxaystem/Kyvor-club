-- =============================================================================
-- KYVOR CLUB · Migration 0001 · Esquema de domínio (Fase 2)
-- Tipos, tabelas, relacionamentos, índices e timestamps.
-- RLS e políticas ficam na migration 0002; Storage na 0003.
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('member', 'admin');
create type public.account_status as enum ('active', 'blocked');
create type public.sex as enum ('female', 'male');
create type public.activity_level as enum ('sedentary', 'light', 'moderate', 'very_active', 'extra_active');
create type public.goal as enum (
  'weight_loss', 'fat_loss', 'visceral_fat_reduction', 'muscle_gain', 'hypertrophy',
  'definition', 'recomposition', 'conditioning', 'health'
);
create type public.experience_level as enum ('beginner', 'intermediate', 'advanced');
create type public.training_location as enum ('gym', 'home', 'outdoor');
create type public.muscle_group as enum (
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'glutes', 'abs', 'cardio', 'mobility'
);
create type public.meal_type as enum ('breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'supper');
create type public.food_source as enum ('TBCA', 'TACO', 'USDA', 'label', 'custom');
create type public.plan_status as enum ('draft', 'active', 'archived');
create type public.billing_interval as enum ('monthly', 'yearly');
create type public.subscription_status as enum (
  'pending', 'trialing', 'active', 'past_due', 'grace_period', 'canceled', 'expired'
);
create type public.payment_status as enum (
  'pending', 'approved', 'authorized', 'in_process', 'rejected', 'refunded', 'cancelled', 'charged_back'
);
create type public.ai_feature as enum ('assistant', 'meal_plan', 'meal_swap', 'workout', 'progress', 'food_photo');
create type public.restriction_kind as enum ('allergy', 'intolerance', 'avoid', 'diet');

-- -----------------------------------------------------------------------------
-- Identidade e anamnese
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  email extensions.citext,
  avatar_path text,
  role public.app_role not null default 'member',
  status public.account_status not null default 'active',
  onboarding_completed boolean not null default false,
  onboarding_step smallint not null default 0,
  terms_accepted_at timestamptz,
  terms_version text,
  health_data_consent_at timestamptz,
  health_data_consent_version text,
  photo_consent_at timestamptz,
  timezone text not null default 'America/Sao_Paulo',
  quiet_hours_start time default '22:00',
  quiet_hours_end time default '07:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.health_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  birth_date date check (birth_date > '1900-01-01' and birth_date < current_date),
  sex public.sex,
  height_cm numeric(5,1) check (height_cm between 100 and 250),
  current_weight_kg numeric(5,1) check (current_weight_kg between 25 and 350),
  target_weight_kg numeric(5,1) check (target_weight_kg between 25 and 350),
  profession text check (char_length(profession) <= 120),
  work_routine text check (char_length(work_routine) <= 500),
  wake_time time,
  sleep_time time,
  activity_level public.activity_level,
  goals public.goal[] not null default '{}',
  primary_goal public.goal,
  training_experience public.experience_level,
  training_days_per_week smallint check (training_days_per_week between 0 and 7),
  training_minutes smallint check (training_minutes between 10 and 240),
  training_location public.training_location,
  equipment text[] not null default '{}',
  priority_muscles public.muscle_group[] not null default '{}',
  physical_limitations text check (char_length(physical_limitations) <= 1000),
  health_conditions text[] not null default '{}',
  health_notes text check (char_length(health_notes) <= 1000),
  medications text check (char_length(medications) <= 1000),
  professional_followup text check (char_length(professional_followup) <= 500),
  pregnant boolean not null default false,
  hydration_restriction boolean not null default false,
  breastfeeding boolean not null default false,
  requires_professional_review boolean not null default false,
  review_reasons text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.food_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  meals_per_day smallint check (meals_per_day between 2 and 8),
  meal_times jsonb not null default '{}',
  favorite_foods text[] not null default '{}',
  disliked_foods text[] not null default '{}',
  disliked_meals text[] not null default '{}',
  prep_preference text check (prep_preference in ('quick', 'elaborate', 'mixed')),
  budget text check (budget in ('low', 'medium', 'high')),
  eating_out_frequency text check (eating_out_frequency in ('never', 'rarely', 'weekly', 'often', 'daily')),
  difficulties text check (char_length(difficulties) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.dietary_restrictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.restriction_kind not null,
  item text not null check (char_length(item) between 1 and 120),
  notes text check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, kind, item)
);
create index on public.dietary_restrictions (user_id);

-- -----------------------------------------------------------------------------
-- Comercial
-- -----------------------------------------------------------------------------
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 80),
  description text,
  interval public.billing_interval not null,
  price_cents integer not null check (price_cents > 0),
  currency text not null default 'BRL',
  benefits text[] not null default '{}',
  -- Limites por plano. Chaves: assistant_messages_per_day, food_photos_per_month, plan_generations_per_month
  ai_limits jsonb not null default '{"assistant_messages_per_day": 30, "food_photos_per_month": 30, "plan_generations_per_month": 8}',
  features jsonb not null default '{}',
  trial_days smallint not null default 0 check (trial_days between 0 and 60),
  promo_price_cents integer check (promo_price_cents > 0),
  promo_ends_at timestamptz,
  grace_days smallint not null default 5 check (grace_days between 0 and 30),
  is_active boolean not null default false,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code extensions.citext not null unique check (code::text ~ '^[A-Za-z0-9_-]{3,30}$'),
  description text,
  discount_percent smallint check (discount_percent between 1 and 100),
  discount_cents integer check (discount_cents > 0),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  max_redemptions integer check (max_redemptions > 0),
  redemptions integer not null default 0,
  plan_ids uuid[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((discount_percent is null) <> (discount_cents is null))
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null references public.subscription_plans (id),
  coupon_id uuid references public.coupons (id),
  status public.subscription_status not null default 'pending',
  provider text not null default 'mercado_pago',
  provider_subscription_id text unique,
  price_cents integer not null check (price_cents > 0),
  current_period_start timestamptz,
  current_period_end timestamptz,
  grace_until timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.subscriptions (user_id, created_at desc);
create index on public.subscriptions (status);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  provider text not null default 'mercado_pago',
  provider_payment_id text not null unique,
  status public.payment_status not null,
  status_detail text,
  amount_cents integer not null,
  currency text not null default 'BRL',
  method text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payments (user_id, created_at desc);
create index on public.payments (status);

-- Idempotência de webhooks: o mesmo evento nunca é processado duas vezes.
create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_key text not null,
  topic text,
  resource_id text,
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_key)
);

-- -----------------------------------------------------------------------------
-- Nutrição
-- -----------------------------------------------------------------------------
create table public.food_database (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  category text not null,
  reference_amount_g numeric(7,2) not null default 100 check (reference_amount_g > 0),
  kcal numeric(7,2) not null check (kcal >= 0),
  protein_g numeric(7,2) not null check (protein_g >= 0),
  carbs_g numeric(7,2) not null check (carbs_g >= 0),
  fat_g numeric(7,2) not null check (fat_g >= 0),
  fiber_g numeric(7,2) check (fiber_g >= 0),
  sodium_mg numeric(8,2) check (sodium_mg >= 0),
  household_measure text,
  grams_per_unit numeric(7,2) check (grams_per_unit > 0),
  source public.food_source not null,
  source_code text,
  source_version text,
  -- null = catálogo oficial; preenchido = alimento personalizado do usuário
  owner_id uuid references auth.users (id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (owner_id is not null or source <> 'custom')
);
create index food_database_name_trgm on public.food_database using gin (name extensions.gin_trgm_ops);
create index on public.food_database (category);
create index on public.food_database (owner_id);
create unique index food_database_source_code on public.food_database (source, source_code) where source_code is not null;

create table public.nutrition_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  bmr_kcal integer not null,
  tdee_kcal integer not null,
  target_kcal integer not null,
  protein_g integer not null,
  carbs_g integer not null,
  fat_g integer not null,
  water_ml integer,
  meal_distribution jsonb not null default '[]',
  method text not null,
  warnings text[] not null default '{}',
  is_current boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.nutrition_targets (user_id, created_at desc);
create unique index nutrition_targets_one_current on public.nutrition_targets (user_id) where is_current;

create table public.ai_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  feature public.ai_feature not null,
  model text not null,
  status text not null check (status in ('success', 'error', 'rejected')),
  output jsonb,
  error_code text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(12,6) not null default 0,
  latency_ms integer,
  created_at timestamptz not null default now()
);
create index on public.ai_generations (user_id, created_at desc);

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.plan_status not null default 'draft',
  week_start date not null,
  targets jsonb not null,
  ai_generation_id uuid references public.ai_generations (id) on delete set null,
  professional_reviewer text,
  professional_reviewed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.meal_plans (user_id, week_start desc);
create unique index meal_plans_one_active on public.meal_plans (user_id) where status = 'active';

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null references public.meal_plans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 1 and 7), -- 1 = segunda
  meal_type public.meal_type not null,
  name text not null,
  time_hint text,
  instructions text,
  kcal numeric(7,1) not null default 0,
  protein_g numeric(6,1) not null default 0,
  carbs_g numeric(6,1) not null default 0,
  fat_g numeric(6,1) not null default 0,
  is_favorite boolean not null default false,
  disliked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meal_plan_id, day_of_week, meal_type)
);
create index on public.meals (user_id);

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  food_id uuid references public.food_database (id) on delete set null,
  name text not null,
  quantity_g numeric(7,1) not null check (quantity_g > 0),
  quantity_units numeric(6,2),
  unit_label text,
  kcal numeric(7,1) not null default 0,
  protein_g numeric(6,1) not null default 0,
  carbs_g numeric(6,1) not null default 0,
  fat_g numeric(6,1) not null default 0,
  sort_order smallint not null default 0
);
create index on public.meal_items (meal_id);
create index on public.meal_items (user_id);

create table public.food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null default (now() at time zone 'America/Sao_Paulo')::date,
  logged_at timestamptz not null default now(),
  meal_type public.meal_type not null,
  food_id uuid references public.food_database (id) on delete set null,
  meal_id uuid references public.meals (id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  quantity_g numeric(7,1) not null check (quantity_g > 0 and quantity_g <= 5000),
  kcal numeric(7,1) not null check (kcal >= 0 and kcal <= 10000),
  protein_g numeric(6,1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6,1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6,1) not null default 0 check (fat_g >= 0),
  source text not null default 'manual' check (source in ('manual', 'library', 'plan', 'photo')),
  created_at timestamptz not null default now()
);
create index on public.food_logs (user_id, log_date desc);

-- -----------------------------------------------------------------------------
-- Treino e vídeos
-- -----------------------------------------------------------------------------
create table public.exercise_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  storage_path text not null unique,
  category public.muscle_group not null,
  equipment text[] not null default '{}',
  description text,
  instructions text,
  difficulty public.experience_level not null default 'beginner',
  duration_s integer check (duration_s > 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.exercise_videos (category, sort_order);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 120),
  muscle_group public.muscle_group not null,
  secondary_muscles public.muscle_group[] not null default '{}',
  equipment text[] not null default '{}',
  locations public.training_location[] not null default '{gym}',
  difficulty public.experience_level not null default 'beginner',
  description text,
  instructions text,
  video_id uuid references public.exercise_videos (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.exercises (muscle_group);

create table public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.plan_status not null default 'draft',
  name text not null,
  goal public.goal,
  days_per_week smallint not null check (days_per_week between 1 and 7),
  cardio jsonb not null default '{}',
  progression_notes text,
  ai_generation_id uuid references public.ai_generations (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.workout_plans (user_id, created_at desc);
create unique index workout_plans_one_active on public.workout_plans (user_id) where status = 'active';

-- Dia de treino da ficha (ex.: "Treino A · Peito e tríceps")
create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.workout_plans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_of_week smallint check (day_of_week between 1 and 7),
  name text not null,
  focus text,
  sort_order smallint not null default 0
);
create index on public.workout_sessions (plan_id);
create index on public.workout_sessions (user_id);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  sets smallint not null check (sets between 1 and 10),
  reps text not null check (char_length(reps) <= 20),
  rest_s smallint not null check (rest_s between 0 and 600),
  notes text,
  sort_order smallint not null default 0
);
create index on public.workout_exercises (session_id);
create index on public.workout_exercises (user_id);

create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_exercise_id uuid references public.workout_exercises (id) on delete set null,
  exercise_id uuid not null references public.exercises (id),
  performed_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  set_number smallint not null check (set_number between 1 and 20),
  reps smallint check (reps between 0 and 200),
  load_kg numeric(6,2) check (load_kg between 0 and 1000),
  rpe smallint check (rpe between 1 and 10),
  completed boolean not null default true,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index on public.workout_logs (user_id, performed_on desc);
create index on public.workout_logs (user_id, exercise_id, performed_on desc);

-- -----------------------------------------------------------------------------
-- Evolução, hidratação e rotina
-- -----------------------------------------------------------------------------
create table public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  measured_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  weight_kg numeric(5,1) check (weight_kg between 25 and 350),
  waist_cm numeric(5,1) check (waist_cm between 30 and 250),
  abdomen_cm numeric(5,1) check (abdomen_cm between 30 and 250),
  hip_cm numeric(5,1) check (hip_cm between 30 and 250),
  chest_cm numeric(5,1) check (chest_cm between 30 and 250),
  arm_cm numeric(5,1) check (arm_cm between 10 and 100),
  thigh_cm numeric(5,1) check (thigh_cm between 20 and 150),
  calf_cm numeric(5,1) check (calf_cm between 15 and 80),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index on public.body_metrics (user_id, measured_on desc);

create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  taken_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  pose text not null default 'front' check (pose in ('front', 'side', 'back')),
  storage_path text not null unique,
  notes text check (char_length(notes) <= 300),
  created_at timestamptz not null default now()
);
create index on public.progress_photos (user_id, taken_on desc);

create table public.hydration_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  daily_goal_ml integer not null default 2000 check (daily_goal_ml between 500 and 6000),
  goal_source text not null default 'default' check (goal_source in ('default', 'calculated', 'custom', 'professional')),
  reminders_enabled boolean not null default false,
  reminder_interval_min smallint not null default 90 check (reminder_interval_min between 30 and 240),
  reminder_start time not null default '08:00',
  reminder_end time not null default '21:00',
  updated_at timestamptz not null default now()
);

create table public.hydration_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null default (now() at time zone 'America/Sao_Paulo')::date,
  logged_at timestamptz not null default now(),
  amount_ml integer not null check (amount_ml between 10 and 3000)
);
create index on public.hydration_logs (user_id, log_date desc);

create table public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  system_key text,
  icon text,
  is_active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, system_key)
);
create index on public.daily_tasks (user_id);

create table public.daily_task_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null references public.daily_tasks (id) on delete cascade,
  log_date date not null,
  completed_at timestamptz not null default now(),
  unique (task_id, log_date)
);
create index on public.daily_task_logs (user_id, log_date desc);

-- -----------------------------------------------------------------------------
-- IA
-- -----------------------------------------------------------------------------
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Nova conversa' check (char_length(title) <= 120),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ai_conversations (user_id, updated_at desc);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 20000),
  proposed_action jsonb,
  action_status text check (action_status in ('pending', 'applied', 'dismissed')),
  created_at timestamptz not null default now()
);
create index on public.ai_messages (conversation_id, created_at);

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  feature public.ai_feature not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(12,6) not null default 0,
  latency_ms integer,
  status text not null check (status in ('success', 'error', 'limited', 'rejected')),
  error_code text,
  created_at timestamptz not null default now()
);
create index on public.ai_usage (user_id, feature, created_at desc);
create index on public.ai_usage (created_at desc);

-- -----------------------------------------------------------------------------
-- Notificações, administração e auditoria
-- -----------------------------------------------------------------------------
create table public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  push_enabled boolean not null default false,
  in_app_enabled boolean not null default true,
  -- { "meals": {"enabled": true, "times": ["07:30","12:00"]}, "hydration": {...}, ... }
  preferences jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('meal', 'hydration', 'workout', 'cardio', 'checklist', 'weigh_in', 'weekly_review', 'system')),
  title text not null,
  body text,
  url text,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (scheduled_for) where sent_at is null;

create table public.admin_settings (
  key text primary key check (key ~ '^[a-z0-9_.]{2,60}$'),
  value jsonb not null,
  description text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.educational_materials (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  body text not null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);
create index on public.audit_logs (entity, entity_id);

-- -----------------------------------------------------------------------------
-- Triggers de updated_at
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'health_profiles', 'food_preferences', 'subscription_plans', 'coupons', 'subscriptions',
    'payments', 'food_database', 'meal_plans', 'meals', 'exercise_videos', 'exercises', 'workout_plans',
    'hydration_settings', 'ai_conversations', 'notification_settings', 'educational_materials'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t
    );
  end loop;
end $$;
