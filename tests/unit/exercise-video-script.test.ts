import { describe, expect, it } from 'vitest'
import { buildPrompt, equipmentInEnglish, estimateCostUsd, parseArgs, selectExercises, storagePathFor, type LibraryExercise } from '../../scripts/lib/exercise-video'

const ex = (over: Partial<LibraryExercise> = {}): LibraryExercise => ({
  id: 'e1',
  name: 'Supino reto com barra',
  muscle_group: 'chest',
  equipment: ['Barra', 'Banco', 'Anilhas'],
  difficulty: 'beginner',
  instructions: 'Desça a barra até o peito.',
  video_id: null,
  ...over,
})

describe('gerador de vídeos de exercício', () => {
  it('monta o prompt com nome, equipamento traduzido e instrução', () => {
    const p = buildPrompt(ex())
    expect(p).toContain('"Supino reto com barra"')
    expect(p).toContain('barbell, bench, weight plates')
    expect(p).toContain('Desça a barra até o peito.')
    expect(p).toContain('no text on screen')
  })

  it('usa a descrição detalhada do movimento e o cenário próprio quando existem', () => {
    const walk = buildPrompt(ex({ name: 'Caminhada ao ar livre', equipment: [], instructions: null }))
    expect(walk).toContain('Exact movement:')
    expect(walk).toContain('Not in a gym')
    expect(walk).not.toContain('graphite walls')
    expect(buildPrompt(ex())).toContain('Exactly ONE adult athlete')
  })

  it('trata exercício sem equipamento como peso corporal', () => {
    expect(equipmentInEnglish([])).toBe('no equipment, bodyweight only')
    expect(buildPrompt(ex({ equipment: [], instructions: null }))).not.toContain('as described by the coach')
  })

  it('estima custo pelos preços cadastrados', () => {
    expect(estimateCostUsd('google/veo-3.1-lite-generate-001', 8, 60)).toBe(14.4)
    expect(estimateCostUsd('google/veo-3.1-fast-generate-001', 8, 3)).toBe(2.4)
    expect(estimateCostUsd('desconhecido/modelo', 8, 1)).toBeNull()
  })

  it('seleciona só exercícios sem vídeo, com filtro e limite', () => {
    const all = [ex({ id: 'a', name: 'A' }), ex({ id: 'b', name: 'B', video_id: 'v' }), ex({ id: 'c', name: 'C' })]
    expect(selectExercises(all, {}).map((e) => e.id)).toEqual(['a', 'c'])
    expect(selectExercises(all, { replace: true }).map((e) => e.id)).toEqual(['a', 'b', 'c'])
    expect(selectExercises(all, { only: [' c '] }).map((e) => e.id)).toEqual(['c'])
    expect(selectExercises(all, { limit: 1 }).map((e) => e.id)).toEqual(['a'])
  })

  it('gera caminho no bucket por grupo muscular', () => {
    expect(storagePathFor({ id: 'x', muscle_group: 'legs' }, 123)).toBe('ai/legs/x-123.mp4')
  })

  it('valida argumentos e exige --confirm para gastar', () => {
    const a = parseArgs([])
    expect(a.confirm).toBe(false)
    expect(a.duration).toBe(8)
    expect(parseArgs(['--limit', '3', '--confirm']).limit).toBe(3)
    expect(() => parseArgs(['--duration', '5'])).toThrow()
    expect(() => parseArgs(['--limit', '0'])).toThrow()
    expect(() => parseArgs(['--model', 'x; rm'])).toThrow()
    expect(() => parseArgs(['--save-dir', 'a', '--upload-dir', 'b'])).toThrow()
  })
})
