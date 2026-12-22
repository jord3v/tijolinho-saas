import { app, runScheduledPush, type Env } from './app'

// Headers de segurança também no HTML/assets (antes só a API tinha).
// A CSP permite só o que a interface realmente usa: scripts e estilos
// da própria origem (estilo inline do Vue) e imagens data: (cédulas
// e favicon). Nenhuma imagem externa: a landing de divulgação vive
// fora do sistema, em landing/index.html no repositório.
const HTML_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ')

function withSecurityHeaders(response: Response, request: Request): Response {
  const headers = new Headers(response.headers)
  const pathname = new URL(request.url).pathname
  // Service worker, manifest e HTML nunca presos em cache: deploy
  // novo assume na hora e o PWA instalado não fica em versão velha
  // (o HTML aponta para os assets com hash da versão atual).
  const contentType = headers.get('Content-Type') ?? ''
  if (
    pathname === '/sw.js' ||
    pathname === '/manifest.webmanifest' ||
    contentType.includes('text/html')
  ) {
    headers.set('Cache-Control', 'no-cache')
  }
  if (pathname === '/sw.js') {
    headers.set('Service-Worker-Allowed', '/')
  }
  headers.set('Content-Security-Policy', HTML_CSP)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('X-Frame-Options', 'DENY')
  if (new URL(request.url).protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  })
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      return app.fetch(request, env, ctx)
    }
    const asset = await env.ASSETS.fetch(request)
    if (asset.status !== 404) return withSecurityHeaders(asset, request)
    // Asset inexistente é 404 de verdade; só rotas da SPA caem no index.html.
    if (url.pathname.startsWith('/assets/')) return withSecurityHeaders(asset, request)
    const accept = request.headers.get('Accept') ?? ''
    if (!accept.includes('text/html')) return withSecurityHeaders(asset, request)
    const index = await env.ASSETS.fetch(new Request(new URL('/', url), request))
    return withSecurityHeaders(index, request)
  },

  // Cron diário das 12h UTC = 9h em America/Sao_Paulo (sem horário de
  // verão no Brasil): sincroniza vencimento/sequência de quem tem
  // aparelho assinado e empurra o push com o app fechado.
  async scheduled(
    _event: ScheduledEvent,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    ctx.waitUntil(
      runScheduledPush(env).then(
        (totals) => console.log(JSON.stringify({ event: 'push_scheduled', totals })),
        (error) =>
          console.error(
            JSON.stringify({
              event: 'push_scheduled_failed',
              error: error instanceof Error ? error.message.slice(0, 200) : 'unknown'
            })
          )
      )
    )
  }
}
