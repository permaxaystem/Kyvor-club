/**
 * DADOS DE TESTE E2E — usados só pelo Playwright com um backend simulado
 * (`page.route`). Nunca são carregados pelo app em produção nem gravados
 * no banco. Servem para exercitar as telas com estado realista.
 */
export const UID = '00000000-0000-4000-8000-0000000000e2'

const TZ = 'America/Sao_Paulo'
export function isoDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}
const ts = (offsetDays = 0, hh = '12:00') => `${isoDate(offsetDays)}T${hh}:00-03:00`
const id = (p: string, n: number | string) => `${p}-0000-4000-8000-${String(n).padStart(12, '0')}`

const MEALS = [
  { type: 'breakfast', name: 'Café da manhã', items: [['Pão integral', 50, 124, 4.7, 24, 1.7], ['Ovo cozido', 100, 146, 13.3, 0.6, 9.5], ['Mamão papaia', 150, 60, 0.8, 15.6, 0.2]] },
  { type: 'morning_snack', name: 'Lanche da manhã', items: [['Iogurte natural', 170, 87, 7, 9.5, 2.5], ['Aveia em flocos', 20, 79, 2.8, 13.4, 1.7]] },
  { type: 'lunch', name: 'Almoço', items: [['Arroz integral cozido', 120, 149, 3.1, 31, 1.2], ['Feijão carioca cozido', 100, 76, 4.8, 13.6, 0.5], ['Peito de frango grelhado', 120, 191, 38.4, 0, 3], ['Salada de folhas', 80, 12, 1, 2, 0.2]] },
  { type: 'afternoon_snack', name: 'Lanche da tarde', items: [['Banana prata', 90, 89, 1.2, 23.4, 0.1], ['Pasta de amendoim', 15, 88, 3.5, 3, 7.5]] },
  { type: 'dinner', name: 'Jantar', items: [['Batata-doce cozida', 150, 116, 0.9, 27.6, 0.2], ['Tilápia grelhada', 120, 154, 31.2, 0, 2.6], ['Brócolis cozido', 80, 20, 1.7, 3.6, 0.4]] },
] as const

