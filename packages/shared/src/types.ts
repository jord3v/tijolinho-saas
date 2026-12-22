import type { ChallengeType, Difficulty } from './challenge'

export type { ChallengeType, Difficulty }

export interface PublicUser {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  emailVerified: boolean
  createdAt: number
}

export interface SessionInfo {
  id: string
  createdAt: number
  expiresAt: number
  lastSeenAt: number | null
  userAgent: string | null
  current: boolean
}

export interface AdminUserRow {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  status: 'active' | 'disabled'
  createdAt: number
  lastLoginAt: number | null
  challengesCount: number
  depositsCount: number
  completedDepositsCount: number
}

export interface AdminOverview {
  usersTotal: number
  usersActive7d: number
  usersActive30d: number
  usersDisabled: number
  challengesTotal: number
  depositsTotal: number
  depositsCompleted: number
  signupsLast30d: number
}

export interface ChallengeDeposit {
  id: string
  /** Posição no desafio: semana (52 semanas) ou caixinha (caixinhas). */
  position: number
  amountCents: number
  /** Data planejada; caixinhas não têm data, é null. */
  dueDate: string | null
  completedAt: number | null
}

export interface ChallengeSummary {
  id: string
  type: ChallengeType
  name: string
  // 52 semanas (null nas caixinhas)
  initialAmountCents: number | null
  startDate: string | null
  depositWeekday: number | null
  // Caixinhas (null nas 52 semanas)
  depositCount: number | null
  notesCents: number[]
  difficulty: Difficulty | null
  /** Ocultar as caixinhas já depositadas (preferência salva por desafio). */
  hideCompleted: boolean
  totalCents: number
  savedCents: number
  remainingCents: number
  progressPercent: number
  completedCount: number
  depositsCount: number
  nextDeposit: ChallengeDeposit | null
  createdAt: number
  updatedAt: number
}

export interface ChallengeDetail extends ChallengeSummary {
  deposits: ChallengeDeposit[]
}

export interface OverviewNextDeposit {
  challengeId: string
  challengeName: string
  type: ChallengeType
  deposit: ChallengeDeposit
}

export interface OverviewRecentDeposit {
  challengeId: string
  challengeName: string
  type: ChallengeType
  position: number
  amountCents: number
  completedAt: number
}

/** Um dia do gráfico de atividade (estilo GitHub) da Visão geral. */
export interface OverviewActivityDay {
  /** Data do depósito em America/Sao_Paulo, YYYY-MM-DD. */
  date: string
  count: number
  totalCents: number
}

export interface Overview {
  totalSavedCents: number
  totalGoalCents: number
  remainingCents: number
  progressPercent: number
  challenges: ChallengeSummary[]
  nextDeposit: OverviewNextDeposit | null
  recentDeposits: OverviewRecentDeposit[]
  /** Depósitos concluídos por dia, últimos 12 meses, só do usuário. */
  activity: OverviewActivityDay[]
  medals: MedalsSummary
}

/** Medalha já conquistada, com o feito e a data. */
export interface EarnedMedal {
  id: string
  name: string
  description: string
  icon: string
  earnedAt: number
}

export interface MedalsSummary {
  earnedCount: number
  total: number
  secretCount: number
  currentStreak: number
  bestStreak: number
  recent: EarnedMedal[]
}

/** Medalha ainda não conquistada: só nome e ícone (cinza na tela).
 *  Requisito, progresso e data nunca atravessam a API. */
export interface LockedMedal {
  name: string
  icon: string
}

export interface MedalsGallery extends MedalsSummary {
  earned: EarnedMedal[]
  locked: LockedMedal[]
}

export type NotificationType =
  | 'medal_unlocked'
  | 'challenge_completed'
  | 'deposit_due'
  | 'deposit_overdue'
  | 'streak_risk'

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  body: string
  href: string
  readAt: number | null
  createdAt: number
}

export interface NotificationsPage {
  notifications: AppNotification[]
  unreadCount: number
}
