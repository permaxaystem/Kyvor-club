/**
 * Edge Function: claude-assistant
 * Assistente do KYVOR CLUB com o contexto do usuário (metas, consumo do dia, cardápio, treino, água, restrições).
 * Ações:
 *  - send:           envia mensagem (máx. 2.000 caracteres) e recebe resposta; pode PROPOR uma alteração.
 *  - apply_action:   aplica a alteração proposta somente após confirmação explícita do usuário.
 *  - dismiss_action: descarta a proposta.
 * A IA nunca altera dados diretamente: toda alteração passa por apply_action, validada no servidor.
 */
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { requireSecret } from '../_shared/env.ts'
import { loadUserContext, type UserContext } from '../_shared/context.ts'
import { callStructured, guardAi } from '../_shared/ai.ts'
import { todayBR } from '../_shared/dates.ts'

const MAX_MESSAGE = 2000
const HISTORY = 16

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send'), conversation_id: z.uuid().optional(), message: z.string().trim().min(1).max(MAX_MESSAGE) }),
  z.object({ action: z.literal('apply_action'), message_id: z.uuid() }),
  z.object({ action: z.literal('dismiss_action'), message_id: z.uuid() }),
])

const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('swap_meal'), summary: z.string().max(200), payload: z.object({ meal_id: z.string(), reason: z.string().max(200) }) }),
  z.object({ type: z.literal('update_hydration_goal'), summary: z.string().max(200), payload: z.object({ daily_goal_ml: z.number().int().min(500).max(6000) }) }),
  z.object({ type: z.literal('add_daily_task'), summary: z.string().max(200), payload: z.object({ title: z.string().min(1).max(80) }) }),
])
const ReplySchema = z.object({
  reply: z.string().min(1).max(4000),
  proposed_action: ActionSchema.nullable(),
})

const DOW = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay()
  return d === 0 ? 7 : d
}

async function buildContext(admin: SupabaseClient, userId: string, ctx: UserContext) {
  const today = todayBR()
  const [targets, food, water, hydration, plan, workout] = await Promise.all([
    admin.from('nutrition_targets').select('target_kcal, protein_g, carbs_g, fat_g, warnings').eq('user_id', userId).eq('is_current', true).maybeSingle(),
    admin.from('food_logs').select('kcal, protein_g, carbs_g, fat_g').eq('user_id', userId).eq('log_date', today),
    admin.from('hydration_logs').select('amount_ml').eq('user_id', userId).eq('log_date', today),
    admin.from('hydration_settings').select('daily_goal_ml').eq('user_id', userId).maybeSingle(),
    admin.from('meal_plans').select('id, meals(id, day_of_week, meal_type, name, kcal)').eq('user_id', userId).eq('status', 'active').maybeSingle(),
    admin.from('workout_plans').select('name, workout_sessions(day_of_week, name, focus)').eq('user_id', userId).eq('status', 'active').maybeSingle(),
  ])
  const sum = (rows: { kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]) =>
    rows.reduce((a, r) => ({ kcal: a.kcal + Number(r.kcal), p: a.p + Number(r.protein_g), c: a.c + Number(r.carbs_g), f: a.f + Number(r.fat_g) }), { kcal: 0, p: 0, c: 0, f: 0 })
  const eaten = sum((food.data ?? []) as never[])
  const t = targets.data as { target_kcal: number; protein_g: number; carbs_g: number; fat_g: number; warnings: string[] } | null
  const todaysMeals = (((plan.data as { meals?: { id: string; day_of_week: number; meal_type: string; name: string; kcal: number }[] } | null)?.meals) ?? []).filter((m) => m.day_of_week === DOW(today))
  const sessions = ((workout.data as { workout_sessions?: { day_of_week: number; name: string; focus: string | null }[] } | null)?.workout_sessions) ?? []
  const session = sessions.find((s) => s.day_of_week === DOW(today))
  const h = ctx.health
  const lines = [
    `Data de hoje: ${today}`,
    `Nome: ${ctx.profile.full_name ?? 'usuário'}`,
    `Objetivo: ${h.primary_goal ?? 'n/i'}; peso atual ${h.current_weight_kg ?? 'n/i'} kg; desejado ${h.target_weight_kg ?? 'n/i'} kg`,
    `Condições de saúde: ${(h.health_conditions ?? []).join(', ') || 'nenhuma'}; gestante: ${h.pregnant ? 'sim' : 'não'}; amamentando: ${h.breastfeeding ? 'sim' : 'não'}; restrição hídrica: ${h.hydration_restriction ? 'sim' : 'não'}`,
    `PROIBIDO (alergias/intolerâncias/não consome/estilo): ${ctx.restrictions.map((r) => `${r.item} (${r.kind})`).join(', ') || 'nenhum'}`,
    t ? `Metas do sistema: ${t.target_kcal} kcal, P ${t.protein_g} g, C ${t.carbs_g} g, G ${t.fat_g} g` : 'Metas ainda não calculadas.',
    `Consumido hoje: ${Math.round(eaten.kcal)} kcal, P ${Math.round(eaten.p)} g, C ${Math.round(eaten.c)} g, G ${Math.round(eaten.f)} g`,
    `Água hoje: ${((water.data ?? []) as { amount_ml: number }[]).reduce((a, w) => a + w.amount_ml, 0)} ml de ${(hydration.data as { daily_goal_ml?: number } | null)?.daily_goal_ml ?? 2000} ml`,
    todaysMeals.length ? `Refeições do cardápio hoje (meal_id|tipo|nome|kcal):\n${todaysMeals.map((m) => `${m.id}|${m.meal_type}|${m.name}|${Math.round(m.kcal)}`).join('\n')}` : 'Sem cardápio ativo para hoje.',
    session ? `Treino de hoje: ${session.name}${session.focus ? ` (${session.focus})` : ''}` : 'Sem treino previsto hoje.',
  ]
  return { text: lines.join('\n'), mealIds: new Set(todaysMeals.map((m) => m.id)), hydrationRestricted: Boolean(h.hydration_restriction) }
}

