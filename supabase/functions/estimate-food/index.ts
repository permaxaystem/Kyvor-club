/**
 * Edge Function: estimate-food
 * Análise de foto de refeição:
 *  1. o app envia a foto ao bucket privado meal-photos/<uid>/...;
 *  2. a IA identifica os alimentos e estima porções (com margem de erro declarada);
 *  3. cada item é mapeado à biblioteca nutricional (TACO/TBCA), de onde vêm os macros;
 *  4. o usuário revisa e confirma antes de qualquer registro (o registro é feito pelo app).
 * A foto é apagada após a análise (minimização de dados sensíveis).
 */
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHandler } from '../_shared/handler.ts'
import { HttpError, ok, readJson } from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { blockedTerms, loadUserContext, violatesRestrictions } from '../_shared/context.ts'
import { callStructured, guardAi } from '../_shared/ai.ts'

const Body = z.object({ storage_path: z.string().min(10).max(300) })
const BUCKET = 'meal-photos'
const MAX_BYTES = 8 * 1024 * 1024

const Estimate = z.object({
  is_food: z.boolean(),
  items: z
    .array(
      z.object({
        name: z.string().min(2).max(80),
        search_term: z.string().min(2).max(40),
        estimated_grams: z.number().int().min(1).max(1500),
        confidence: z.enum(['baixa', 'media', 'alta']),
      }),
    )
    .max(12),
  notes: z.string().max(400),
})

type Food = { id: string; name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; grams_per_unit: number | null; household_measure: string | null }

async function matchFoods(admin: SupabaseClient, term: string, userId: string): Promise<Food[]> {
  const { data, error } = await admin.rpc('match_foods', { q: term, uid: userId, lim: 5 })
  if (error) throw error
  return ((data ?? []) as Food[]).map((f) => ({ id: f.id, name: f.name, kcal: Number(f.kcal), protein_g: Number(f.protein_g), carbs_g: Number(f.carbs_g), fat_g: Number(f.fat_g), grams_per_unit: f.grams_per_unit, household_measure: f.household_measure }))
}

Deno.serve(
  createHandler('estimate-food', async (req) => {
    const user = await requireUser(req)
    const { storage_path } = Body.parse(await readJson(req))
    // A foto precisa estar na pasta do próprio usuário.
    if (!storage_path.startsWith(`${user.id}/`) || storage_path.includes('..')) throw new HttpError(403, 'forbidden', 'Arquivo inválido.')
    const admin = adminClient()
    const ai = await guardAi(admin, user.id, 'food_photo')

    const { data: blob, error: dlErr } = await admin.storage.from(BUCKET).download(storage_path)
    if (dlErr || !blob) throw new HttpError(404, 'not_found', 'Foto não encontrada. Envie novamente.')
    try {
      if (blob.size > MAX_BYTES) throw new HttpError(413, 'too_large', 'A imagem deve ter no máximo 8 MB.')
      const mediaType = blob.type === 'image/png' ? 'image/png' : blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
      const data = encodeBase64(new Uint8Array(await blob.arrayBuffer()))

      const { data: est } = await callStructured({
        ctx: ai,
        feature: 'food_photo',
        maxTokens: 1500,
        system:
          'Você identifica alimentos em fotos de refeições brasileiras e estima a porção em gramas. ' +
          'Seja conservador e indique a confiança. "search_term" deve ser um termo curto e genérico de tabela de composição (ex.: "arroz branco cozido", "feijão carioca", "frango grelhado"). ' +
          'Se a imagem não for de comida, retorne is_food=false e items vazio. Não estime calorias: os valores virão da tabela oficial.',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mediaType, data } },
              { type: 'text', text: 'Identifique os alimentos e estime as porções.' },
            ],
          },
        ],
        schema: Estimate,
      })
      if (!est.is_food || est.items.length === 0) {
        return ok(req, { items: [], notes: 'Não identificamos alimentos nesta imagem. Tente outra foto, de cima e com boa iluminação.', disclaimer: DISCLAIMER })
      }

      const ctx = await loadUserContext(admin, user.id)
      const blocked = blockedTerms(ctx)
      const items = await Promise.all(
        est.items.map(async (it) => {
          const candidates = await matchFoods(admin, it.search_term, user.id)
          return {
            name: it.name,
            estimated_grams: it.estimated_grams,
            confidence: it.confidence,
            candidates,
            selected_food_id: candidates[0]?.id ?? null,
            restriction_warning: violatesRestrictions([it.name, ...candidates.slice(0, 1).map((c) => c.name)], blocked) ? 'Este alimento pode conter algo que você informou como restrição.' : null,
          }
        }),
      )
      return ok(req, { items, notes: est.notes, disclaimer: DISCLAIMER })
    } finally {
      await admin.storage.from(BUCKET).remove([storage_path])
    }
  }),
)

const DISCLAIMER = 'Estimativa por imagem: porções podem variar 20–40%. Revise as quantidades antes de confirmar. Os valores nutricionais vêm da tabela oficial de composição.'

function encodeBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
