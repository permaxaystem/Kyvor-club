import { describe, expect, it } from 'vitest'
import { compatibleExercises, isLowerBody, type LibraryExercise } from '@engine/training.ts'

const ex = (id: string, o: Partial<LibraryExercise>): LibraryExercise => ({ id, name: id, muscle_group: 'chest', secondary_muscles: [], equipment: [], locations: ['gym'], difficulty: 'beginner', ...o })

const lib = [
  ex('supino', { equipment: ['Barra', 'Banco'] }),
  ex('flexao', { locations: ['gym', 'home', 'outdoor'] }),
  ex('supino-halter-casa', { locations: ['home'], equipment: ['Halteres'] }),
  ex('muscle-up', { locations: ['outdoor'], difficulty: 'advanced' }),
  ex('crucifixo-maquina', { equipment: ['Máquinas'], difficulty: 'intermediate' }),
]

describe('compatibleExercises', () => {
  it('academia: equipamento presumido, nível respeitado', () => {
    expect(compatibleExercises(lib, { location: 'gym', level: 'beginner', equipment: [] }).map((e) => e.id)).toEqual(['supino', 'flexao'])
    expect(compatibleExercises(lib, { location: 'gym', level: 'intermediate', equipment: [] }).map((e) => e.id)).toContain('crucifixo-maquina')
  })
  it('casa: exige equipamentos declarados (case-insensitive)', () => {
    expect(compatibleExercises(lib, { location: 'home', level: 'advanced', equipment: [] }).map((e) => e.id)).toEqual(['flexao'])
    expect(compatibleExercises(lib, { location: 'home', level: 'advanced', equipment: ['halteres'] }).map((e) => e.id)).toEqual(['flexao', 'supino-halter-casa'])
  })
  it('não oferece exercício avançado a iniciante', () => {
    expect(compatibleExercises(lib, { location: 'outdoor', level: 'beginner', equipment: [] }).map((e) => e.id)).toEqual(['flexao'])
  })
  it('membros inferiores', () => {
    expect(isLowerBody('legs')).toBe(true)
    expect(isLowerBody('glutes')).toBe(true)
    expect(isLowerBody('back')).toBe(false)
  })
})
