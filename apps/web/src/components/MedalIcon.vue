<script setup lang="ts">
// Ícone Lucide da medalha conquistada. O servidor manda só o nome do
// ícone da medalha; nas bloqueadas aparece em cinza.
import { computed, type Component } from 'vue'
import {
  Award,
  Banknote,
  BanknoteArrowUp,
  CalendarCheck,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  CalendarRange,
  Coins,
  Crown,
  Flag,
  Flame,
  Footprints,
  Gem,
  Grid2x2Check,
  HandCoins,
  Landmark,
  Layers,
  LayoutGrid,
  Medal,
  Milestone,
  Mountain,
  BrickWall,
  Repeat,
  Rocket,
  Route,
  Shuffle,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Vault,
  Wallet,
  Zap
} from 'lucide-vue-next'

const props = defineProps<{ name: string; size?: number }>()

const ICONS: Record<string, Component> = {
  Award,
  Banknote,
  BanknoteArrowUp,
  CalendarCheck,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  CalendarRange,
  Coins,
  Crown,
  Flag,
  Flame,
  Footprints,
  Gem,
  Grid2x2Check,
  HandCoins,
  Landmark,
  Layers,
  LayoutGrid,
  Medal,
  Milestone,
  Mountain,
  BrickWall,
  Repeat,
  Rocket,
  Route,
  Shuffle,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Vault,
  Wallet,
  Zap
}

const icon = computed(() => ICONS[props.name] ?? Medal)
</script>

<template>
  <component :is="icon" :size="size ?? 20" aria-hidden="true" />
</template>
