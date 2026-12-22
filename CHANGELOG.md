# Changelog

## Não lançado

- Landing mais impactante e com menos informação (21/12/2026, pedido
  do Jorge): hero azul profundo com padrão de tijolinhos discreto,
  headline grande ("Sua reserva de 2027 começa com um tijolinho"),
  CTA "Começar agora" e prévia grande da Visão geral com total
  contando, gráfico estilo GitHub e chips de medalha/sequência;
  faixa com 52 semanas, R$ 6.890 e 42 medalhas. Cortadas as seções
  de notificações/instalação, como funciona em passos e o bloco de
  transparência longo — ficaram três seções com um widget grande
  cada (52 semanas e Caixinhas interativos, medalhas secretas) e
  CTA final com a transparência em uma linha. Entrada suave das
  seções ao rolar, respeitando prefers-reduced-motion.

- Gráfico de atividade estilo GitHub na Visão geral e correção do
  app instalado (21/12/2026): grade de dias dos depósitos concluídos
  dos últimos 12 meses (agregado por dia na API, só do próprio
  usuário), medindo a largura disponível — no celular mostra as
  semanas recentes que cabem, no desktop células maiores e até 12
  meses, sempre sem scroll horizontal; título diz o período, tocar
  num dia mostra data, quantidade e total, legenda menos→mais e
  estado vazio honesto. App salvo na tela inicial: `viewport-fit=
  cover` para as safe-areas (notch e indicador) valerem de verdade,
  HTML sem cache, service worker limpando Cache Storage ao ativar e
  assumindo na hora, checagem de versão nova ao abrir/voltar ao app
  e aviso discreto "Nova versão" com botão Atualizar (sem recarregar
  sozinho e descartar formulário/seleção).
- Landing com widgets das funcionalidades e navegação redesenhada
  (21/12/2026): a página pública virou vitrine do produto — prévia
  fiel da Visão geral, widget interativo do desafio 52 semanas e das
  Caixinhas com as cédulas reais (seleção direta depositar/sacar com
  contagem e total, dados de exemplo marcados), medalhas
  desbloqueadas e secretas cinza sem revelar requisito, central de
  notificações e instalação no celular, como funciona em passos e
  transparência. O convite de instalação também aparece na landing
  para visitante mobile não instalado, sem bloquear. Navegação:
  barra inferior mobile e topo desktop com quatro destinos
  equilibrados (Visão geral, Desafios, Medalhas, Ajustes), estado
  ativo em pílula, Ajustes visível sem depender do avatar
  (administração continua dentro de Ajustes, só para admin) e
  conteúdo com respiro acima da barra. Visão geral mobile mais
  compacta, sem truncar a última medalha.
- Padronização das telas de autenticação e auditoria mobile
  (21/12/2026): entrar, criar conta, esqueci/redefinir senha e
  verificar e-mail agora usam um layout único (`AuthLayout`) — mesma
  largura de cartão, logo, título, inputs, botões e rodapé; links
  voltaram a aparecer azuis. No celular: abas de Ajustes sem cortar
  "Usuários", busca de usuários em largura total, etapa
  "Configuração" sem truncar, nível do desafio em cartões com check
  (sem radios), campos do formulário empilhados, ações em largura
  total, "Marcar como lida" abaixo da notificação e alvos de toque
  de pelo menos 44px nos botões e inputs.

- URL pública definitiva: https://tijolinho-saas.jord3v.workers.dev
  (subdomínio da conta trocado para `jord3v` em 21/12/2026, com
  HTTPS ativo). Ajustes finos da conferência visual mobile: login
  com formulário primeiro no celular, espaçamentos do cadastro,
  títulos de aba por página e correções de espaçamento em textos.
- Deploy automático conectado em 21/12/2026: Cloudflare Builds ligado
  ao repositório `jord3v/tijolinho-saas`, branch `main`, com build na
  raiz e deploy aplicando as migrations remotas do D1 antes de
  publicar o Worker.

## 1.0.0 — 21 de dezembro de 2026

- **Tijolinho SaaS**: versão hospedada com cadastro aberto pelo link
  público, sem self-hosted. Repositório novo, organizado na
  arquitetura do Controle Financeiro Pessoal: monorepo
  `apps/web` + `apps/api` + `packages/shared`, um Worker servindo
  front e API na mesma origem, D1 próprio.
- Landing pública clean (branco/azul + terracota discreto), páginas
  de Termos e Privacidade, cadastro com medidor de senha e aceite de
  termos, login, recuperação de senha e verificação de e-mail com
  estrutura pronta atrás de Resend opcional (honestamente pendente
  sem provedor) e login Google atrás de credencial própria
  (pendente, botão oculto sem ela).
- App logado com paridade do self-hosted: Visão geral, desafios de
  52 semanas e caixinhas (criar/editar em página em etapas, trava
  após o primeiro depósito, excluir com modal), Depositar/Sacar por
  seleção direta em lote transacional, 42 medalhas secretas com
  requisitos só no servidor, central de notificações, PWA + Web Push
  com VAPID gerado pelo serviço.
- Conta: perfil, troca de senha revogando outras sessões, sessões
  ativas, exportação dos dados em JSON, exclusão da conta.
- Admin (e-mail de `ADMIN_EMAIL`, dentro de Ajustes): métricas
  agregadas, lista de usuários com busca, desativar/reativar com
  revogação de sessões, sem dados financeiros individuais.
- Segurança: PBKDF2 com salt único, sessão opaca com hash, rate
  limit de login/cadastro/recuperação por IP+e-mail, honeypot,
  validação Zod compartilhada, CSP/no-store só na API, CSRF em
  camadas, isolamento por usuário testado, limpeza automática no
  cron. Ver docs/SEGURANCA.md.
