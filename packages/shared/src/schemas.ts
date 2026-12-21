import { z } from 'zod'
import { NOTE_VALUES_CENTS, parseDate } from './challenge'

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(160, 'Use no máximo 160 caracteres.')
  .email('Informe um e-mail válido.')

// Política de senha do SaaS público: 10+ caracteres com letras e
// números (medidor na tela ajuda). O máximo evita abuso do custo do hash.
export const passwordSchema = z
  .string()
  .min(10, 'A senha deve ter pelo menos 10 caracteres.')
  .max(128, 'Use no máximo 128 caracteres.')
  .refine((value) => /[A-Za-zÀ-ÿ]/.test(value) && /\d/.test(value), {
    message: 'Use letras e números na senha.'
  })

// Cadastro aberto do SaaS: nome, e-mail, senha forte, aceite dos
// termos e honeypot anti-robô (campo invisível que humano não preenche).
export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe seu nome.').max(120, 'Use no máximo 120 caracteres.'),
    email: emailSchema,
    password: passwordSchema,
    passwordConfirmation: z.string().max(128, 'Use no máximo 128 caracteres.'),
    termsAccepted: z.literal(true, { message: 'Aceite os Termos de Uso para continuar.' }),
    website: z.string().max(200).optional().default('')
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    message: 'As senhas não conferem.',
    path: ['passwordConfirmation']
  })

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(120, 'Use no máximo 120 caracteres.')
})

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.').max(128),
    newPassword: passwordSchema,
    newPasswordConfirmation: z.string().max(128, 'Use no máximo 128 caracteres.')
  })
  .refine((data) => data.newPassword === data.newPasswordConfirmation, {
    message: 'As senhas não conferem.',
    path: ['newPasswordConfirmation']
  })

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Informe sua senha para confirmar.').max(128),
  confirmation: z.literal('EXCLUIR', { message: 'Digite EXCLUIR para confirmar.' })
})

export const adminUserStatusSchema = z.object({
  status: z.enum(['active', 'disabled'], { message: 'Escolha o estado do usuário.' })
})

export const forgotPasswordSchema = z.object({ email: emailSchema })

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(10, 'Link inválido ou vencido.').max(200),
    password: passwordSchema,
    passwordConfirmation: z.string().max(128, 'Use no máximo 128 caracteres.')
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    message: 'As senhas não conferem.',
    path: ['passwordConfirmation']
  })

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(10, 'Link inválido ou vencido.').max(200)
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe a senha.').max(128, 'Use no máximo 128 caracteres.')
})

// Data de depósito não pode ser futura (além de amanhã, por fuso):
// registrar depósito "do futuro" distorceria medalhas e sequência.
const completedDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data do depósito.')
  .refine((value) => parseDate(value) !== null, 'Informe uma data válida.')
  .refine(
    (value) => value <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    'A data do depósito não pode ser futura.'
  )

const challengeName = z
  .string()
  .trim()
  .min(2, 'Dê um nome ao desafio.')
  .max(80, 'Use no máximo 80 caracteres.')

export const weeks52ChallengeSchema = z.object({
  type: z.literal('weeks52').default('weeks52'),
  name: challengeName,
  // Centavos: de R$ 0,01 a R$ 10.000,00 de valor inicial.
  initialAmountCents: z
    .number()
    .int('Informe um valor válido.')
    .min(1, 'Informe um valor maior que zero.')
    .max(1_000_000, 'O valor inicial pode ser de até R$ 10.000,00.'),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data de início.')
    .refine((value) => parseDate(value) !== null, 'Informe uma data válida.'),
  depositWeekday: z
    .number()
    .int('Escolha o dia da semana do depósito.')
    .min(0, 'Escolha o dia da semana do depósito.')
    .max(6, 'Escolha o dia da semana do depósito.')
})

export const boxesChallengeSchema = z.object({
  type: z.literal('boxes'),
  name: challengeName,
  depositCount: z
    .number()
    .int('Informe a quantidade de depósitos.')
    .min(1, 'A quantidade de depósitos deve ser entre 1 e 500.')
    .max(500, 'A quantidade de depósitos deve ser entre 1 e 500.'),
  notesCents: z
    .array(z.number().int())
    .min(1, 'Selecione ao menos uma nota.')
    .max(7, 'Selecione ao menos uma nota.')
    .refine(
      (notes) =>
        notes.every((v) => (NOTE_VALUES_CENTS as readonly number[]).includes(v)) &&
        new Set(notes).size === notes.length,
      'Selecione ao menos uma nota.'
    ),
  difficulty: z.enum(['easy', 'medium', 'hard'], {
    message: 'Escolha o nível do desafio.'
  })
})

// Sem "type" no corpo, vale 52 semanas (compatibilidade com clientes
// anteriores às caixinhas).
export const challengeSchema = z.union([boxesChallengeSchema, weeks52ChallengeSchema])

export const challengePreferencesSchema = z.object({
  hideCompleted: z.boolean()
})

export const depositToggleSchema = z.object({
  completed: z.boolean(),
  // Data do depósito informada no modal (como no Controle Financeiro
  // Pessoal). Opcional e aditivo: sem ela, vale o instante do clique.
  completedDate: completedDateSchema.optional()
})

// IDs de uma seleção múltipla: teto de 500 acompanha o máximo de
// caixinhas de um desafio, sem repetidos.
const depositIdsSchema = z
  .array(z.string().trim().min(1, 'Selecione ao menos um depósito.').max(80))
  .min(1, 'Selecione ao menos um depósito.')
  .max(500, 'Selecione no máximo 500 depósitos por vez.')
  .refine((ids) => new Set(ids).size === ids.length, 'Há depósitos repetidos na seleção.')

// Depósito em lote (seleção múltipla): vários depósitos pendentes do
// mesmo desafio marcados de uma vez, com uma data para todos.
export const depositBatchSchema = z.object({
  depositIds: depositIdsSchema,
  completedDate: completedDateSchema.optional()
})

// Desmarcar em lote: vários depósitos já feitos do mesmo desafio
// voltam a pendentes de uma vez (espelho do depósito em lote).
export const depositUndoBatchSchema = z.object({
  depositIds: depositIdsSchema
})

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form'
    if (!fields[key]) fields[key] = issue.message
  }
  return fields
}

// Assinatura de Web Push do aparelho (endpoint + chaves do navegador).
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().trim().min(10, 'Assinatura inválida.').max(2048, 'Assinatura inválida.'),
  keys: z.object({
    p256dh: z.string().trim().min(10, 'Assinatura inválida.').max(256, 'Assinatura inválida.'),
    auth: z.string().trim().min(5, 'Assinatura inválida.').max(128, 'Assinatura inválida.')
  }),
  // Endpoint anterior quando o navegador trocou a assinatura
  // (pushsubscriptionchange) ou a chave VAPID mudou.
  replacesEndpoint: z.string().trim().max(2048).optional()
})

export const pushEndpointSchema = z.object({
  endpoint: z.string().trim().min(10, 'Assinatura inválida.').max(2048, 'Assinatura inválida.')
})
