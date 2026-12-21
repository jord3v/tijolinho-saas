import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    // Papel decidido só no servidor: 'admin' apenas para o e-mail de
    // ADMIN_EMAIL no cadastro; cliente nunca envia papel.
    role: text('role').notNull().default('user'),
    status: text('status').notNull().default('active'),
    emailVerifiedAt: integer('email_verified_at'),
    googleSub: text('google_sub').unique(),
    termsAcceptedAt: integer('terms_accepted_at'),
    lastLoginAt: integer('last_login_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull()
  },
  (table) => [index('users_email_idx').on(table.email)]
)

// O id da sessão é o SHA-256 do token opaco enviado no cookie; o token em si
// nunca é guardado no banco, então um vazamento do banco não entrega sessões.
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
    lastSeenAt: integer('last_seen_at'),
    userAgent: text('user_agent'),
    ipAddress: text('ip_address')
  },
  (table) => [index('sessions_user_idx').on(table.userId), index('sessions_expires_idx').on(table.expiresAt)]
)

// Tentativas de autenticação (login/cadastro/recuperação) para o
// rate limit por IP+e-mail e a trava progressiva.
export const authAttempts = sqliteTable(
  'auth_attempts',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull().default('login'),
    email: text('email').notNull(),
    ipAddress: text('ip_address'),
    success: integer('success').notNull().default(0),
    createdAt: integer('created_at').notNull()
  },
  (table) => [
    index('auth_attempts_email_created_idx').on(table.email, table.createdAt),
    index('auth_attempts_ip_created_idx').on(table.ipAddress, table.createdAt),
    index('auth_attempts_kind_created_idx').on(table.kind, table.createdAt)
  ]
)

// Tokens de uso único (recuperação de senha / verificação de e-mail).
// Só o SHA-256 do token fica no banco; expira e morre no primeiro uso.
export const authTokens = sqliteTable(
  'auth_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull(),
    expiresAt: integer('expires_at').notNull(),
    usedAt: integer('used_at'),
    createdAt: integer('created_at').notNull()
  },
  (table) => [
    index('auth_tokens_user_idx').on(table.userId),
    index('auth_tokens_expires_idx').on(table.expiresAt)
  ]
)

export const challenges = sqliteTable(
  'challenges',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull().default('weeks52'),
    name: text('name').notNull(),
    // 52 semanas (null nas caixinhas)
    initialAmountCents: integer('initial_amount_cents'),
    startDate: text('start_date'),
    depositWeekday: integer('deposit_weekday'),
    // Caixinhas (null nas 52 semanas)
    depositCount: integer('deposit_count'),
    notesCents: text('notes_cents'),
    difficulty: text('difficulty'),
    hideCompleted: integer('hide_completed').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull()
  },
  (table) => [index('challenges_user_idx').on(table.userId)]
)

export const challengeDeposits = sqliteTable(
  'challenge_deposits',
  {
    id: text('id').primaryKey(),
    challengeId: text('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    // Posição: semana nas 52 semanas, caixinha nas caixinhas.
    weekNumber: integer('week_number').notNull(),
    amountCents: integer('amount_cents').notNull(),
    dueDate: text('due_date'),
    completedAt: integer('completed_at'),
    createdAt: integer('created_at').notNull()
  },
  (table) => [
    index('challenge_deposits_challenge_idx').on(table.challengeId),
    uniqueIndex('challenge_deposits_challenge_week_idx').on(table.challengeId, table.weekNumber)
  ]
)

// Medalhas conquistadas (recalculadas do estado real dos depósitos;
// sacar pode remover a linha e a medalha volta a bloqueada).
export const userMedals = sqliteTable(
  'user_medals',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    medalId: text('medal_id').notNull(),
    earnedAt: integer('earned_at').notNull()
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.medalId] }),
    index('user_medals_user_idx').on(table.userId)
  ]
)

// Central de notificações: avisos persistidos por usuário, deduplicados
// pela chave (dedupe_key) para o mesmo evento não virar spam ao abrir
// o app várias vezes. A central também é a fonte do Web Push.
export const notifications = sqliteTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    href: text('href').notNull(),
    dedupeKey: text('dedupe_key').notNull(),
    readAt: integer('read_at'),
    createdAt: integer('created_at').notNull()
  },
  (table) => [
    uniqueIndex('notifications_user_dedupe_idx').on(table.userId, table.dedupeKey),
    index('notifications_user_created_idx').on(table.userId, table.createdAt),
    index('notifications_user_read_idx').on(table.userId, table.readAt)
  ]
)

// Configurações do serviço (chave/valor). Guarda, por exemplo, o par
// VAPID gerado automaticamente na primeira ativação do push — nenhum
// segredo obrigatório no deploy e nada no repositório.
export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull()
})

// Assinatura de Web Push de um aparelho/navegador. O endpoint é único:
// se outro usuário ativar no mesmo aparelho, a assinatura muda de dono.
export const pushSubscriptions = sqliteTable(
  'push_subscriptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    lastSentAt: integer('last_sent_at')
  },
  (table) => [
    uniqueIndex('push_subscriptions_endpoint_idx').on(table.endpoint),
    index('push_subscriptions_user_idx').on(table.userId)
  ]
)

// Um push por aparelho para cada notificação. `skipped` é a linha de
// base da ativação: avisos antigos não disparam em rajada.
export const pushDeliveries = sqliteTable(
  'push_deliveries',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    notificationId: text('notification_id')
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    subscriptionId: text('subscription_id')
      .notNull()
      .references(() => pushSubscriptions.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('sending'),
    error: text('error'),
    createdAt: integer('created_at').notNull(),
    sentAt: integer('sent_at')
  },
  (table) => [
    uniqueIndex('push_deliveries_dedupe_idx').on(table.notificationId, table.subscriptionId),
    index('push_deliveries_user_idx').on(table.userId, table.createdAt)
  ]
)
