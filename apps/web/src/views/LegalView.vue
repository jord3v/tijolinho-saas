<script setup lang="ts">
// Termos de Uso e Política de Privacidade do Tijolinho SaaS, em
// pt-BR claro e honesto. A rota decide o conteúdo pela prop kind.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowLeft, BrickWall } from 'lucide-vue-next'

const props = defineProps<{ kind: 'terms' | 'privacy' }>()

const title = computed(() => (props.kind === 'terms' ? 'Termos de Uso' : 'Política de Privacidade'))
const other = computed(() =>
  props.kind === 'terms'
    ? { to: '/privacidade', label: 'Política de Privacidade' }
    : { to: '/termos', label: 'Termos de Uso' }
)
</script>

<template>
  <div class="min-h-dvh bg-[var(--surface)] text-[var(--text)]">
    <header class="border-b border-[var(--border)]" style="padding-top: env(safe-area-inset-top, 0px)">
      <div class="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3 md:px-6">
        <RouterLink
          to="/"
          class="inline-flex min-h-11 items-center gap-2 text-lg font-bold text-[var(--text)] no-underline"
        >
          <BrickWall :size="26" class="text-[var(--brand)]" aria-hidden="true" />
          Tijolinho
        </RouterLink>
        <RouterLink
          to="/"
          class="ml-auto inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-[var(--dim)] no-underline hover:text-[var(--text)]"
        >
          <ArrowLeft :size="16" aria-hidden="true" />
          Voltar
        </RouterLink>
      </div>
    </header>

    <main class="mx-auto w-full max-w-3xl px-4 py-8 md:px-6 md:py-10">
      <h1 class="font-display text-2xl font-bold break-words sm:text-3xl">{{ title }}</h1>
      <p class="mt-2 text-sm text-[var(--dim)]">Vigente desde 21 de dezembro de 2026.</p>

      <!-- Termos de Uso -->
      <article v-if="kind === 'terms'" class="mt-8 space-y-8 leading-relaxed">
        <section>
          <h2 class="text-lg font-bold">1. O que é o Tijolinho</h2>
          <p class="mt-2 text-[var(--dim)]">
            O Tijolinho é uma ferramenta de organização de desafios de economia — como o desafio
            de 52 semanas e o das caixinhas — para você registrar os depósitos que faz por conta
            própria e acompanhar o progresso da sua reserva. Ao criar uma conta, você concorda
            com estes Termos e com a
            <RouterLink to="/privacidade" class="font-medium text-[var(--accent)] no-underline hover:underline">
              Política de Privacidade
            </RouterLink>
            .
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">2. Não somos uma instituição financeira</h2>
          <p class="mt-2 text-[var(--dim)]">
            O Tijolinho não é banco, não é instituição financeira e não movimenta, guarda nem
            investe dinheiro. Seu dinheiro fica na sua conta, no seu banco, e só você movimenta.
            Aqui ficam apenas os registros que você mesmo lança: desafios, depósitos marcados,
            saques registrados e medalhas. Também não prometemos rendimento algum: se o seu
            dinheiro rende, é pelo produto que você escolheu no seu banco.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">3. Sua conta e sua senha</h2>
          <p class="mt-2 text-[var(--dim)]">
            Você é responsável por manter sua senha em sigilo e por tudo o que for feito na sua
            conta. Use uma senha forte, que você não usa em outros serviços, e avise pelo canal
            oficial do Tijolinho se desconfiar que outra pessoa acessou sua conta. Os dados que
            você cadastra devem ser verdadeiros e seus — não crie conta em nome de outra pessoa.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">4. Uso aceitável</h2>
          <p class="mt-2 text-[var(--dim)]">Ao usar o Tijolinho, você concorda em não:</p>
          <ul class="mt-2 list-disc space-y-1.5 pl-5 text-[var(--dim)]">
            <li>tentar acessar a conta ou os dados de outra pessoa;</li>
            <li>usar robôs ou automações para criar contas em massa ou sobrecarregar o serviço;</li>
            <li>explorar falhas de segurança em vez de comunicá-las pelo canal oficial;</li>
            <li>usar o serviço para qualquer atividade ilícita.</li>
          </ul>
        </section>

        <section>
          <h2 class="text-lg font-bold">5. Desativação por abuso</h2>
          <p class="mt-2 text-[var(--dim)]">
            Contas que desrespeitarem estes Termos — por exemplo, com uso automatizado abusivo ou
            tentativa de acesso indevido — podem ser desativadas, com o encerramento das sessões
            abertas. Quando for razoável, avisaremos antes; em casos de risco ao serviço ou a
            outras pessoas, a desativação pode ser imediata.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">6. Exclusão da conta</h2>
          <p class="mt-2 text-[var(--dim)]">
            Você pode excluir sua conta a qualquer momento nas configurações. A exclusão apaga
            seus dados pessoais, desafios, depósitos, notificações e sessões, e não pode ser
            desfeita. Antes de excluir, você pode exportar seus dados pela própria conta.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">7. Serviço gratuito nesta fase</h2>
          <p class="mt-2 text-[var(--dim)]">
            Nesta fase, o Tijolinho é gratuito. O serviço é oferecido como está: fazemos o
            possível para mantê-lo no ar e seguro, mas não garantimos disponibilidade
            ininterrupta nem que ele atenda a um objetivo financeiro específico. Se um dia houver
            planos pagos, as condições serão apresentadas antes de qualquer cobrança, e ninguém
            será cobrado sem aceitar.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">8. Alterações destes Termos</h2>
          <p class="mt-2 text-[var(--dim)]">
            Estes Termos podem ser atualizados para refletir mudanças no serviço. A versão vigente
            é sempre a publicada nesta página, com a data de vigência no topo. Mudanças
            relevantes serão comunicadas dentro do próprio Tijolinho. Continuar usando o serviço
            depois de uma atualização significa concordar com a nova versão; se não concordar,
            você pode excluir sua conta.
          </p>
        </section>
      </article>

      <!-- Política de Privacidade -->
      <article v-else class="mt-8 space-y-8 leading-relaxed">
        <section>
          <h2 class="text-lg font-bold">1. Dados que coletamos</h2>
          <p class="mt-2 text-[var(--dim)]">
            Coletamos apenas o necessário para o Tijolinho funcionar:
          </p>
          <ul class="mt-2 list-disc space-y-1.5 pl-5 text-[var(--dim)]">
            <li><strong class="text-[var(--text)]">Conta:</strong> seu nome e seu e-mail.</li>
            <li>
              <strong class="text-[var(--text)]">Senha:</strong> guardamos só o hash (uma versão
              embaralhada e irreversível), nunca a senha em si. Se você entrar com o Google, não
              guardamos senha nenhuma.
            </li>
            <li>
              <strong class="text-[var(--text)]">Seus desafios:</strong> os desafios que você
              cria, os depósitos e saques que você marca, suas medalhas e suas preferências.
            </li>
            <li>
              <strong class="text-[var(--text)]">Notificações:</strong> os avisos gerados para
              você e, se você ativar o push, a inscrição do seu aparelho para receber esses
              avisos.
            </li>
            <li>
              <strong class="text-[var(--text)]">Sessões:</strong> quando você entra, registramos
              a sessão com o endereço IP e o navegador usados, para sua segurança e para você
              poder encerrar acessos que não reconhecer.
            </li>
          </ul>
          <p class="mt-2 text-[var(--dim)]">
            Não coletamos dados bancários, não acessamos sua conta no banco e não sabemos quanto
            você tem fora dos registros que você mesmo lança aqui.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">2. Para que usamos</h2>
          <p class="mt-2 text-[var(--dim)]">
            Usamos esses dados para manter sua conta, mostrar seus desafios e seu progresso,
            enviar os lembretes que você ativou, proteger o acesso à sua conta e entender, de
            forma agregada, como o serviço está sendo usado. Não vendemos seus dados e não os
            usamos para publicidade.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">3. O que a administração enxerga</h2>
          <p class="mt-2 text-[var(--dim)]">
            Quem administra o Tijolinho vê apenas números agregados e contagens — por exemplo,
            quantas contas existem e quantos desafios foram criados. A administração não vê seus
            dados financeiros individuais: seus desafios, valores e depósitos são só seus.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">4. Exportação e exclusão</h2>
          <p class="mt-2 text-[var(--dim)]">
            Na sua conta, você pode exportar seus dados e também excluir a conta por completo. A
            exclusão apaga seus dados pessoais, desafios, depósitos, notificações e sessões, e não
            pode ser desfeita.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">5. Cookies</h2>
          <p class="mt-2 text-[var(--dim)]">
            Usamos apenas o cookie de sessão, necessário para manter você conectado com segurança.
            Não usamos cookies de publicidade nem de rastreamento de terceiros.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">6. Notificações push</h2>
          <p class="mt-2 text-[var(--dim)]">
            As notificações no celular são opcionais. Elas só são ativadas se você permitir no
            seu aparelho, e você pode desativá-las quando quiser, nas configurações do Tijolinho
            ou do próprio aparelho.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">7. E-mails transacionais</h2>
          <p class="mt-2 text-[var(--dim)]">
            E-mails de conta — como confirmação de cadastro e recuperação de senha — dependem de
            um provedor de e-mail que ainda está sendo configurado. Enquanto isso, esses envios
            podem não estar disponíveis. Quando estiverem, serão apenas e-mails necessários para a
            sua conta, sem propaganda.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">8. Alterações desta Política</h2>
          <p class="mt-2 text-[var(--dim)]">
            Esta Política pode ser atualizada para refletir mudanças no serviço. A versão vigente
            é sempre a publicada nesta página, com a data de vigência no topo. Mudanças
            relevantes serão comunicadas dentro do próprio Tijolinho.
          </p>
        </section>

        <section>
          <h2 class="text-lg font-bold">9. Contato</h2>
          <p class="mt-2 text-[var(--dim)]">
            Para dúvidas sobre privacidade, pedidos sobre seus dados ou qualquer outro assunto da
            sua conta, fale com o responsável pelo Tijolinho pelo canal oficial do Tijolinho.
          </p>
        </section>
      </article>

      <footer
        class="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-6 text-sm"
      >
        <RouterLink :to="other.to" class="text-[var(--dim)] no-underline hover:text-[var(--text)]">
          {{ other.label }}
        </RouterLink>
        <RouterLink to="/login" class="text-[var(--dim)] no-underline hover:text-[var(--text)]">
          Entrar
        </RouterLink>
        <RouterLink to="/cadastro" class="text-[var(--dim)] no-underline hover:text-[var(--text)]">
          Criar conta
        </RouterLink>
      </footer>
    </main>
  </div>
</template>
