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
  'second person, coach, trainer, spectators, standing still without moving, unsafe form, rounded lower back under load, locked knees, bouncing weights, jerky motion, camera shake, multiple people, crowd, mirror reflections'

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
 * Descrição do movimento em inglês, exercício por exercício (nome exato do cadastro). Os modelos de
 * vídeo seguem muito melhor uma descrição concreta da posição inicial e do movimento do que o nome do
 * exercício. `scene` substitui o cenário padrão (academia) quando o exercício é feito em outro lugar.
 */
export const EXERCISE_DIRECTIONS: Record<string, { motion: string; scene?: string }> = {
  'Crucifixo com halteres': { motion: 'Lying face up on a flat bench holding one dumbbell in each hand above the chest, palms facing each other, elbows slightly bent. The arms open wide out to the sides in a wide arc until the dumbbells reach chest height, then close back up in the same arc above the chest. It is a chest fly, not a press: the elbow angle stays fixed.' },
  'Supino inclinado com halteres': { motion: 'Lying on a bench inclined at 30 to 45 degrees, one dumbbell in each hand. The dumbbells are lowered beside the upper chest with elbows about 45 degrees from the torso, then pressed straight up until the arms are extended.' },
  'Barra fixa': { motion: 'Hanging from a pull-up bar with an overhand grip slightly wider than the shoulders, feet off the floor. The body pulls up until the chin clearly passes above the bar, then lowers slowly back to a full hang with straight arms. The person visibly rises and lowers several times.' },
  'Barra fixa assistida com elástico': { motion: 'A long resistance band is looped over a pull-up bar and hangs down; one knee rests inside the loop of the band. Hanging from the bar with an overhand grip, the person pulls up until the chin passes the bar while the band helps, then lowers slowly to a full hang.' },
  'Pulldown com braços estendidos': { motion: 'Standing facing a high cable pulley, holding a straight bar attached to the top pulley with arms almost straight, torso slightly hinged forward. The straight arms sweep the bar down in an arc from head height to the front of the thighs, then return slowly up. Elbows stay almost straight the whole time.' },
  'Puxada frontal na polia': { motion: 'Seated at a lat pulldown machine, thighs locked under the knee pads, holding a long wide bar overhead with a wide overhand grip. The bar is pulled down in front of the face to the upper chest, elbows driving down and back, then rises slowly until the arms are straight overhead.' },
  'Remada baixa na polia': { motion: 'Seated on a low seated-row cable machine, feet on the foot platform, knees slightly bent, back straight. Holding a V-handle attached to a LOW pulley at foot level, the person pulls the handle horizontally to the belly, squeezing the shoulder blades together, then extends the arms forward slowly.' },
  'Remada com elástico': { motion: 'Standing facing a resistance band anchored to a post at chest height in front of the person, one band end in each hand, arms straight forward. The hands are pulled straight back toward the ribs, elbows close to the body and moving backward, shoulder blades squeezing, then the arms extend forward again. It is a row, not a fly.' },
  'Remada curvada com barra': { motion: 'Standing with the torso hinged forward about 45 degrees, flat back, knees slightly bent, holding a loaded barbell with straight arms below the chest. The barbell is pulled up to the belly button, elbows going back, then lowered until the arms are straight. The bar moves up and down several times.' },
  'Remada unilateral com halter': { motion: 'One knee and the same-side hand rest on a flat bench, torso parallel to the floor, the other foot on the floor. The free hand holds a dumbbell hanging straight down and pulls it up to the hip, elbow close to the body, then lowers it slowly.' },
  'Crucifixo inverso com halteres': { motion: 'Standing with the torso hinged forward almost parallel to the floor, flat back, one light dumbbell in each hand hanging below the chest. Both arms are raised out to the sides until they are level with the shoulders, forming a T, then lowered slowly. Elbows slightly bent.' },
  'Desenvolvimento na máquina': { motion: 'Seated upright on a shoulder press machine, back against the pad, gripping the two handles at shoulder height in front of the shoulders. The handles are pressed straight up overhead until the arms are almost straight, then lowered back to shoulder height.' },
  'Elevação lateral com elástico': { motion: 'Standing with both feet on the middle of a resistance band, one band end in each hand at the sides of the thighs. Both arms are raised OUT TO THE SIDES, not to the front, until the hands reach shoulder height, forming a T, then lowered slowly.' },
  'Face pull na polia': { motion: 'Standing facing a cable pulley set at face height, holding a rope attachment with both hands, arms extended forward. The rope is pulled toward the forehead while the elbows flare high and wide to the sides and the hands separate beside the ears, then the arms extend forward again.' },
  'Rosca direta com barra': { motion: 'Standing upright holding a long straight BARBELL with both hands, underhand grip shoulder-width apart, arms straight in front of the thighs. Elbows stay pinned at the sides while the barbell is curled up to the shoulders and lowered slowly. One barbell held with both hands, no dumbbells.' },
  'Mergulho no banco': { motion: 'Sitting on the edge of a flat bench, hands on the bench edge beside the hips, then the hips slide forward off the bench with the legs extended in front. The body lowers straight down by bending the elbows to about 90 degrees behind the back, then pushes back up by straightening the arms. The hips stay in front of the bench, not seated on it.' },
  'Tríceps na polia (corda)': { motion: 'Standing facing a high cable pulley, holding a rope attachment with both hands, elbows pinned at the sides of the torso. The forearms push the rope down until the arms are fully straight, the rope ends spreading apart at the bottom, then return up to chest height. The upper arms do not move.' },
  'Agachamento búlgaro': { motion: 'Standing about one stride in front of a flat bench, facing away from it, with the top of the BACK foot resting on the bench behind. The body lowers straight down by bending the front knee until the front thigh is parallel to the floor and the back knee approaches the floor, then rises. The front foot stays planted.' },
  'Agachamento goblet': { motion: 'Standing with feet shoulder-width apart, holding one dumbbell vertically against the chest with both hands. The person squats down, hips back and down, chest up, heels on the floor, until the thighs are parallel to the floor, then stands back up.' },
  'Leg press 45°': { motion: 'Sitting in a 45-degree leg press machine, back against the reclined seat, feet hip-width on the large platform above. The knees bend to lower the platform toward the chest until the knees reach about 90 degrees, then the legs press the platform back up without locking the knees.' },
  'Mesa flexora': { motion: 'Lying face down on a lying leg curl machine, holding the handles at the front, the back of the ankles under the padded roller. The knees bend to curl the roller up toward the glutes, then lower slowly until the legs are almost straight. The hips stay down on the pad.' },
  'Panturrilha em pé': { motion: 'Standing on the edge of a step platform with only the balls of both feet on the step and the heels hanging off. Both heels rise as high as possible onto the toes, pause, then lower slowly below the step level. The legs stay straight and both feet move together.' },
  'Stiff com halteres': { motion: 'Standing tall holding a dumbbell in each hand in front of the thighs, knees slightly bent. The hips push far back and the torso hinges forward with a flat back while the dumbbells slide down close to the legs to below the knees, then the hips drive forward to stand tall again.' },
  'Cadeira abdutora': { motion: 'Sitting upright in a hip abduction machine, back against the pad, the outside of both knees against the padded arms. The legs push outward to open the knees wide apart against the resistance, then close back together slowly.' },
  'Elevação pélvica com barra': { motion: 'Sitting on the floor with the upper back resting against the side of a flat bench, knees bent, feet flat on the floor, a padded barbell resting across the hips. The hips drive up until the torso and thighs form a straight horizontal line, knees at 90 degrees, then lower back toward the floor.' },
  'Ponte de glúteos': { motion: 'Lying on the BACK on an exercise mat, knees bent, feet flat on the floor, arms flat on the mat beside the body. The hips lift off the mat until shoulders, hips and knees form a straight line, pause, then lower slowly back down. The shoulders and head stay on the mat.' },
  'Prancha frontal': { motion: 'Forearm plank on an exercise mat: both FOREARMS and the toes on the mat, elbows directly under the shoulders, body in one straight line from head to heels, held still. Only steady breathing; the body does not move up and down.' },
  'Caminhada ao ar livre': { motion: 'Walking at a brisk, steady pace with an upright posture and natural arm swing, toward and past the camera.', scene: 'Outdoors in a sunny city park on a paved walking path with trees, real daylight. Not in a gym.' },
  'Swing com kettlebell': { motion: 'Standing with feet slightly wider than the shoulders, holding one kettlebell with both hands. The hips hinge back as the kettlebell swings back between the legs, then the hips snap forward powerfully and the straight arms swing the kettlebell up to chest height, then it swings back down between the legs. Continuous swinging motion.' },
  'Gato-camelo': { motion: 'On all fours on an exercise mat: hands under the shoulders, knees under the hips. The spine slowly rounds up toward the ceiling with the head tucked down, then slowly arches down with the chest forward and the head lifted, alternating smoothly.' },
  'Mobilidade de quadril (90/90)': { motion: 'Sitting upright on an exercise mat with both knees bent at 90 degrees and both legs resting to the same side: the front leg rotated outward in front of the body and the back leg rotated inward to the side. Keeping the feet on the floor, both knees rotate together to the other side so the legs switch to the mirror 90/90 position, then back.' },
  'Rotação torácica em quatro apoios': { motion: 'On all fours on an exercise mat, hands under the shoulders, knees under the hips. One hand is placed behind the head; the torso rotates to open that elbow up toward the ceiling while the eyes follow it, then rotates back down to point the elbow at the opposite wrist. The knees and the supporting hand stay planted.' },
}

