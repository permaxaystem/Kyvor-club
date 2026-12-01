/**
 * Funções puras do gerador de vídeos demonstrativos (scripts/generate-exercise-videos.ts).
 * Sem rede, sem segredos: testadas em tests/unit/exercise-video-script.test.ts.
 */

export interface LibraryExercise {
  id: string
  name: string
  muscle_group: string
  equipment: string[]
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  instructions: string | null
  video_id: string | null
}

/** Preço por segundo (USD, 720p, sem áudio) no Vercel AI Gateway, conferido em 01/12/2026. */
export const MODEL_PRICE_PER_SECOND: Record<string, number> = {
  'google/veo-3.1-fast-generate-001': 0.1,
  'google/veo-3.1-lite-generate-001': 0.03,
  'google/veo-3.1-generate-001': 0.2,
}

/** Durações aceitas pelos modelos Veo 3.1. */
export const VEO_DURATIONS = [4, 6, 8] as const

export const DEFAULT_MODEL = 'google/veo-3.1-fast-generate-001'

export const NEGATIVE_PROMPT =
  'text, captions, subtitles, logos, watermark, brand names, extra limbs, extra fingers, distorted body, merged objects, ' +
  'unsafe form, rounded lower back under load, locked knees, bouncing weights, jerky motion, camera shake, multiple people, crowd, mirror reflections'

/** Termos do cadastro (pt-BR) → inglês, para o modelo entender melhor o equipamento. */
const EQUIPMENT_EN: Record<string, string> = {
  Barra: 'barbell',
  Banco: 'bench',
  Anilhas: 'weight plates',
  Halteres: 'dumbbells',
  Máquinas: 'gym machine',
  'Polia/cabo': 'cable machine',
  Elásticos: 'resistance band',
  'Barra fixa': 'pull-up bar',
  Kettlebell: 'kettlebell',
  Corda: 'jump rope',
  Esteira: 'treadmill',
  'Bicicleta ergométrica': 'stationary exercise bike',
  Colchonete: 'exercise mat',
}

export function equipmentInEnglish(equipment: string[]): string {
  const list = equipment.map((e) => EQUIPMENT_EN[e] ?? e).filter(Boolean)
  return list.length ? list.join(', ') : 'no equipment, bodyweight only'
}

/**
 * Prompt do vídeo. Descrição em inglês (melhor aderência dos modelos) com o nome e a instrução
 * originais em português, que são a referência de execução cadastrada no app.
 */
export function buildPrompt(ex: Pick<LibraryExercise, 'name' | 'equipment' | 'instructions'>): string {
  const parts = [
    `Fitness instructional video demonstrating the exercise "${ex.name}" (Brazilian Portuguese name).`,
    `Equipment: ${equipmentInEnglish(ex.equipment)}.`,
    ex.instructions ? `Correct technique, as described by the coach (in Portuguese): "${ex.instructions.trim()}"` : '',
    'One adult athlete in plain dark athletic clothing performs 2 to 3 slow, controlled repetitions with perfect, safe form and full range of motion.',
    'Static camera on a tripod, full body always in frame, side or three-quarter view that clearly shows the joint angles.',
    'Clean modern gym with dark graphite walls and soft lime-green accent lighting, even studio lighting, realistic, 720p, no text on screen.',
  ]
  return parts.filter(Boolean).join(' ')
}

export function estimateCostUsd(model: string, durationS: number, count: number): number | null {
  const price = MODEL_PRICE_PER_SECOND[model]
  return price === undefined ? null : Math.round(price * durationS * count * 100) / 100
}

/** Caminho no bucket privado exercise-videos. */
export function storagePathFor(ex: Pick<LibraryExercise, 'id' | 'muscle_group'>, now = Date.now()): string {
  return `ai/${ex.muscle_group}/${ex.id}-${now}.mp4`
}

export interface SelectOptions {
  only?: string[]
  limit?: number
  replace?: boolean
}

/** Exercícios a gerar: por padrão, só os que ainda não têm vídeo. */
export function selectExercises(all: LibraryExercise[], opts: SelectOptions): LibraryExercise[] {
  const only = opts.only?.map((n) => n.trim().toLocaleLowerCase('pt-BR')).filter(Boolean)
  let list = all.filter((e) => opts.replace || !e.video_id)
  if (only?.length) list = list.filter((e) => only.includes(e.name.toLocaleLowerCase('pt-BR')) || only.includes(e.id))
  if (opts.limit !== undefined) list = list.slice(0, Math.max(0, opts.limit))
  return list
}

export interface CliArgs {
  model: string
  duration: number
  limit?: number
  only?: string[]
  replace: boolean
  confirm: boolean
  /** Só gera e salva os MP4 nesta pasta (sem enviar ao Supabase). */
  saveDir?: string
  /** Só envia ao Supabase os MP4 já gerados nesta pasta (sem gerar). */
  uploadDir?: string
  /** Lê a lista de exercícios deste JSON em vez do banco (útil com --save-dir). */
  exercisesJson?: string
}

export function parseArgs(argv: string[]): CliArgs {
  const get = (flag: string) => {
    const i = argv.indexOf(flag)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const duration = Number(get('--duration') ?? 8)
  if (!(VEO_DURATIONS as readonly number[]).includes(duration)) throw new Error('--duration deve ser 4, 6 ou 8')
  const limitRaw = get('--limit')
  const limit = limitRaw === undefined ? undefined : Number(limitRaw)
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) throw new Error('--limit deve ser um inteiro positivo')
  const model = get('--model') ?? DEFAULT_MODEL
  if (!/^[a-z0-9-]+\/[a-zA-Z0-9._-]+$/.test(model)) throw new Error('--model inválido')
  if (get('--save-dir') && get('--upload-dir')) throw new Error('Use --save-dir ou --upload-dir, não os dois')
  return {
    model,
    duration,
    limit,
    only: get('--only')?.split(','),
    replace: argv.includes('--replace'),
    confirm: argv.includes('--confirm'),
    saveDir: get('--save-dir'),
    uploadDir: get('--upload-dir'),
    exercisesJson: get('--exercises-json'),
  }
}
