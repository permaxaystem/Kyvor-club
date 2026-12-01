#!/usr/bin/env node
/**
 * Gera vídeos demonstrativos dos exercícios com IA (Vercel AI Gateway, modelos de vídeo) e
 * os envia ao bucket privado `exercise-videos`, criando o registro em `exercise_videos`.
 *
 * Fluxo de segurança/qualidade:
 *  - Todo vídeo nasce OCULTO (is_active = false) e marcado como ai_generated. Assinantes só o veem
 *    depois que um administrador assistir e publicar em Admin > Vídeos.
 *  - O exercício é vinculado ao vídeo se ainda não tiver vídeo, ou se o atual for de IA e nunca tiver
 *    sido publicado (o anterior é apagado). Vídeo publicado ou manual nunca é substituído pelo script.
 *  - Cada geração registra modelo, custo, latência e status em ai_usage e ai_generations.
 *  - Sem --confirm o script só lista os exercícios e o custo estimado (nada é gasto).
 *
 * Variáveis de ambiente (nunca com prefixo VITE_, nunca no repositório):
 *   AI_GATEWAY_API_KEY          Vercel > AI Gateway > API Keys (gerar)
 *   SUPABASE_URL                https://<ref>.supabase.co (ler exercícios / enviar)
 *   SUPABASE_SERVICE_ROLE_KEY   Supabase > Project Settings > API (secreta; ler exercícios / enviar)
 *
 * Uso:
 *   node scripts/generate-exercise-videos.ts                         # simulação: lista e estima custo
 *   node scripts/generate-exercise-videos.ts --limit 3 --confirm     # piloto com 3 exercícios
 *   node scripts/generate-exercise-videos.ts --confirm               # gera e envia todos os sem vídeo
 *
 * Em duas etapas (gerar agora, enviar depois):
 *   node scripts/generate-exercise-videos.ts --save-dir videos --exercises-json ex.json --confirm
 *   node scripts/generate-exercise-videos.ts --upload-dir videos
 *   (ex.json = array de { id, name, muscle_group, equipment, difficulty, instructions, video_id })
 *
 * Opções: --model <id> (padrão google/veo-3.1-fast-generate-001), --duration 4|6|8 (padrão 8),
 *         --only "Nome 1,Nome 2", --limit N, --replace (inclui exercícios que já têm vídeo)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { experimental_generateVideo as generateVideo } from 'ai'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  buildPrompt,
  estimateCostUsd,
  NEGATIVE_PROMPT,
  parseArgs,
  selectExercises,
  storagePathFor,
  type LibraryExercise,
} from './lib/exercise-video.ts'

const args = parseArgs(process.argv.slice(2))

interface ManifestEntry {
  exercise: LibraryExercise
  file: string
  model: string
  duration_s: number
  cost_usd: number
  latency_ms: number
  uploaded_video_id?: string
}

function requireEnv(name: string): string {
  const v = process.env[name]
  if (!v) {
    console.error(`Defina a variável de ambiente ${name}.`)
    process.exit(1)
  }
  return v
}

let client: SupabaseClient | null = null
function supabase(): SupabaseClient {
  client ??= createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return client
}

async function loadExercises(): Promise<LibraryExercise[]> {
  if (args.exercisesJson) return JSON.parse(readFileSync(args.exercisesJson, 'utf8')) as LibraryExercise[]
  const { data, error } = await supabase()
    .from('exercises')
    .select('id, name, muscle_group, equipment, difficulty, instructions, video_id')
    .eq('is_active', true)
    .order('muscle_group')
    .order('name')
  if (error) throw new Error(`Falha ao ler exercícios: ${error.message}`)
  return (data ?? []) as LibraryExercise[]
}

async function logUsage(status: 'success' | 'error', model: string, latencyMs: number, cost: number, output: unknown, errorCode?: string) {
  const row = { user_id: null, feature: 'exercise_video', model, status, cost_usd: cost, latency_ms: latencyMs, error_code: errorCode ?? null }
  await supabase().from('ai_usage').insert(row)
  await supabase().from('ai_generations').insert({ ...row, output })
}

async function generate(ex: LibraryExercise): Promise<{ bytes: Uint8Array; latency: number }> {
  const started = Date.now()
  const result = await generateVideo({
    model: args.model,
    prompt: buildPrompt(ex),
    aspectRatio: '16:9',
    resolution: '1280x720',
    duration: args.duration,
    generateAudio: false,
    providerOptions: {
      vertex: { negativePrompt: NEGATIVE_PROMPT, personGeneration: 'allow_adult', enhancePrompt: true },
    },
  })
  const bytes = result.videos[0]?.uint8Array
  if (!bytes?.length) throw new Error('resposta sem vídeo')
  return { bytes, latency: Date.now() - started }
}

/**
 * Vincula o vídeo novo ao exercício. Se o exercício não tem vídeo, vincula. Se tem um vídeo anterior
 * gerado por IA e ainda OCULTO (nunca publicado), troca pelo novo e apaga o anterior (registro e arquivo).
 * Vídeo publicado ou enviado manualmente nunca é substituído aqui: o admin troca em Admin > Exercícios.
 */
