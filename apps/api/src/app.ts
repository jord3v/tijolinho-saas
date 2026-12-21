// Composição da API (mesma arquitetura do Controle Financeiro
// Pessoal): um Worker servindo front (apps/web/dist) e API na mesma
// origem. Aqui só middleware de segurança da API, registro dos
// módulos de domínio e o cron; regra de negócio vive nos módulos.
import { Hono } from 'hono'
import { pushSubscriptions } from './db/schema'
import { createRuntime } from './lib/runtime'
import { registerAccount } from './modules/account'
import { registerAdmin } from './modules/admin'
import { registerAuth } from './modules/auth'
import { registerChallenges } from './modules/challenges'
import { registerDeposits } from './modules/deposits'
import { registerGoogle } from './modules/google'
import { registerMedals } from './modules/medals'
import { registerNotifications } from './modules/notifications'
import { dispatchPush } from './modules/push'
import type { AppEnv, Env } from './lib/context'

export type { Env } from './lib/context'

export function createApp() {
  const app = new Hono<AppEnv>()
  const rt = createRuntime()

  // Headers de segurança e cache só na API. O HTML da SPA é servido
  // pelos assets com a CSP própria (index.ts), para nunca bloquear
  // os scripts do app em deep link (lição do Controle).
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const contentLength = Number(c.req.header('Content-Length') ?? 0)
      if (contentLength > 65_536) return c.json({ error: 'Requisição muito grande.' }, 413)
      const bodyText = await c.req.raw.clone().text().catch(() => '')
      if (bodyText.length > 65_536) return c.json({ error: 'Requisição muito grande.' }, 413)
      // CSRF em camadas: SameSite=Lax + Origin + Sec-Fetch-Site.
      if (c.req.header('Sec-Fetch-Site') === 'cross-site') {
        return c.json({ error: 'Origem não permitida.' }, 403)
      }
      const origin = c.req.header('Origin')
      if (origin) {
        try {
          if (new URL(origin).host !== new URL(c.req.url).host) {
            return c.json({ error: 'Origem não permitida.' }, 403)
          }
        } catch {
          return c.json({ error: 'Origem não permitida.' }, 403)
        }
      }
    }
    await next()
    c.header('Cache-Control', 'no-store')
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'no-referrer')
    if (new URL(c.req.url).protocol === 'https:') {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
  })

  app.get('/api/health', (c) => c.json({ ok: true }))
  registerAuth(app, rt)
  registerGoogle(app, rt)
  registerAccount(app, rt)
  registerAdmin(app, rt)
  registerChallenges(app, rt)
  registerDeposits(app, rt)
  registerMedals(app, rt)
  registerNotifications(app, rt)

  app.notFound((c) => c.json({ error: 'Rota não encontrada.' }, 404))
  app.onError((error, c) => {
    console.error(error)
    return c.json({ error: 'Erro interno. Tente novamente.' }, 500)
  })

  // Cron diário (9h America/Sao_Paulo): limpeza de sessões/tentativas/
  // tokens vencidos + vencimento/sequência de quem tem aparelho
  // assinado, empurrando push com o app fechado.
  const runScheduled = async (
    env: Env,
    opts: { fetchFn?: typeof fetch; now?: Date } = {}
  ): Promise<unknown> => {
    const database = rt.db(env)
    await rt.cleanupAuthTables(database)
    const totals = { users: 0, pushes: 0, notifications: 0, dead: 0, deferred: 0 }
    const rows = await database
      .selectDistinct({ userId: pushSubscriptions.userId })
      .from(pushSubscriptions)
    for (const row of rows) {
      totals.users += 1
      try {
        await rt.syncDerivedNotifications(database, row.userId)
        const stats = await dispatchPush(database, env, row.userId, opts)
        totals.pushes += stats.pushes
        totals.notifications += stats.notifications
        totals.dead += stats.dead
        totals.deferred += stats.deferred
      } catch {
        /* segue para o próximo usuário */
      }
    }
    return totals
  }
  ;(app as unknown as { runScheduledPush: typeof runScheduled }).runScheduledPush = runScheduled
  return app
}

export const app = createApp()

export async function runScheduledPush(
  env: Env,
  opts: { fetchFn?: typeof fetch; now?: Date } = {}
): Promise<unknown> {
  return (
    app as unknown as {
      runScheduledPush: (env: Env, opts?: { fetchFn?: typeof fetch; now?: Date }) => Promise<unknown>
    }
  ).runScheduledPush(env, opts)
}
