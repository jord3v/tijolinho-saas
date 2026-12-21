# Arquitetura do Tijolinho SaaS

Mesma arquitetura do Controle Financeiro Pessoal: monorepo com
workspaces npm e **um Worker só** servindo a interface e a API na
mesma origem. Sem R2, sem filas, sem serviço externo obrigatório —
D1 é o único armazenamento.

```
Navegador ──► Worker tijolinho-saas (apps/api/src/index.ts)
                ├─ /api/*  ─► Hono (apps/api/src/app.ts) ─► Drizzle ─► D1
                └─ resto   ─► assets da SPA (apps/web/dist)
Cron diário 9h America/Sao_Paulo ─► push de vencimento/sequência + limpeza
```

## Pastas

```
apps/web/                 interface Vue 3 + TypeScript (Vite, Pinia, Router, Tailwind v4)
  src/views/              landing, cadastro, login, termos, privacidade,
                          recuperação, visão geral, desafios, formulário em
                          etapas, detalhe, medalhas, notificações, ajustes
  src/components/         PageHeader, PageSkeleton, formulário de desafio,
                          seleção direta, sino, push, instalação PWA
  src/lib/                push, pwa, auto-refresh silencioso
  public/                 manifest, service worker (ícones gerados no build)
apps/api/                 API Hono + TypeScript no Worker
  src/app.ts              composição: middleware da API + módulos + cron
  src/index.ts            entrada do Worker: assets/SPA + headers do HTML
  src/modules/            auth, google, account, admin, challenges,
                          deposits, medals, notifications, push
  src/lib/                context (tipos), runtime (sessão/autorização/
                          resumos), password (PBKDF2), email (Resend opcional)
  src/db/schema.ts        schema Drizzle (tabelas/colunas em inglês)
  migrations/             migrations numeradas do D1
  tests/                  suíte Vitest com D1 em memória
packages/shared/          tipos, regras dos desafios e schemas Zod
                          compartilhados entre web e api
docs/                     este arquivo e SEGURANCA.md
```

## Decisões

- **Um Worker, mesma origem**: sem CORS, cookie de sessão simples,
  CSP fechada e `no-store` só em `/api/*`; HTML de deep link com CSP
  própria e asset inexistente respondendo 404 de verdade.
- **Multiusuário desde o schema**: toda tabela de dados tem
  `user_id` (ou chega nele via desafio) e toda rota filtra pelo
  usuário da sessão. Id de outro usuário responde 404.
- **Papel admin no servidor**: `ADMIN_EMAIL` decide no cadastro;
  cliente nunca envia papel. Admin vive em Ajustes, fora da
  navegação principal, e só enxerga agregados/contagens.
- **Medalhas secretas**: definições e avaliação só no servidor
  (`modules/medals.ts`); bloqueada entrega nome e ícone, nada mais.
  Sacar recalcula e pode re-bloquear.
- **Push sem segredo manual**: par VAPID gerado pelo serviço na
  primeira ativação e guardado em `app_settings`. Central de
  notificações é a fonte; cron das 9h empurra vencimento/sequência.
- **E-mail e Google opcionais**: estrutura pronta atrás de
  configuração (Resend / credencial Google própria). Sem
  configuração, a interface diz que está pendente — nada simulado.
- **Padrões de interface do Controle**: PageHeader título+subtítulo,
  skeleton com título imediato, sino no topo sem aba nova, Ajustes
  com abas de grupo no topo em largura total, menu do usuário no
  avatar, auto-refresh silencioso sem descartar formulário, query
  strings em inglês com links antigos reescrevendo, toast inferior
  direito, validação no campo em pt-BR, seleção direta instantânea
  Depositar/Sacar.
- **Deploy**: Cloudflare native Builds a partir da `main` (build da
  raiz + migrations + `wrangler deploy` em `apps/api`), `workers_dev`
  ligado para a URL nascer ativa. Domínio próprio é passo futuro,
  sem mudança de código (só `APP_URL` e redirect do Google).