const DEFAULT_SCENE = 'Clean modern gym with dark graphite walls and soft lime-green accent lighting, even studio lighting, realistic, 720p, no text on screen.'

/**
 * Prompt do vídeo. Descrição em inglês (melhor aderência dos modelos) com o nome e a instrução
 * originais em português, que são a referência de execução cadastrada no app.
 */
export function buildPrompt(ex: Pick<LibraryExercise, 'name' | 'equipment' | 'instructions'>): string {
  const dir = EXERCISE_DIRECTIONS[ex.name]
  const parts = [
    `Fitness instructional video demonstrating the exercise "${ex.name}" (Brazilian Portuguese name).`,
    `Equipment: ${equipmentInEnglish(ex.equipment)}.`,
    dir ? `Exact movement: ${dir.motion}` : '',
    ex.instructions ? `Correct technique, as described by the coach (in Portuguese): "${ex.instructions.trim()}"` : '',
    'Exactly ONE adult athlete in the whole frame, alone: no coach, no trainer, no second person, no spectators.',
    'The athlete wears plain dark athletic clothing and performs 2 to 3 slow, controlled repetitions from the very first second, with perfect, safe form and full range of motion.',
    'Static camera on a tripod, full body always in frame, side or three-quarter view that clearly shows the joint angles.',
    dir?.scene ? `${dir.scene} Realistic, 720p, no text on screen.` : DEFAULT_SCENE,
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
