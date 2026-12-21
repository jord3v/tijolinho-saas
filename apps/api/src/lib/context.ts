// Tipos e constantes compartilhados do servidor. Os módulos de
// domínio recebem um Runtime (lib/runtime.ts) com os helpers comuns;
// nenhum módulo importa o app.ts (sem ciclo).
import type { Context, Next } from 'hono'
import type { drizzle } from 'drizzle-orm/d1'
import type { challengeDeposits, challenges, users } from '../db/schema'
import type { EarnedMedal, MedalsEvaluation } from '../modules/medals'
import type { PushEnv } from '../modules/push'
import type { ChallengeDeposit, ChallengeSummary, MedalsSummary, PublicUser } from '@tijolinho/shared/types'

export interface Env extends PushEnv {
  DB: D1Database
  ASSETS: Fetcher
  APP_NAME?: string
  /** E-mail que vira admin ao se cadastrar (variável do Worker). */
  ADMIN_EMAIL?: string
  /** E-mail transacional opcional (Resend). Sem isto, recuperação de
   *  senha e verificação ficam honestamente pendentes na interface. */
  RESEND_API_KEY?: string
  EMAIL_FROM?: string
  APP_URL?: string
  /** Login Google opcional (credencial própria deste app no Google
   *  Cloud, com redirect /api/auth/google/callback). Sem isto, o
   *  botão não aparece e nada é simulado. */
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
}

export type Db = ReturnType<typeof drizzle>
export type UserRow = typeof users.$inferSelect
export type ChallengeRow = typeof challenges.$inferSelect
export type DepositRow = typeof challengeDeposits.$inferSelect

export interface AppVariables {
  user: UserRow
  sessionId: string
}
export interface AppEnv {
  Bindings: Env
  Variables: AppVariables
}
export type AppContext = Context<AppEnv>

export const SESSION_COOKIE = 'tijolinho_session'
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const MAX_CHALLENGES_PER_USER = 100

export interface Runtime {
  db(env: Env): Db
  publicUser(row: UserRow): PublicUser
  readJson(c: AppContext): Promise<unknown>
  depositFromRow(row: DepositRow): ChallengeDeposit
  summarize(challenge: ChallengeRow, deposits: DepositRow[]): ChallengeSummary
  currentUser(c: AppContext): Promise<UserRow | null>
  startSession(c: AppContext, database: Db, userId: string): Promise<void>
  cleanupAuthTables(database: Db): Promise<void>
  requireUser(c: AppContext, next: Next): Promise<Response | void>
  requireAdmin(c: AppContext, next: Next): Promise<Response | void>
  ownChallenge(database: Db, userId: string, challengeId: string): Promise<ChallengeRow | null>
  depositsOf(database: Db, challengeId: string): Promise<DepositRow[]>
  depositInserts(database: Db, rows: DepositRow[]): any[]
  syncMedals(
    database: Db,
    userId: string
  ): Promise<{ evaluation: MedalsEvaluation; newly: EarnedMedal[] }>
  medalsSummary(evaluation: MedalsEvaluation): MedalsSummary
  dispatchImmediatePush(c: AppContext, userId: string): void
  syncDerivedNotifications(database: Db, userId: string): Promise<void>
}