async function linkVideo(ex: LibraryExercise, videoId: string) {
  const cur = await supabase().from('exercises').select('video_id').eq('id', ex.id).single()
  if (cur.error) return console.warn(`${ex.name}: vídeo criado, mas não vinculado (${cur.error.message})`)
  const oldId = (cur.data as { video_id: string | null }).video_id
  if (oldId) {
    const old = await supabase().from('exercise_videos').select('id, storage_path, ai_generated, is_active').eq('id', oldId).single()
    const o = old.data as { id: string; storage_path: string; ai_generated: boolean; is_active: boolean } | null
    if (!o || !o.ai_generated || o.is_active) return console.warn(`${ex.name}: já tem vídeo publicado/manual; novo vídeo criado oculto e não vinculado.`)
    const upd = await supabase().from('exercises').update({ video_id: videoId }).eq('id', ex.id).eq('video_id', oldId)
    if (upd.error) return console.warn(`${ex.name}: vídeo criado, mas não vinculado (${upd.error.message})`)
    await supabase().from('exercise_videos').delete().eq('id', o.id)
    await supabase().storage.from('exercise-videos').remove([o.storage_path])
    return
  }
  const link = await supabase().from('exercises').update({ video_id: videoId }).eq('id', ex.id).is('video_id', null)
  if (link.error) console.warn(`${ex.name}: vídeo criado, mas não vinculado (${link.error.message})`)
}

/** Envia o MP4, cria o registro oculto e vincula ao exercício se ele ainda não tiver vídeo. */
async function upload(entry: Omit<ManifestEntry, 'file'>, bytes: Uint8Array): Promise<string> {
  const ex = entry.exercise
  const path = storagePathFor(ex)
  const up = await supabase().storage.from('exercise-videos').upload(path, bytes, { contentType: 'video/mp4', upsert: false })
  if (up.error) throw new Error(`upload: ${up.error.message}`)
  const ins = await supabase()
    .from('exercise_videos')
    .insert({
      title: ex.name,
      storage_path: path,
      category: ex.muscle_group,
      equipment: ex.equipment,
      instructions: ex.instructions,
      difficulty: ex.difficulty,
      duration_s: entry.duration_s,
      is_active: false,
      ai_generated: true,
      ai_model: entry.model,
    })
    .select('id')
    .single()
  if (ins.error) {
    await supabase().storage.from('exercise-videos').remove([path])
    throw new Error(`registro: ${ins.error.message}`)
  }
  const videoId = (ins.data as { id: string }).id
  await linkVideo(ex, videoId)
  await logUsage('success', entry.model, entry.latency_ms, entry.cost_usd, { exercise_id: ex.id, video_id: videoId })
  return videoId
}

const errMsg = (err: unknown) => (err instanceof Error ? err.message : String(err))

// ---------------------------------------------------------------------------
// Modo envio: MP4 já gerados (--upload-dir)
// ---------------------------------------------------------------------------
if (args.uploadDir) {
  const manifestPath = join(args.uploadDir, 'manifest.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestEntry[]
  let ok = 0
  let failed = 0
  for (const entry of manifest) {
    if (entry.uploaded_video_id) continue
    try {
      entry.uploaded_video_id = await upload(entry, readFileSync(join(args.uploadDir, entry.file)))
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
      ok++
      console.log(`${entry.exercise.name}: enviado`)
    } catch (err) {
      failed++
      console.error(`${entry.exercise.name}: falhou (${errMsg(err)})`)
    }
  }
  console.log(`\nEnvio concluído: ${ok} enviado(s), ${failed} falha(s). Os vídeos estão OCULTOS: publique em Admin > Vídeos.`)
  process.exit(failed ? 1 : 0)
}

// ---------------------------------------------------------------------------
// Modo geração (direto no Supabase, ou só em pasta com --save-dir)
// ---------------------------------------------------------------------------
const todo = selectExercises(await loadExercises(), args)
const estimate = estimateCostUsd(args.model, args.duration, todo.length)
console.log(`Modelo: ${args.model} · ${args.duration}s por vídeo · ${todo.length} exercício(s)`)
console.log(estimate === null ? 'Custo estimado: modelo sem preço cadastrado em scripts/lib/exercise-video.ts' : `Custo estimado: US$ ${estimate.toFixed(2)}`)
for (const ex of todo) console.log(`  - ${ex.name}`)
if (!args.confirm) {
  console.log('\nSimulação: nada foi gerado. Rode novamente com --confirm para gerar.')
  process.exit(0)
}
requireEnv('AI_GATEWAY_API_KEY')

const pricePerVideo = estimateCostUsd(args.model, args.duration, 1) ?? 0
let manifest: ManifestEntry[] = []
const manifestPath = args.saveDir ? join(args.saveDir, 'manifest.json') : null
if (args.saveDir) {
  mkdirSync(args.saveDir, { recursive: true })
  if (manifestPath && existsSync(manifestPath)) manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestEntry[]
}

let ok = 0
let failed = 0
for (const [i, ex] of todo.entries()) {
  const label = `[${i + 1}/${todo.length}] ${ex.name}`
  if (manifest.some((m) => m.exercise.id === ex.id)) {
    console.log(`${label}: já gerado, pulando`)
    continue
  }
  try {
    const { bytes, latency } = await generate(ex)
    const entry = { exercise: ex, model: args.model, duration_s: args.duration, cost_usd: pricePerVideo, latency_ms: latency }
    if (args.saveDir && manifestPath) {
      const file = `${ex.id}.mp4`
      writeFileSync(join(args.saveDir, file), bytes)
      manifest.push({ ...entry, file })
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
    } else {
      await upload(entry, bytes)
    }
    ok++
    console.log(`${label}: ok em ${Math.round(latency / 1000)}s`)
  } catch (err) {
    failed++
    console.error(`${label}: falhou (${errMsg(err)})`)
    if (!args.saveDir) await logUsage('error', args.model, 0, 0, { exercise_id: ex.id }, err instanceof Error ? err.name : 'Error').catch(() => {})
  }
}

console.log(`\nConcluído: ${ok} gerado(s), ${failed} falha(s).`)
console.log(args.saveDir ? `Arquivos em ${args.saveDir}. Envie com --upload-dir ${args.saveDir}.` : 'Os vídeos estão OCULTOS. Assista e publique em Admin > Vídeos.')
process.exit(failed && !ok ? 1 : 0)