function buildMeals() {
  const meals = []
  let n = 0
  for (let dow = 1; dow <= 7; dow++) {
    for (const m of MEALS) {
      n++
      const mealId = id('a1000000', n)
      const items = m.items.map(([name, g, kcal, p, c, f], i) => ({
        id: id('a2000000', n * 10 + i), meal_id: mealId, user_id: UID, food_id: null, name, quantity_g: g, quantity_units: null, unit_label: null, kcal, protein_g: p, carbs_g: c, fat_g: f, sort_order: i,
      }))
      const sum = (k: 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g') => Math.round(items.reduce((a, it) => a + it[k], 0) * 10) / 10
      meals.push({ id: mealId, meal_plan_id: id('a0000000', 1), user_id: UID, day_of_week: dow, meal_type: m.type, name: m.name, time_hint: null, instructions: 'Prepare com pouco óleo e tempere com ervas.', kcal: sum('kcal'), protein_g: sum('protein_g'), carbs_g: sum('carbs_g'), fat_g: sum('fat_g'), is_favorite: n === 3, disliked: false, meal_items: items })
    }
  }
  return meals
}

const EXERCISES = [
  ['Agachamento livre', 'legs'], ['Leg press 45°', 'legs'], ['Cadeira extensora', 'legs'], ['Supino reto com halteres', 'chest'], ['Remada curvada', 'back'], ['Puxada frontal', 'back'],
  ['Desenvolvimento com halteres', 'shoulders'], ['Elevação pélvica', 'glutes'], ['Prancha', 'abs'], ['Rosca direta', 'biceps'], ['Tríceps na polia', 'triceps'], ['Stiff com halteres', 'legs'],
] as const
export const exercises = EXERCISES.map(([name, group], i) => ({
  id: id('b1000000', i + 1), name, muscle_group: group, secondary_muscles: [], equipment: ['halteres'], locations: ['gym'], difficulty: 'beginner', description: null,
  instructions: 'Mantenha a coluna neutra e controle a descida.', video_id: i < 4 ? id('b2000000', i + 1) : null, is_active: true,
  exercise_videos: i < 4 ? { id: id('b2000000', i + 1), title: `${name} — execução`, storage_path: `videos/${i + 1}.mp4`, category: group, equipment: [], description: null, instructions: null, difficulty: 'beginner', duration_s: 45, sort_order: i, is_active: true } : null,
}))

function buildWorkout() {
  const days = [
    { dow: 1, name: 'Treino A — Inferiores', focus: 'Quadríceps e glúteos', ex: [0, 1, 2, 7, 8] },
    { dow: 3, name: 'Treino B — Superiores', focus: 'Peito, costas e ombros', ex: [3, 4, 5, 6, 9, 10] },
    { dow: 5, name: 'Treino C — Posterior e core', focus: 'Posterior de coxa e abdômen', ex: [11, 7, 0, 8] },
  ]
  return {
    id: id('b0000000', 1), user_id: UID, status: 'active', name: 'Plano de força — 3x por semana', goal: 'fat_loss', days_per_week: 3,
    cardio: { sessions_per_week: 3, minutes: 25, intensity: 'moderada', modality: 'caminhada inclinada' }, progression_notes: 'Aumente a carga quando completar todas as repetições com boa técnica.', created_at: ts(-10),
    workout_sessions: days.map((d, si) => ({
      id: id('b3000000', si + 1), plan_id: id('b0000000', 1), day_of_week: d.dow, name: d.name, focus: d.focus, sort_order: si,
      workout_exercises: d.ex.map((e, i) => ({ id: id('b4000000', si * 10 + i), session_id: id('b3000000', si + 1), exercise_id: exercises[e].id, sets: 3, reps: '10-12', rest_s: 75, notes: null, sort_order: i, exercises: exercises[e] })),
    })),
  }
}

const plan = { id: id('c0000000', 1), slug: 'mensal', name: 'KYVOR Mensal', description: 'Acesso completo com assistente de IA.', interval: 'monthly', price_cents: 3990, currency: 'BRL', benefits: ['Cardápio semanal personalizado', 'Treinos com vídeos', 'Assistente de IA', 'Lembretes no celular'], ai_limits: { assistant_messages_per_day: 30, food_photos_per_month: 60, plan_generations_per_month: 4 }, features: {}, trial_days: 7, promo_price_cents: null, promo_ends_at: null, grace_days: 3, is_active: true, sort_order: 1 }
const planYear = { ...plan, id: id('c0000000', 2), slug: 'anual', name: 'KYVOR Anual', interval: 'yearly', price_cents: 41990, description: 'Economize R$ 58,90 por ano.', sort_order: 2 }

const weights = [84.6, 84.1, 83.9, 83.2, 82.8, 82.5, 81.9, 81.4]

export function tables(role: 'member' | 'admin' = 'member'): Record<string, unknown[]> {
  const today = isoDate()
  const todayDow = (() => { const d = new Date(`${today}T12:00:00Z`).getUTCDay(); return d === 0 ? 7 : d })()
  const meals = buildMeals()
  const todays = meals.filter((m) => m.day_of_week === todayDow)
  return {
    v_session_profile: [{ id: UID, full_name: 'Ana Souza', role, status: 'active', onboarding_completed: true, subscription_status: 'active' }],
    profiles: [{ id: UID, full_name: 'Ana Souza', email: 'ana@example.com', avatar_path: null, role, status: 'active', onboarding_completed: true, onboarding_step: 6, terms_accepted_at: ts(-30), health_data_consent_at: ts(-30), health_data_consent_version: '2026-11', photo_consent_at: null, quiet_hours_start: '22:00', quiet_hours_end: '07:00', created_at: ts(-30) }],
    health_profiles: [{ user_id: UID, birth_date: '1992-04-10', sex: 'female', height_cm: 168, current_weight_kg: 81.4, target_weight_kg: 72, profession: 'Analista', work_routine: 'sitting', wake_time: '06:30', sleep_time: '23:00', activity_level: 'light', goals: ['fat_loss'], primary_goal: 'fat_loss', training_experience: 'beginner', training_days_per_week: 3, training_minutes: 50, training_location: 'gym', equipment: [], priority_muscles: ['glutes'], physical_limitations: null, health_conditions: [], health_notes: null, medications: null, professional_followup: null, pregnant: false, breastfeeding: false, hydration_restriction: false, requires_professional_review: false, review_reasons: [] }],
    food_preferences: [{ user_id: UID, meals_per_day: 5, meal_times: { breakfast: '07:00', morning_snack: '10:00', lunch: '12:30', afternoon_snack: '16:00', dinner: '19:30' }, favorite_foods: ['frango', 'banana'], disliked_foods: ['fígado'], prep_preference: 'quick', budget: 'medium', eating_out_frequency: 'weekly', difficulties: null }],
    dietary_restrictions: [{ id: id('d0000000', 1), user_id: UID, kind: 'intolerance', item: 'lactose', notes: null }],
    nutrition_targets: [{ id: id('d1000000', 1), user_id: UID, bmr_kcal: 1520, tdee_kcal: 2090, target_kcal: 1680, protein_g: 130, carbs_g: 175, fat_g: 52, water_ml: 2850, meal_distribution: [], method: 'mifflin_st_jeor', warnings: [], created_at: ts(-10) }],
    meal_plans: [{ id: id('a0000000', 1), user_id: UID, status: 'active', week_start: isoDate(-((todayDow + 6) % 7)), targets: { kcal: 1680, protein_g: 130, carbs_g: 175, fat_g: 52 }, professional_reviewer: null, professional_reviewed_at: null, notes: null, created_at: ts(-10), meals }],
    food_logs: [todays[0], todays[1]].map((m, i) => ({ id: id('d2000000', i + 1), user_id: UID, log_date: today, logged_at: ts(0, i ? '10:05' : '07:10'), meal_type: m.meal_type, food_id: null, meal_id: m.id, name: m.name, quantity_g: 300, kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, source: 'plan' })),
    workout_plans: [buildWorkout()],
    workout_logs: [0, 1, 2].map((s) => ({ id: id('d3000000', s + 1), user_id: UID, workout_exercise_id: null, exercise_id: exercises[0].id, performed_on: isoDate(-7 + s * 2), set_number: s + 1, reps: 12, load_kg: 30 + s * 2.5, rpe: 8, completed: true, notes: null, created_at: ts(-7 + s * 2) })),
    exercises,
    exercise_videos: exercises.flatMap((e) => (e.exercise_videos ? [e.exercise_videos] : [])),
    hydration_settings: [{ user_id: UID, daily_goal_ml: 2850, goal_source: 'calculated', reminders_enabled: true, reminder_interval_min: 90, reminder_start: '08:00', reminder_end: '21:00' }],
    hydration_logs: [['07:30', 300], ['09:45', 250], ['11:20', 500], ['14:00', 300]].map(([t, ml], i) => ({ id: id('d4000000', i + 1), user_id: UID, log_date: today, logged_at: ts(0, t as string), amount_ml: ml })),
    daily_tasks: [['Beber a meta de água', 'water', 'droplets'], ['Treinar', 'workout', 'dumbbell'], ['Registrar refeições', 'meals', 'utensils'], ['Dormir 7h ou mais', null, 'moon'], ['Caminhar 20 minutos', null, 'footprints']].map(([title, key, icon], i) => ({ id: id('d5000000', i + 1), user_id: UID, title, system_key: key, icon, is_active: true, sort_order: i })),
    daily_task_logs: [{ id: id('d6000000', 1), user_id: UID, task_id: id('d5000000', 3), log_date: today, completed_at: ts(0, '10:10') }, { id: id('d6000000', 2), user_id: UID, task_id: id('d5000000', 4), log_date: today, completed_at: ts(0, '07:00') }],
    body_metrics: weights.map((w, i) => ({ id: id('d7000000', i + 1), user_id: UID, measured_on: isoDate(-(weights.length - 1 - i) * 7), weight_kg: w, waist_cm: 92 - i * 0.7, abdomen_cm: 96 - i * 0.8, hip_cm: 108 - i * 0.4, chest_cm: null, arm_cm: null, thigh_cm: null, calf_cm: null, notes: null })),
    progress_photos: [],
    notifications: [{ id: id('d8000000', 1), user_id: UID, kind: 'hydration', title: 'Hora de beber água', body: 'Você está em 47% da meta de hoje.', url: '/hydration', scheduled_for: ts(0, '14:30'), sent_at: ts(0, '14:30'), read_at: null, created_at: ts(0, '14:30') }],
    notification_settings: [{ user_id: UID, push_enabled: false, in_app_enabled: true, preferences: { meals: { enabled: true, times: [] }, hydration: { enabled: true, times: [] }, workout: { enabled: true, times: ['18:00'] } } }],
    push_subscriptions: [],
    subscription_plans: [plan, planYear],
    subscriptions: [{ id: id('c1000000', 1), user_id: UID, plan_id: plan.id, coupon_id: null, status: 'active', provider_subscription_id: 'preapproval-e2e', price_cents: 3990, current_period_start: ts(-12), current_period_end: ts(18), grace_until: null, cancel_at_period_end: false, canceled_at: null, created_at: ts(-42), subscription_plans: plan }],
    payments: [0, 1].map((i) => ({ id: id('c2000000', i + 1), user_id: UID, subscription_id: id('c1000000', 1), provider_payment_id: `e2e-${i + 1}`, status: 'approved', status_detail: 'accredited', amount_cents: 3990, currency: 'BRL', method: 'credit_card', paid_at: ts(-12 - i * 30), created_at: ts(-12 - i * 30) })),
    ai_conversations: [{ id: id('e0000000', 1), user_id: UID, title: 'Lanche da tarde sem lactose', archived: false, created_at: ts(-1), updated_at: ts(-1) }],
    ai_messages: [
      { id: id('e1000000', 1), conversation_id: id('e0000000', 1), role: 'user', content: 'Posso trocar o lanche da tarde por algo sem lactose?', proposed_action: null, action_status: null, created_at: ts(-1, '15:00') },
      { id: id('e1000000', 2), conversation_id: id('e0000000', 1), role: 'assistant', content: 'Claro! Seu lanche atual (banana com pasta de amendoim) já não tem lactose. Se quiser variar, posso gerar outra opção com calorias parecidas, respeitando sua intolerância.', proposed_action: { type: 'swap_meal', summary: 'Trocar o lanche da tarde de hoje por outra opção sem lactose', payload: { meal_id: todays[3]?.id } }, action_status: 'pending', created_at: ts(-1, '15:00') },
    ],
    educational_materials: [{ id: id('e2000000', 1), title: 'Como montar um prato equilibrado', category: 'nutrição', body: 'Metade do prato com vegetais, um quarto com proteína e um quarto com carboidrato.', is_published: true }],
    food_database: [['Arroz integral cozido', 'cereais', 124, 2.6, 25.8, 1], ['Feijão carioca cozido', 'leguminosas', 76, 4.8, 13.6, 0.5], ['Peito de frango grelhado', 'carnes', 159, 32, 0, 2.5], ['Banana prata', 'frutas', 98, 1.3, 26, 0.1]].map(([name, category, kcal, p, c, f], i) => ({ id: id('f0000000', i + 1), name, category, reference_amount_g: 100, kcal, protein_g: p, carbs_g: c, fat_g: f, fiber_g: null, sodium_mg: null, household_measure: null, grams_per_unit: null, source: 'TACO', source_code: String(i + 1), owner_id: null, is_active: true })),
    coupons: [{ id: id('c3000000', 1), code: 'BEMVINDO10', description: '10% na primeira mensalidade', discount_percent: 10, discount_cents: null, valid_from: ts(-30), valid_until: ts(30), max_redemptions: 100, redemptions: 12, plan_ids: [], is_active: true }],
    ai_usage: [], webhook_events: [], audit_logs: [], admin_settings: [], ai_generations: [],
  }
}

export function rpcs(): Record<string, unknown> {
  const days = Array.from({ length: 30 }, (_, i) => isoDate(i - 29))
  return {
    admin_metrics: {
      users_total: 1284, users_new_30d: 212, users_blocked: 3, subscribers_active: 642, subscribers_trialing: 58, subscribers_grace: 9, mrr_cents: 3203580, cancellations_30d: 21, revenue_30d_cents: 3315000,
      payments_failed_30d: 14, webhooks_failed: 0, ai_calls_30d: 18430, ai_cost_30d_usd: 412.37, ai_cost_today_usd: 13.9, ai_errors_30d: 22,
      signups_by_day: days.map((day, i) => ({ day, n: 4 + ((i * 7) % 9) })),
      revenue_by_day: days.map((day, i) => ({ day, cents: 90000 + ((i * 37) % 11) * 9000 })),
      ai_by_feature: [{ feature: 'assistant', calls: 14210, cost_usd: 268.1, errors: 12 }, { feature: 'meal_plan', calls: 1830, cost_usd: 96.4, errors: 6 }, { feature: 'food_photo', calls: 2390, cost_usd: 47.87, errors: 4 }],
    },
    admin_users: [{ id: UID, full_name: 'Ana Souza', email: 'ana@example.com', role: 'member', status: 'active', onboarding_completed: true, created_at: isoDate(-30), subscription_status: 'active', plan_name: 'KYVOR Mensal', ai_cost_30d_usd: 0.84, total: 1 }],
  }
}
