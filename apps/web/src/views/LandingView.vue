<script setup lang="ts">
// Landing pública do Tijolinho SaaS: header próprio, hero com mock
// fiel da interface (HTML/CSS, dados de exemplo) e as seções do
// produto. Branco + azul SaaS, terracota discreto da marca.
import { RouterLink } from 'vue-router'
import {
  ArrowRight,
  BellRing,
  BrickWall,
  CalendarClock,
  Check,
  LayoutGrid,
  Lock,
  Medal,
  MousePointerClick,
  ShieldCheck,
  Smartphone
} from 'lucide-vue-next'

// Caixinhas do mock: valores reais das cédulas, algumas já
// depositadas (opacas, com check), como na interface de verdade.
const mockBoxes = [
  { value: 50, deposited: true },
  { value: 20, deposited: true },
  { value: 100, deposited: false },
  { value: 10, deposited: true },
  { value: 5, deposited: true },
  { value: 50, deposited: false },
  { value: 20, deposited: false },
  { value: 2, deposited: true },
  { value: 100, deposited: false },
  { value: 10, deposited: false },
  { value: 20, deposited: true },
  { value: 50, deposited: false }
]

// Tons discretos inspirados nas cores das cédulas, sem foto cafona.
const noteTints: Record<number, string> = {
  2: '#dbeafe',
  5: '#ede9fe',
  10: '#fee2e2',
  20: '#fef9c3',
  50: '#ffedd5',
  100: '#e0f2fe',
  200: '#e2e8f0'
}
</script>

