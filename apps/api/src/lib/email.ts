// E-mail transacional opcional via Resend. Sem RESEND_API_KEY +
// EMAIL_FROM configurados no Worker, nada é simulado: a interface
// diz que recuperação/verificação estão pendentes e os endpoints
// respondem de forma genérica sem criar expectativa de envio.
// Para ligar: criar conta no Resend, verificar o domínio/remetente,
// e configurar os secrets RESEND_API_KEY e EMAIL_FROM (ver README).
import type { Env } from './context'

export function emailConfigured(env: Env): boolean {
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM)
}

export async function sendEmail(
  env: Env,
  input: { to: string; subject: string; text: string }
): Promise<boolean> {
  if (!emailConfigured(env)) return false
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        text: input.text
      })
    })
    return response.ok
  } catch {
    return false
  }
}
