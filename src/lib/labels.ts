import type { ActivityLevel, ExperienceLevel, Goal, MealType, MuscleGroup, TrainingLocation } from '@/types/domain'

export const goalLabels: Record<Goal, string> = {
  weight_loss: 'Emagrecimento',
  fat_loss: 'Perda de gordura corporal',
  visceral_fat_reduction: 'Redução de gordura visceral',
  muscle_gain: 'Ganho de massa muscular',
  hypertrophy: 'Hipertrofia',
  definition: 'Definição muscular',
  recomposition: 'Recomposição corporal',
  conditioning: 'Melhora do condicionamento',
  health: 'Saúde e qualidade de vida',
}

export const activityLabels: Record<ActivityLevel, { label: string; hint: string }> = {
  sedentary: { label: 'Sedentário', hint: 'Pouco ou nenhum exercício, trabalho sentado' },
  light: { label: 'Levemente ativo', hint: 'Exercício leve 1 a 3 dias por semana' },
  moderate: { label: 'Moderadamente ativo', hint: 'Exercício moderado 3 a 5 dias por semana' },
  very_active: { label: 'Muito ativo', hint: 'Exercício intenso 6 a 7 dias por semana' },
  extra_active: { label: 'Extremamente ativo', hint: 'Treinos intensos diários ou trabalho físico pesado' },
}

export const mealLabels: Record<MealType, string> = {
  breakfast: 'Café da manhã',
  morning_snack: 'Lanche da manhã',
  lunch: 'Almoço',
  afternoon_snack: 'Lanche da tarde',
  dinner: 'Jantar',
  supper: 'Ceia',
}

export const MEAL_ORDER: MealType[] = ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'supper']

export const muscleLabels: Record<MuscleGroup, string> = {
  chest: 'Peito',
  back: 'Costas',
  shoulders: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  legs: 'Pernas',
  glutes: 'Glúteos',
  abs: 'Abdômen',
  cardio: 'Cardio',
  mobility: 'Mobilidade',
}

export const experienceLabels: Record<ExperienceLevel, string> = {
  beginner: 'Iniciante',
  intermediate: 'Intermediário',
  advanced: 'Avançado',
}

export const locationLabels: Record<TrainingLocation, string> = {
  gym: 'Academia',
  home: 'Casa',
  outdoor: 'Ao ar livre',
}

export const weekdayLabels = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'] as const
export const weekdayShort = ['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const

export const EQUIPMENT_OPTIONS = [
  'Halteres', 'Barra', 'Anilhas', 'Banco', 'Máquinas', 'Polia/cabo', 'Elásticos', 'Kettlebell',
  'Barra fixa', 'Esteira', 'Bicicleta ergométrica', 'Corda', 'Colchonete', 'Nenhum (peso corporal)',
]

/** Categorias para a seleção visual de alimentos na anamnese (apenas nomes; sem valores nutricionais). */
export const FOOD_CATEGORIES: { key: string; label: string; emoji: string; items: string[] }[] = [
  { key: 'proteins', label: 'Proteínas', emoji: '🍗', items: ['Frango', 'Carne bovina', 'Carne suína', 'Peixe', 'Ovos', 'Atum', 'Sardinha', 'Camarão', 'Tofu', 'Queijo cottage'] },
  { key: 'carbs', label: 'Carboidratos', emoji: '🍚', items: ['Arroz', 'Feijão', 'Batata', 'Batata-doce', 'Mandioca', 'Macarrão', 'Pão', 'Aveia', 'Tapioca', 'Cuscuz', 'Milho', 'Quinoa'] },
  { key: 'vegetables', label: 'Legumes e verduras', emoji: '🥦', items: ['Alface', 'Tomate', 'Brócolis', 'Cenoura', 'Abobrinha', 'Couve', 'Espinafre', 'Pepino', 'Beterraba', 'Abóbora', 'Chuchu', 'Vagem'] },
  { key: 'fruits', label: 'Frutas', emoji: '🍌', items: ['Banana', 'Maçã', 'Mamão', 'Laranja', 'Morango', 'Abacaxi', 'Melancia', 'Manga', 'Uva', 'Abacate', 'Kiwi', 'Pera'] },
  { key: 'dairy', label: 'Laticínios', emoji: '🥛', items: ['Leite', 'Iogurte natural', 'Queijo minas', 'Requeijão', 'Muçarela', 'Kefir'] },
  { key: 'fats', label: 'Gorduras e oleaginosas', emoji: '🥜', items: ['Azeite', 'Castanhas', 'Amendoim', 'Pasta de amendoim', 'Chia', 'Linhaça', 'Manteiga'] },
]

export const COMMON_ALLERGENS = ['Leite', 'Ovo', 'Amendoim', 'Castanhas', 'Soja', 'Trigo', 'Peixes', 'Crustáceos', 'Gergelim']
export const COMMON_INTOLERANCES = ['Lactose', 'Glúten', 'FODMAPs', 'Frutose']
export const DIET_STYLES = ['Vegetariana', 'Vegana', 'Sem carne vermelha', 'Sem carne suína', 'Kosher', 'Halal']

/** Grupos de alimentos usados pela TACO/TBCA (categoria da biblioteca nutricional). */
export const FOOD_DB_CATEGORIES = [
  'Cereais e derivados',
  'Verduras, hortaliças e derivados',
  'Frutas e derivados',
  'Gorduras e óleos',
  'Pescados e frutos do mar',
  'Carnes e derivados',
  'Leite e derivados',
  'Bebidas',
  'Ovos e derivados',
  'Produtos açucarados',
  'Miscelâneas',
  'Outros alimentos industrializados',
  'Alimentos preparados',
  'Leguminosas e derivados',
  'Nozes e sementes',
] as const