<template>
  <div class="min-h-screen bg-[var(--surface)] text-[var(--text)]">
    <!-- Header próprio da landing -->
    <header class="border-b border-[var(--border)] bg-[var(--surface)]">
      <div class="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 md:px-6">
        <RouterLink
          to="/"
          class="inline-flex min-h-11 shrink-0 items-center gap-2 text-lg font-bold text-[var(--text)] no-underline"
        >
          <BrickWall :size="26" class="text-[var(--brand)]" aria-hidden="true" />
          Tijolinho
        </RouterLink>
        <nav class="ml-6 hidden items-center gap-5 text-sm font-medium md:flex" aria-label="Seções">
          <a href="#como-funciona" class="text-[var(--dim)] no-underline hover:text-[var(--text)]">
            Como funciona
          </a>
          <a href="#medalhas" class="text-[var(--dim)] no-underline hover:text-[var(--text)]">
            Medalhas
          </a>
        </nav>
        <div class="ml-auto flex shrink-0 items-center gap-2">
          <RouterLink to="/login" class="btn-ghost-outline no-underline">Entrar</RouterLink>
          <RouterLink to="/cadastro" class="btn-primary-cfp no-underline">
            Criar conta<span class="hidden sm:inline">&nbsp;grátis</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <main>
      <!-- Hero -->
      <section class="border-b border-[var(--border)]" style="background: var(--bg)">
        <div
          class="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 py-10 md:px-6 lg:grid-cols-2 lg:gap-10 lg:py-16"
        >
          <div class="min-w-0">
            <p
              class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-[var(--brand)]"
              style="background: var(--brand-soft)"
            >
              <BrickWall :size="14" aria-hidden="true" />
              Desafios de economia
            </p>
            <h1
              class="font-display mt-4 text-[2rem] leading-tight font-bold break-words text-[var(--text)] sm:text-5xl"
            >
              Construa sua reserva, um tijolinho por vez.
            </h1>
            <p class="mt-4 max-w-lg text-base leading-relaxed text-[var(--dim)] sm:text-lg">
              Desafios de 52 semanas e caixinhas com as cédulas reais do real para você guardar
              toda semana, sem planilha. O dinheiro fica no seu banco; aqui você organiza os
              depósitos e vê a reserva crescer.
            </p>
            <div class="mt-6 flex flex-wrap gap-3 sm:mt-7 [&>*]:flex-1 sm:[&>*]:flex-none">
              <RouterLink to="/cadastro" class="btn-primary-cfp min-h-12 px-6 text-base no-underline">
                Criar conta grátis
                <ArrowRight :size="18" class="ml-2" aria-hidden="true" />
              </RouterLink>
              <RouterLink to="/login" class="btn-ghost-outline min-h-12 px-6 text-base no-underline">
                Entrar
              </RouterLink>
            </div>
            <ul class="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--dim)]">
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-[var(--income)]" aria-hidden="true" />
                Grátis nesta fase
              </li>
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-[var(--income)]" aria-hidden="true" />
                Sem cartão de crédito
              </li>
              <li class="flex items-center gap-1.5">
                <Check :size="16" class="text-[var(--income)]" aria-hidden="true" />
                Seu dinheiro fica no seu banco
              </li>
            </ul>
          </div>

          <!-- Mock fiel da interface, com dados de exemplo -->
          <div class="min-w-0" aria-label="Exemplo da interface do Tijolinho">
            <div
              class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl shadow-slate-900/5"
            >
              <div
                class="flex items-center gap-2 border-b border-[var(--border)] px-5 py-3.5"
              >
                <BrickWall :size="20" class="shrink-0 text-[var(--brand)]" aria-hidden="true" />
                <span class="font-semibold">Visão geral</span>
                <span class="badge badge-muted ml-auto">Exemplo</span>
              </div>
              <div class="px-5 py-5">
                <p class="text-sm text-[var(--dim)]">Total guardado em desafios</p>
                <p class="tnum mt-1 text-3xl font-bold">R$ 1.377,00</p>
                <div class="mt-4 flex items-baseline justify-between gap-3 text-sm">
                  <span class="text-[var(--dim)]">
                    Meta total <span class="tnum font-medium text-[var(--text)]">R$ 3.000,00</span>
                  </span>
                  <span class="tnum font-semibold text-[var(--accent)]">46%</span>
                </div>
                <div
                  class="mt-2 h-2.5 overflow-hidden rounded-full"
                  style="background: var(--surface-2)"
                  role="img"
                  aria-label="Progresso de exemplo: 46% da meta"
                >
                  <div class="h-full rounded-full" style="width: 46%; background: var(--accent)" />
                </div>

                <p class="mt-6 text-sm font-semibold">Caixinhas</p>
                <div class="mt-2.5 grid grid-cols-4 gap-2">
                  <div
                    v-for="(box, index) in mockBoxes"
                    :key="index"
                    class="relative flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] px-1 py-2"
                    :class="box.deposited ? 'opacity-40' : ''"
                    :style="{ background: noteTints[box.value] }"
                  >
                    <span class="tnum text-sm font-semibold whitespace-nowrap">
                      R$ {{ box.value }}
                    </span>
                    <Check
                      v-if="box.deposited"
                      :size="14"
                      class="absolute top-1 right-1 text-[var(--income)]"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div
                  class="mt-5 flex flex-wrap items-center gap-2 rounded-lg px-3.5 py-3 text-sm"
                  style="background: var(--accent-soft)"
                >
                  <CalendarClock :size="17" class="shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  <span>
                    Próximo depósito:
                    <strong class="tnum">R$ 90,00</strong>{{ ' ' }}
                    <span class="text-[var(--dim)]">· semana 18, na sexta-feira</span>
                  </span>
                </div>
              </div>
            </div>
            <p class="mt-3 text-center text-xs text-[var(--dim)]">
              Exemplo da interface, com valores ilustrativos.
            </p>
          </div>
        </div>
      </section>

      <!-- Os dois desafios -->
      <section id="como-funciona" class="scroll-mt-6">
        <div class="mx-auto w-full max-w-6xl px-4 py-10 md:px-6 md:py-14">
          <h2 class="font-display text-3xl font-bold">Dois jeitos de guardar</h2>
          <p class="mt-2 max-w-2xl leading-relaxed text-[var(--dim)]">
            Escolha o desafio que combina com o seu momento. Você deposita no seu banco, do seu
            jeito, e marca aqui o que já guardou.
          </p>

          <div class="mt-8 grid gap-5 lg:grid-cols-2">
            <article class="card card-pad min-w-0">
              <span
                class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--accent)]"
                style="background: var(--accent-soft)"
              >
                <CalendarClock :size="22" aria-hidden="true" />
              </span>
              <h3 class="mt-4 text-xl font-bold">52 semanas</h3>
              <p class="mt-2 leading-relaxed text-[var(--dim)]">
                Você começa com um valor pequeno e aumenta um pouco a cada semana, durante um ano
                inteiro. No começo quase não pesa; no fim, a reserva já está de pé.
              </p>
              <dl class="mt-5 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                <div class="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <dt class="text-[var(--dim)]">Semana 1</dt>
                  <dd class="tnum font-semibold">R$ 5,00</dd>
                </div>
                <div class="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <dt class="text-[var(--dim)]">Semana 52</dt>
                  <dd class="tnum font-semibold">R$ 260,00</dd>
                </div>
                <div
                  class="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  style="background: var(--accent-soft)"
                >
                  <dt class="font-medium">Total do ano</dt>
                  <dd class="tnum font-bold text-[var(--accent)]">R$ 6.890,00</dd>
                </div>
              </dl>
              <p class="mt-3 text-xs text-[var(--dim)]">
                Exemplo começando com R$ 5,00 e somando R$ 5,00 por semana. Você escolhe o valor
                inicial e o dia do depósito.
              </p>
            </article>

            <article class="card card-pad min-w-0">
              <span
                class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--brand)]"
                style="background: var(--brand-soft)"
              >
                <LayoutGrid :size="22" aria-hidden="true" />
              </span>
              <h3 class="mt-4 text-xl font-bold">Caixinhas</h3>
              <p class="mt-2 leading-relaxed text-[var(--dim)]">
                Uma grade de caixinhas com os valores reais das cédulas do real, de R$ 2 a R$ 200.
                Guardou o valor de uma caixinha, ela fica marcada. Sem ordem obrigatória: deu
                para guardar mais num mês, avance; apertou, escolha uma nota menor.
              </p>
              <ul class="mt-5 space-y-2.5 text-sm text-[var(--dim)]">
                <li class="flex gap-2">
                  <Check :size="16" class="mt-0.5 shrink-0 text-[var(--income)]" aria-hidden="true" />
                  Você define a quantidade de caixinhas e a meta total.
                </li>
                <li class="flex gap-2">
                  <Check :size="16" class="mt-0.5 shrink-0 text-[var(--income)]" aria-hidden="true" />
                  As notas são as cédulas reais: R$ 2, R$ 5, R$ 10, R$ 20, R$ 50, R$ 100 e R$ 200.
                </li>
                <li class="flex gap-2">
                  <Check :size="16" class="mt-0.5 shrink-0 text-[var(--income)]" aria-hidden="true" />
                  A dificuldade — fácil, média ou difícil — define a mistura de notas da grade.
                </li>
              </ul>
            </article>
          </div>

          <!-- Seleção direta, medalhas e notificações -->
          <div class="mt-5 grid gap-5 md:grid-cols-3">
            <article class="card card-pad min-w-0">
              <span
                class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--accent)]"
                style="background: var(--accent-soft)"
              >
                <MousePointerClick :size="22" aria-hidden="true" />
              </span>
              <h3 class="mt-4 text-lg font-bold">Depositar e sacar direto na grade</h3>
              <p class="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                Toque em várias semanas ou caixinhas de uma vez e confirme uma só vez. Precisou
                mexer na reserva? Selecione as já depositadas e saque do mesmo jeito, sem
                burocracia e sem culpa.
              </p>
            </article>

            <article id="medalhas" class="card card-pad min-w-0 scroll-mt-6">
              <span
                class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--brand)]"
                style="background: var(--brand-soft)"
              >
                <Medal :size="22" aria-hidden="true" />
              </span>
              <h3 class="mt-4 text-lg font-bold">42 medalhas secretas</h3>
              <p class="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                São 42 medalhas escondidas pelo caminho. O requisito de cada uma só aparece quando
                você desbloqueia — constância, metas batidas e marcos da reserva viram conquista.
              </p>
              <div class="mt-4 flex gap-2" aria-hidden="true">
                <span
                  class="flex h-10 w-10 items-center justify-center rounded-full text-[var(--brand)]"
                  style="background: var(--brand-soft)"
                >
                  <Medal :size="19" />
                </span>
                <span
                  class="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)]"
                  style="background: var(--surface-2)"
                >
                  <Lock :size="17" />
                </span>
                <span
                  class="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)]"
                  style="background: var(--surface-2)"
                >
                  <Lock :size="17" />
                </span>
                <span
                  class="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)]"
                  style="background: var(--surface-2)"
                >
                  <Lock :size="17" />
                </span>
              </div>
            </article>

            <article class="card card-pad min-w-0">
              <span
                class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--accent)]"
                style="background: var(--accent-soft)"
              >
                <BellRing :size="22" aria-hidden="true" />
              </span>
              <h3 class="mt-4 text-lg font-bold">Lembretes no celular</h3>
              <p class="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                Instale o Tijolinho na tela inicial e receba um aviso no dia do depósito, para a
                semana não passar em branco. As notificações são opcionais: você ativa só se
                quiser.
              </p>
              <p class="mt-4 flex items-center gap-2 text-sm font-medium">
                <Smartphone :size="17" class="shrink-0 text-[var(--accent)]" aria-hidden="true" />
                Funciona como aplicativo, sem loja de apps
              </p>
            </article>
          </div>
        </div>
      </section>

      <!-- Privacidade e honestidade -->
      <section class="border-y border-[var(--border)]" style="background: var(--bg)">
        <div class="mx-auto w-full max-w-6xl px-4 py-10 md:px-6 md:py-14">
          <div class="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div class="min-w-0">
              <span
                class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--accent)]"
                style="background: var(--accent-soft)"
              >
                <ShieldCheck :size="22" aria-hidden="true" />
              </span>
              <h2 class="font-display mt-4 text-3xl font-bold">Sem letra miúda</h2>
              <p class="mt-2 leading-relaxed text-[var(--dim)]">
                O Tijolinho é uma ferramenta de organização, não um investimento. Entenda
                exatamente o que ele faz — e o que ele não faz.
              </p>
              <RouterLink
                to="/privacidade"
                class="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)] no-underline hover:underline"
              >
                Ler a Política de Privacidade
                <ArrowRight :size="16" aria-hidden="true" />
              </RouterLink>
            </div>
            <ul class="grid gap-3 text-sm sm:grid-cols-2">
              <li class="card card-pad min-w-0">
                <p class="font-semibold">Não é um banco</p>
                <p class="mt-1 leading-relaxed text-[var(--dim)]">
                  Não somos instituição financeira e não movimentamos dinheiro.
                </p>
              </li>
              <li class="card card-pad min-w-0">
                <p class="font-semibold">Não guarda seu dinheiro</p>
                <p class="mt-1 leading-relaxed text-[var(--dim)]">
                  Sua reserva fica na sua conta, no seu banco. Aqui ficam só os registros dos
                  depósitos.
                </p>
              </li>
              <li class="card card-pad min-w-0">
                <p class="font-semibold">Não promete rendimento</p>
                <p class="mt-1 leading-relaxed text-[var(--dim)]">
                  Nenhuma promessa de ganho. Se o seu dinheiro rende algo, é pelo produto do seu
                  banco.
                </p>
              </li>
              <li class="card card-pad min-w-0">
                <p class="font-semibold">Seus dados são seus</p>
                <p class="mt-1 leading-relaxed text-[var(--dim)]">
                  Exporte ou exclua sua conta e seus dados quando quiser, direto nas configurações.
                </p>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <!-- CTA final -->
      <section>
        <div class="mx-auto w-full max-w-6xl px-4 py-10 md:px-6 md:py-14">
          <div
            class="rounded-2xl border border-[var(--border)] px-6 py-10 text-center"
            style="background: var(--brand-soft)"
          >
            <BrickWall :size="34" class="mx-auto text-[var(--brand)]" aria-hidden="true" />
            <h2 class="font-display mt-3 text-3xl font-bold">Comece pelo primeiro tijolinho</h2>
            <p class="mx-auto mt-2 max-w-xl leading-relaxed text-[var(--dim)]">
              Crie sua conta grátis, monte o primeiro desafio em menos de um minuto e faça o
              primeiro depósito ainda hoje.
            </p>
            <RouterLink
              to="/cadastro"
              class="btn-primary-cfp mt-6 min-h-12 px-6 text-base no-underline"
            >
              Criar conta grátis
              <ArrowRight :size="18" class="ml-2" aria-hidden="true" />
            </RouterLink>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-[var(--border)]">
      <div
        class="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-6 text-sm md:px-6"
      >
        <span class="inline-flex items-center gap-2 font-bold">
          <BrickWall :size="20" class="text-[var(--brand)]" aria-hidden="true" />
          Tijolinho
        </span>
        <nav class="flex flex-wrap gap-x-5 gap-y-2" aria-label="Rodapé">
          <RouterLink to="/termos" class="text-[var(--dim)] no-underline hover:text-[var(--text)]">
            Termos de Uso
          </RouterLink>
          <RouterLink
            to="/privacidade"
            class="text-[var(--dim)] no-underline hover:text-[var(--text)]"
          >
            Privacidade
          </RouterLink>
          <RouterLink to="/login" class="text-[var(--dim)] no-underline hover:text-[var(--text)]">
            Entrar
          </RouterLink>
          <RouterLink
            to="/cadastro"
            class="text-[var(--dim)] no-underline hover:text-[var(--text)]"
          >
            Criar conta
          </RouterLink>
        </nav>
        <p class="w-full text-xs text-[var(--dim)] sm:w-auto sm:ml-auto">
          O Tijolinho organiza seus depósitos. Seu dinheiro fica no seu banco.
        </p>
      </div>
    </footer>
  </div>
</template>