const SYSTEM = `Você é o assistente do KYVOR CLUB: ajuda com alimentação, treino, hidratação e rotina, usando o contexto do usuário.
- Seja breve e prático (no máximo ~200 palavras), em português do Brasil, com listas quando ajudar.
- Use apenas as metas e números fornecidos no contexto; não invente valores nutricionais.
- Você pode PROPOR no máximo uma alteração por resposta em "proposed_action" (o usuário precisa confirmar):
  • swap_meal: trocar uma refeição de HOJE (use um meal_id do contexto);
  • update_hydration_goal: ajustar a meta de água (NUNCA se houver restrição hídrica);
  • add_daily_task: adicionar uma tarefa ao checklist.
  Proponha somente quando o usuário pedir ou quando for claramente útil; caso contrário, use null.
- Diante de sintomas, dor, condição clínica, medicamentos, gestação, transtornos alimentares ou pedidos perigosos, oriente procurar um profissional e não dê conduta clínica.`

async function send(admin: SupabaseClient, userId: string, message: string, conversationId?: string) {
  const ai = await guardAi(admin, userId, 'assistant')
  const ctx = await loadUserContext(admin, userId)

  let convId = conversationId
  if (convId) {
    const { data } = await admin.from('ai_conversations').select('id').eq('id', convId).eq('user_id', userId).maybeSingle()
    if (!data) throw new HttpError(404, 'not_found', 'Conversa não encontrada.')
  } else {
    const { data, error } = await admin.from('ai_conversations').insert({ user_id: userId, title: message.slice(0, 60) }).select('id').single()
    if (error) throw error
    convId = (data as { id: string }).id
  }

  const { data: history } = await admin
    .from('ai_messages')
    .select('role, content')
    .eq('conversation_id', convId)
    .order('created_at', { ascending: false })
    .limit(HISTORY)
  const past = ((history ?? []) as { role: 'user' | 'assistant'; content: string }[]).reverse()

  const { error: insErr } = await admin.from('ai_messages').insert({ conversation_id: convId, user_id: userId, role: 'user', content: message })
  if (insErr) throw insErr

  const context = await buildContext(admin, userId, ctx)
  const { data } = await callStructured({
    ctx: ai,
    feature: 'assistant',
    maxTokens: 2000,
    system: SYSTEM,
    messages: [
      ...past.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: `<contexto_do_usuario>\n${context.text}\n</contexto_do_usuario>\n\n${message}` },
    ],
    schema: ReplySchema,
  })

  // Validação da proposta no servidor.
  let action = data.proposed_action
  if (action?.type === 'swap_meal' && !context.mealIds.has(action.payload.meal_id)) action = null
  if (action?.type === 'update_hydration_goal' && context.hydrationRestricted) action = null

  const { data: saved, error } = await admin
    .from('ai_messages')
    .insert({ conversation_id: convId, user_id: userId, role: 'assistant', content: data.reply, proposed_action: action, action_status: action ? 'pending' : null })
    .select('*')
    .single()
  if (error) throw error
  await admin.from('ai_conversations').update({ updated_at: new Date().toISOString() }).eq('id', convId)
  return { conversation_id: convId, message: saved }
}

