import { createRouter, createWebHistory } from 'vue-router'
import { useAppStore } from './stores/app'

// SaaS público: raiz deslogada é a landing; logado vai para a Visão
// geral. Query strings em inglês; links antigos em português abrem e
// são reescritos (padrão do Controle Financeiro Pessoal).
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'landing', component: () => import('./views/LandingView.vue') },
    { path: '/sobre', redirect: '/' },
    { path: '/setup', redirect: '/cadastro' },
    { path: '/cadastro', name: 'register', component: () => import('./views/RegisterView.vue') },
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
    {
      path: '/esqueci-senha',
      name: 'forgot-password',
      component: () => import('./views/ForgotPasswordView.vue')
    },
    {
      path: '/redefinir-senha',
      name: 'reset-password',
      component: () => import('./views/ResetPasswordView.vue')
    },
    {
      path: '/verificar-email',
      name: 'verify-email',
      component: () => import('./views/VerifyEmailView.vue')
    },
    {
      path: '/termos',
      name: 'terms',
      component: () => import('./views/LegalView.vue'),
      props: { kind: 'terms' }
    },
    {
      path: '/privacidade',
      name: 'privacy',
      component: () => import('./views/LegalView.vue'),
      props: { kind: 'privacy' }
    },
    {
      path: '/visao-geral',
      name: 'home',
      component: () => import('./views/OverviewView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/desafios',
      name: 'challenges',
      component: () => import('./views/ChallengesView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/desafios/novo',
      name: 'challenge-new',
      component: () => import('./views/ChallengeFormView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/desafios/:id',
      name: 'challenge-detail',
      component: () => import('./views/ChallengeDetailView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/desafios/:id/editar',
      name: 'challenge-edit',
      component: () => import('./views/ChallengeFormView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/notificacoes',
      name: 'notifications',
      component: () => import('./views/NotificationsView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/medalhas',
      name: 'medals',
      component: () => import('./views/MedalsView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/ajustes',
      name: 'settings',
      component: () => import('./views/SettingsView.vue'),
      meta: { requiresAuth: true }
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
