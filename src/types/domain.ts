/**
 * Tipos das linhas do banco (snake_case, iguais às colunas das migrations).
 * Manter alinhado a supabase/migrations/*.sql.
 */
import type { ActivityLevel, Goal, MealType, Sex } from '@engine/types.ts'

export type { ActivityLevel, Goal, MealType, Sex }
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced'
export type TrainingLocation = 'gym' | 'home' | 'outdoor'
export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'glutes' | 'abs' | 'cardio' | 'mobility'
export type PlanStatus = 'draft' | 'active' | 'archived'
export type RestrictionKind = 'allergy' | 'intolerance' | 'avoid' | 'diet'
export type BillingInterval = 'monthly' | 'yearly'

export interface ProfileRow {
  id: string
  full_name: string | null
  email: string | null
  avatar_path: string | null
  role: 'member' | 'admin'
  status: 'active' | 'blocked'
  onboarding_completed: boolean
  onboarding_step: number
  terms_accepted_at: string | null
  health_data_consent_at: string | null
  health_data_consent_version: string | null
  photo_consent_at: string | null
  quiet_hours_start: string | null
  quiet_hours_end: string | null
  created_at: string
}

export interface HealthProfileRow {
  user_id: string
  birth_date: string | null
  sex: Sex | null
  height_cm: number | null
  current_weight_kg: number | null
  target_weight_kg: number | null
  profession: string | null
  work_routine: string | null
  wake_time: string | null
  sleep_time: string | null
  activity_level: ActivityLevel | null
  goals: Goal[]
  primary_goal: Goal | null
  training_experience: ExperienceLevel | null
  training_days_per_week: number | null
  training_minutes: number | null
  training_location: TrainingLocation | null
  equipment: string[]
  priority_muscles: MuscleGroup[]
  physical_limitations: string | null
  health_conditions: string[]
  health_notes: string | null
  medications: string | null
  professional_followup: string | null
  pregnant: boolean
  breastfeeding: boolean
  hydration_restriction: boolean
  requires_professional_review: boolean
  review_reasons: string[]
}

export interface FoodPreferencesRow {
  user_id: string
  meals_per_day: number | null
  meal_times: Record<string, string>
  favorite_foods: string[]
  disliked_foods: string[]
  prep_preference: 'quick' | 'elaborate' | 'mixed' | null
  budget: 'low' | 'medium' | 'high' | null
  eating_out_frequency: 'never' | 'rarely' | 'weekly' | 'often' | 'daily' | null
  difficulties: string | null
}

export interface DietaryRestrictionRow {
  id: string
  user_id: string
  kind: RestrictionKind
  item: string
  notes: string | null
}

export interface NutritionTargetsRow {
  id: string
  user_id: string
  bmr_kcal: number
  tdee_kcal: number
  target_kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  water_ml: number | null
  meal_distribution: { meal: MealType; share: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]
  method: string
  warnings: string[]
  created_at: string
}

export interface FoodRow {
  id: string
  name: string
  category: string
  reference_amount_g: number
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  fiber_g: number | null
  sodium_mg: number | null
  household_measure: string | null
  grams_per_unit: number | null
  source: 'TBCA' | 'TACO' | 'USDA' | 'label' | 'custom'
  source_code: string | null
  owner_id: string | null
  is_active: boolean
}

export interface MealItemRow {
  id: string
  meal_id: string
  user_id: string
  food_id: string | null
  name: string
  quantity_g: number
  quantity_units: number | null
  unit_label: string | null
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  sort_order: number
}

export interface MealRow {
  id: string
  meal_plan_id: string
  user_id: string
  day_of_week: number
  meal_type: MealType
  name: string
  time_hint: string | null
  instructions: string | null
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  is_favorite: boolean
  disliked: boolean
  meal_items?: MealItemRow[]
}

export interface MealPlanRow {
  id: string
  user_id: string
  status: PlanStatus
  week_start: string
  targets: { kcal: number; protein_g: number; carbs_g: number; fat_g: number }
  professional_reviewer: string | null
  professional_reviewed_at: string | null
  notes: string | null
  created_at: string
  meals?: MealRow[]
}

export interface FoodLogRow {
  id: string
  user_id: string
  log_date: string
  logged_at: string
  meal_type: MealType
  food_id: string | null
  meal_id: string | null
  name: string
  quantity_g: number
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  source: 'manual' | 'library' | 'plan' | 'photo'
}

export interface ExerciseVideoRow {
  id: string
  title: string
  storage_path: string
  category: MuscleGroup
  equipment: string[]
  description: string | null
  instructions: string | null
  difficulty: ExperienceLevel
  duration_s: number | null
  sort_order: number
  is_active: boolean
  /** Vídeo gerado por IA (scripts/generate-exercise-videos.mjs); o player exibe o aviso. */
  ai_generated?: boolean
  ai_model?: string | null
}

export interface ExerciseRow {
  id: string
  name: string
  muscle_group: MuscleGroup
  secondary_muscles: MuscleGroup[]
  equipment: string[]
  locations: TrainingLocation[]
  difficulty: ExperienceLevel
  description: string | null
  instructions: string | null
  video_id: string | null
  is_active: boolean
  exercise_videos?: ExerciseVideoRow | null
}

export interface WorkoutExerciseRow {
  id: string
  session_id: string
  exercise_id: string
  sets: number
  reps: string
  rest_s: number
  notes: string | null
  sort_order: number
  exercises?: ExerciseRow
}