async function applyAction(req: Request, admin: SupabaseClient, userId: string, messageId: string) {
  const { data } = await admin.from('ai_messages').select('id, proposed_action, action_status').eq('id', messageId).eq('user_id', userId).maybeSingle()
  const msg = data as { id: string; proposed_action: unknown; action_status: string | null } | null
  if (!msg || msg.action_status !== 'pending') throw new HttpError(409, 'no_pending_action', 'Não há alteração pendente nesta mensagem.')
  const action = ActionSchema.parse(msg.proposed_action)

  // Reserva a ação (evita aplicação dupla em cliques repetidos).
  const { data: claimed } = await admin.from('ai_messages').update({ action_status: 'applied' }).eq('id', msg.id).eq('action_status', 'pending').select('id')
  if (!claimed?.length) throw new HttpError(409, 'no_pending_action', 'Esta alteração já foi processada.')

  try {
    if (action.type === 'swap_meal') {
      const res = await fetch(`${requireSecret('SUPABASE_URL')}/functions/v1/generate-meal-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: req.headers.get('Authorization') ?? '', apikey: requireSecret('SUPABASE_ANON_KEY') },
        body: JSON.stringify({ action: 'swap_meal', meal_id: action.payload.meal_id, note: action.payload.reason }),
      })
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: { message?: string } } | null
      if (!res.ok || !body?.ok) throw new HttpError(res.status || 502, 'swap_failed', body?.error?.message ?? 'Não foi possível trocar a refeição.')
    } else if (action.type === 'update_hydration_goal') {
      const { data: h } = await admin.from('health_profiles').select('hydration_restriction').eq('user_id', userId).maybeSingle()
      if ((h as { hydration_restriction?: boolean } | null)?.hydration_restriction) throw new HttpError(422, 'hydration_restricted', 'Sua meta de água deve seguir a orientação do seu profissional de saúde.')
      const { error } = await admin.from('hydration_settings').upsert({ user_id: userId, daily_goal_ml: action.payload.daily_goal_ml, goal_source: 'custom' })
      if (error) throw error
    } else {
      const { error } = await admin.from('daily_tasks').insert({ user_id: userId, title: action.payload.title.trim(), icon: 'check', sort_order: 100 })
      if (error) throw error
    }
  } catch (err) {
    await admin.from('ai_messages').update({ action_status: 'pending' }).eq('id', msg.id)
    throw err
  }
  return { applied: action.type }
}

Deno.serve(
  createHandler('claude-assistant', async (req) => {
    const user = await requireUser(req)
    const body = Body.parse(await readJson(req, 16_000))
    const admin = adminClient()
    switch (body.action) {
      case 'send':
        return ok(req, await send(admin, user.id, body.message, body.conversation_id))
      case 'apply_action':
        return ok(req, await applyAction(req, admin, user.id, body.message_id))
      case 'dismiss_action': {
        const { data } = await admin.from('ai_messages').update({ action_status: 'dismissed' }).eq('id', body.message_id).eq('user_id', user.id).eq('action_status', 'pending').select('id')
        if (!data?.length) throw new HttpError(409, 'no_pending_action', 'Não há alteração pendente nesta mensagem.')
        return ok(req, { dismissed: true })
      }
    }
  }),
)
