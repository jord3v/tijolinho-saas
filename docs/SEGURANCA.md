# Segurança do Tijolinho SaaS

Serviço público multiusuário: cada conta só enxerga os próprios
dados, e a autorização é sempre decidida no servidor a partir da
sessão — nunca de e-mail, papel ou id enviado pelo cliente.

## Autenticação e sessões

- Senha com PBKDF2-HMAC-SHA256 (100 mil iterações, máximo do
  WebCrypto nos Workers), salt único de 16 bytes por senha; o número
  de iterações fica gravado junto do hash para subir no futuro.
  Política: 10+ caracteres com letras e números, medidor na tela.
- Sessão opaca: o cookie guarda um token aleatório; no banco fica só
  o SHA-256 dele. Cookie `HttpOnly`, `Secure`, `SameSite=Lax`, 7 dias,
  revogável (logout, troca de senha revoga as outras, desativação
  pelo admin revoga todas, exclusão da conta apaga tudo).
- Erro de login genérico, com verificação de hash descartável para
  e-mail inexistente (mesmo custo, sem revelar existência pelo tempo).
- Rate limit por IP+e-mail em login, cadastro e recuperação, com
  trava progressiva (janela de 15 min) e `Retry-After`; honeypot no
  cadastro. Tentativas ficam em `auth_attempts` e são limpas no cron.
- Admin só pelo e-mail de `ADMIN_EMAIL` no cadastro; papel vindo do
  cliente é ignorado (testado). Usuário desativado perde sessão e
  login na hora; dados ficam até reativar ou excluir a conta.
- Tokens de recuperação/verificação: aleatórios, só o hash no banco,
  expiração de 1 hora, uso único; reset de senha revoga as sessões.

## Autorização e isolamento

- Toda rota de dados filtra por `user_id` da sessão; desafio de
  outro usuário responde 404 em leitura, edição, exclusão, depósito
  e saque (testado entre dois usuários, inclusive por id).
- Admin enxerga métricas agregadas e contagens por usuário — nunca
  valores financeiros individuais. Não-admin recebe 403 nas rotas
  `/api/admin/*` (testado). Admin não desativa a própria conta.
- Medalhas: requisitos e progresso nunca atravessam a API; bloqueada
  entrega só nome e ícone (testado por chaves do payload).
- Caps por usuário: 100 desafios, 500 caixinhas por desafio, lote de
  até 500 depósitos, payload de API até 64 KB, data de depósito
  futura recusada.

## Transporte e navegador

- CSP fechada e `Cache-Control: no-store` só em `/api/*`; HTML com
  CSP própria (`script-src 'self'` etc.), `X-Content-Type-Options`,
  `Referrer-Policy`, `X-Frame-Options: DENY`, HSTS em HTTPS. Deep
  link HTML nunca recebe a CSP da API (lição do Controle).
- CSRF em camadas: `SameSite=Lax` + conferência de `Origin` +
  `Sec-Fetch-Site: cross-site` recusado nas mutações.
- Validação Zod em toda entrada (schemas compartilhados em
  `packages/shared`), mensagens de campo em pt-BR sem vazar detalhe
  interno; erro interno genérico com log no Worker.
- Push: endpoints só da allowlist (Apple/FCM/Mozilla/Windows) contra
  SSRF, chaves da assinatura validadas, assinatura morta removida,
  no máximo um push por aparelho por notificação.

## Dados e privacidade

- Produção começa com zero usuários; nenhum usuário fantasma/teste.
  Conta de teste de verificação é criada e apagada na conferência.
- Exportação completa dos próprios dados em JSON e exclusão da conta
  com senha + confirmação, apagando desafios, depósitos, medalhas,
  notificações, assinaturas, tokens e sessões em lote transacional.
- Nenhum segredo no repositório: `.env.example` só com nomes;
  segredos reais são secrets do Worker. VAPID gerado pelo serviço e
  guardado no banco, nunca no código.
- Limpeza automática (cron diário + oportunista no login/cadastro):
  sessões expiradas, tentativas com mais de 30 dias e tokens
  vencidos não acumulam.

## Pendências conhecidas

- **E-mail transacional** (recuperação/verificação) atrás de Resend
  opcional: sem `RESEND_API_KEY` + `EMAIL_FROM`, a interface diz que
  está pendente e nenhum envio é simulado.
- **Login Google** atrás de credencial própria deste app
  (`GOOGLE_CLIENT_ID/SECRET` + redirect registrado): sem ela, o
  botão não aparece. Nunca reutilizar segredo de outro app.
- Sem 2FA nesta versão; a estrutura de tokens permite evoluir.
- Marca: já existe um produto "Tijolinho" do Banco do Brasil —
  revisitar o nome antes de comercializar.