export interface WorkoutSessionRow {
  id: string
  plan_id: string
  day_of_week: number | null
  name: string
  focus: string | null
  sort_order: number
  workout_exercises?: WorkoutExerciseRow[]
}

export interface WorkoutPlanRow {
  id: string
  user_id: string
  status: PlanStatus
  name: string
  goal: Goal | null
  days_per_week: number
  cardio: { sessions_per_week?: number; minutes?: number; intensity?: string; modality?: string; notes?: string }
  progression_notes: string | null
  created_at: string
  workout_sessions?: WorkoutSessionRow[]
}

export interface WorkoutLogRow {
  id: string
  user_id: string
  workout_exercise_id: string | null
  exercise_id: string
  performed_on: string
  set_number: number
  reps: number | null
  load_kg: number | null
  rpe: number | null
  completed: boolean
  notes: string | null
  created_at: string
}

export interface BodyMetricRow {
  id: string
  user_id: string
  measured_on: string
  weight_kg: number | null
  waist_cm: number | null
  abdomen_cm: number | null
  hip_cm: number | null
  chest_cm: number | null
  arm_cm: number | null
  thigh_cm: number | null
  calf_cm: number | null
  notes: string | null
}

export interface ProgressPhotoRow {
  id: string
  user_id: string
  taken_on: string
  pose: 'front' | 'side' | 'back'
  storage_path: string
  notes: string | null
}

export interface HydrationSettingsRow {
  user_id: string
  daily_goal_ml: number
  goal_source: 'default' | 'calculated' | 'custom' | 'professional'
  reminders_enabled: boolean
  reminder_interval_min: number
  reminder_start: string
  reminder_end: string
}

export interface HydrationLogRow {
  id: string
  user_id: string
  log_date: string
  logged_at: string
  amount_ml: number
}

export interface DailyTaskRow {
  id: string
  user_id: string
  title: string
  system_key: string | null
  icon: string | null
  is_active: boolean
  sort_order: number
}

export interface DailyTaskLogRow {
  id: string
  user_id: string
  task_id: string
  log_date: string
  completed_at: string
}

export interface AiConversationRow {
  id: string
  user_id: string
  title: string
  archived: boolean
  created_at: string
  updated_at: string
}

export interface ProposedAction {
  type: 'swap_meal' | 'update_hydration_goal' | 'add_daily_task'
  summary: string
  payload: Record<string, unknown>
}

export interface AiMessageRow {
  id: string
  conversation_id: string
  role: 'user' | 'assistant'
  content: string
  proposed_action: ProposedAction | null
  action_status: 'pending' | 'applied' | 'dismissed' | null
  created_at: string
}

export interface NotificationRow {
  id: string
  user_id: string
  kind: 'meal' | 'hydration' | 'workout' | 'cardio' | 'checklist' | 'weigh_in' | 'weekly_review' | 'system'
  title: string
  body: string | null
  url: string | null
  scheduled_for: string
  sent_at: string | null
  read_at: string | null
  created_at: string
}

export interface NotificationPreference {
  enabled: boolean
  times: string[]
}

export interface NotificationSettingsRow {
  user_id: string
  push_enabled: boolean
  in_app_enabled: boolean
  preferences: Partial<Record<'meals' | 'hydration' | 'workout' | 'cardio' | 'checklist' | 'weigh_in' | 'weekly_review', NotificationPreference>>
}

export interface PlanRow {
  id: string
  slug: string
  name: string
  description: string | null
  interval: BillingInterval
  price_cents: number
  currency: string
  benefits: string[]
  ai_limits: { assistant_messages_per_day?: number; food_photos_per_month?: number; plan_generations_per_month?: number }
  features: Record<string, unknown>
  trial_days: number
  promo_price_cents: number | null
  promo_ends_at: string | null
  grace_days: number
  is_active: boolean
  sort_order: number
  /** Link do checkout na Kiwify. Preenchido = plano vendido pela Kiwify; vazio = Mercado Pago. */
  kiwify_checkout_url?: string | null
}

export interface SubscriptionRow {
  id: string
  user_id: string
  plan_id: string
  coupon_id: string | null
  status: 'pending' | 'trialing' | 'active' | 'past_due' | 'grace_period' | 'canceled' | 'expired'
  /** 'courtesy' = acesso liberado pelo admin, sem cobrança. */
  provider?: 'mercado_pago' | 'kiwify' | 'courtesy'
  provider_subscription_id: string | null
  price_cents: number
  current_period_start: string | null
  current_period_end: string | null
  grace_until: string | null
  cancel_at_period_end: boolean
  canceled_at: string | null
  created_at: string
  subscription_plans?: PlanRow
}

export interface PaymentRow {
  id: string
  user_id: string | null
  subscription_id: string | null
  provider_payment_id: string
  status: 'pending' | 'approved' | 'authorized' | 'in_process' | 'rejected' | 'refunded' | 'cancelled' | 'charged_back'
  status_detail: string | null
  amount_cents: number
  currency: string
  method: string | null
  paid_at: string | null
  created_at: string
}

export interface CouponRow {
  id: string
  code: string
  description: string | null
  discount_percent: number | null
  discount_cents: number | null
  valid_from: string
  valid_until: string | null
  max_redemptions: number | null
  redemptions: number
  plan_ids: string[]
  is_active: boolean
}
