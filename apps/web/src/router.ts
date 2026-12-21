import { createRouter, createWebHistory } from 'vue-router'
import { useAppStore } from './stores/app'

// SaaS público: raiz deslogada é a landing; logado vai para a Visão
// geral. Query strings em inglês; links antigos em português abrem e
// são reescritos (padrão do Controle Financeiro Pessoal).
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'landing', meta: { title: 'Tijolinho — construa sua reserva um depósito por vez' }, component: () => import('./views/LandingView.vue') },
    { path: '/sobre', redirect: '/' },
    { path: '/setup', redirect: '/cadastro' },
    { path: '/cadastro', name: 'register', meta: { title: 'Criar conta — Tijolinho' }, component: () => import('./views/RegisterView.vue') },
    { path: '/login', name: 'login', meta: { title: 'Entrar — Tijolinho' }, component: () => import('./views/LoginView.vue') },
    {
      path: '/esqueci-senha',
      name: 'forgot-password',
      meta: { title: 'Recuperar senha — Tijolinho' },
      component: () => import('./views/ForgotPasswordView.vue')
    },
    {
      path: '/redefinir-senha',
      name: 'reset-password',
      meta: { title: 'Redefinir senha — Tijolinho' },
      component: () => import('./views/ResetPasswordView.vue')
    },
    {
      path: '/verificar-email',
      name: 'verify-email',
      meta: { title: 'Verificar e-mail — Tijolinho' },
      component: () => import('./views/VerifyEmailView.vue')
    },
    {
      path: '/termos',
      name: 'terms',
      meta: { title: 'Termos de Uso — Tijolinho' },
      component: () => import('./views/LegalView.vue'),
      props: { kind: 'terms' }
    },
    {
      path: '/privacidade',
      name: 'privacy',
      meta: { title: 'Política de Privacidade — Tijolinho' },
      component: () => import('./views/LegalView.vue'),
      props: { kind: 'privacy' }
    },
    {
      path: '/visao-geral',
      name: 'home',
      meta: { title: 'Visão geral — Tijolinho', requiresAuth: true },
      component: () => import('./views/OverviewView.vue'),
    },
    {
      path: '/desafios',
      name: 'challenges',
      meta: { title: 'Desafios — Tijolinho', requiresAuth: true },
      component: () => import('./views/ChallengesView.vue'),
    },
    {
      path: '/desafios/novo',
      name: 'challenge-new',
      meta: { title: 'Novo desafio — Tijolinho', requiresAuth: true },
      component: () => import('./views/ChallengeFormView.vue'),
    },
    {
      path: '/desafios/:id',
      name: 'challenge-detail',
      meta: { title: 'Desafio — Tijolinho', requiresAuth: true },
      component: () => import('./views/ChallengeDetailView.vue'),
    },
    {
      path: '/desafios/:id/editar',
      name: 'challenge-edit',
      meta: { title: 'Editar desafio — Tijolinho', requiresAuth: true },
      component: () => import('./views/ChallengeFormView.vue'),
    },
    {
      path: '/notificacoes',
      name: 'notifications',
      meta: { title: 'Notificações — Tijolinho', requiresAuth: true },
      component: () => import('./views/NotificationsView.vue'),
    },
    {
      path: '/medalhas',
      name: 'medals',
      meta: { title: 'Medalhas — Tijolinho', requiresAuth: true },
      component: () => import('./views/MedalsView.vue'),
    },
    {
      path: '/ajustes',
      name: 'settings',
      meta: { title: 'Ajustes — Tijolinho', requiresAuth: true },
      component: () => import('./views/SettingsView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

const OLD_QUERY: Record<string, Record<string, string>> = {
  grupo: { conta: 'account', notificacoes: 'notifications', usuarios: 'users' },
  tipo: { semanas: 'weeks', caixinhas: 'boxes' }
}

router.beforeEach(async (to) => {
  // Links antigos com query em português reescrevem para inglês.
  const query = { ...to.query }
  let rewrote = false
  for (const [oldKey, values] of Object.entries(OLD_QUERY)) {
    const raw = query[oldKey]
    if (typeof raw === 'string') {
      const newKey = oldKey === 'grupo' ? 'group' : 'type'
      query[newKey] = values[raw] ?? raw
      delete query[oldKey]
      rewrote = true
    }
  }
  if (rewrote) return { path: to.path, query, replace: true }

  const store = useAppStore()
  await store.bootstrap()
  if (to.meta.requiresAuth && !store.user) return { name: 'login' }
  if (store.user && ['landing', 'login', 'register'].includes(String(to.name))) {
    return { name: 'home' }
  }
  return true
})

// Título da aba por rota (landing mantém o título completo).
router.afterEach((to) => {
  const title = to.meta.title
  if (typeof title === 'string' && title) document.title = title
})
