import {
  Activity,
  Bot,
  CalendarCheck,
  CreditCard,
  Droplets,
  Dumbbell,
  Gauge,
  LayoutDashboard,
  Salad,
  Settings,
  ShieldCheck,
  User,
  Users,
  Utensils,
  Video,
  Wallet,
  Cpu,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Exibir na barra inferior do mobile (máx. 4 + "Mais"). */
  mobilePrimary?: boolean
}

export const memberNav: NavItem[] = [
  { to: '/dashboard', label: 'Início', icon: LayoutDashboard, mobilePrimary: true },
  { to: '/nutrition', label: 'Nutrição', icon: Salad, mobilePrimary: true },
  { to: '/workouts', label: 'Treinos', icon: Dumbbell, mobilePrimary: true },
  { to: '/hydration', label: 'Hidratação', icon: Droplets },
  { to: '/evolution', label: 'Evolução', icon: Activity },
  { to: '/routine', label: 'Minha rotina', icon: CalendarCheck },
  { to: '/assistant', label: 'Assistente', icon: Bot, mobilePrimary: true },
  { to: '/profile', label: 'Perfil', icon: User },
  { to: '/subscription', label: 'Assinatura', icon: CreditCard },
]

export const adminNav: NavItem[] = [
  { to: '/admin', label: 'Visão geral', icon: Gauge },
  { to: '/admin/users', label: 'Usuários', icon: Users },
  { to: '/admin/subscriptions', label: 'Assinaturas', icon: ShieldCheck },
  { to: '/admin/payments', label: 'Pagamentos', icon: Wallet },
  { to: '/admin/foods', label: 'Alimentos', icon: Utensils },
  { to: '/admin/exercises', label: 'Exercícios', icon: Dumbbell },
  { to: '/admin/videos', label: 'Vídeos', icon: Video },
  { to: '/admin/ai', label: 'Inteligência artificial', icon: Cpu },
  { to: '/admin/settings', label: 'Configurações', icon: Settings },
]
