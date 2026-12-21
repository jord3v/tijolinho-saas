# Tijolinho SaaS

**Construa sua reserva, um tijolinho por vez.**

Link público: https://tijolinho-saas.jord3v.workers.dev

Versão hospedada do Tijolinho: qualquer pessoa cria a conta pelo link
público e usa direto, sem self-hosted. Desafios de **52 semanas** e
**caixinhas** com cédulas reais, seleção direta Depositar/Sacar, 42
medalhas secretas, central de notificações, PWA instalável com Web
Push, conta completa (perfil, sessões, exportação, exclusão) e painel
do administrador dentro de Ajustes.

> O Tijolinho não guarda o seu dinheiro: você guarda no seu banco, do
> seu jeito, e registra cada depósito aqui para planejar, acompanhar
> e manter a motivação. Não é instituição financeira e não promete
> rendimento.

O projeto self-hosted continua separado em
[jord3v/tijolinho](https://github.com/jord3v/tijolinho); este
repositório é o SaaS hospedado.

## Arquitetura

Mesma arquitetura do Controle Financeiro Pessoal: monorepo com
workspaces npm e **um Worker só** servindo front e API na mesma
origem.

```
apps/web/        Vue 3 + TypeScript + Vite + Pinia + Router + Tailwind v4
apps/api/        Hono + TypeScript no Worker, Drizzle sobre D1, migrations
packages/shared/ tipos, regras dos desafios e schemas Zod compartilhados
docs/            ARQUITETURA.md e SEGURANCA.md
```

Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md) e
[docs/SEGURANCA.md](docs/SEGURANCA.md).

## Rodar localmente

Requer Node 20+.

```bash
npm install
npm run dev        # build do web + migrations locais + wrangler dev
```

Ou, para desenvolver só o front com hot reload (proxy /api para :8787):

```bash
npm run dev:web
```

## Testes, tipos e build

```bash
npm test           # suíte da API (Vitest + D1 em memória)
npm run typecheck  # shared + web + api
npm run build      # os três workspaces
```

## Deploy

Worker `tijolinho-saas` + D1 `tijolinho-saas` na conta Cloudflare do
serviço. O caminho normal é **Cloudflare native Builds** conectado a
este repositório (push na `main` publica): build `npm run build`,
deploy `npm run db:migrate:remote && npx wrangler deploy -c apps/api/wrangler.jsonc`
(a partir da raiz; conferir o comando configurado no dashboard).
Deploy manual equivalente:

```bash
npm run deploy     # build + migrations remotas + wrangler deploy
```

## Configuração

Variáveis do Worker (sem segredo no repositório; ver `.env.example`):

| Variável | Para quê |
| --- | --- |
| `ADMIN_EMAIL` | E-mail que vira admin ao se cadastrar (já no `wrangler.jsonc`). |
| `RESEND_API_KEY` + `EMAIL_FROM` | E-mail transacional (recuperação de senha e verificação). **Pendente**: sem provedor, a interface diz que está pendente e nada é simulado. Para ligar: conta no Resend, domínio/remetente verificado, secrets no Worker. |
| `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` | Login com Google. **Pendente**: exige credencial própria deste app no Google Cloud com redirect `https://<domínio>/api/auth/google/callback`. Sem ela, o botão não aparece. Nunca reutilizar segredo de outro app. |
| `APP_URL` | URL pública base para links de e-mail (opcional; usa a origem da requisição). |

O par VAPID do Web Push é gerado pelo próprio serviço na primeira
ativação e guardado no banco — nenhum segredo manual.

## Primeiro acesso do administrador

Produção começa com **zero usuários**. O dono se cadastra com o
e-mail de `ADMIN_EMAIL` e já entra como admin; o painel fica em
**Ajustes → Usuários** (só admin, fora da navegação principal).
