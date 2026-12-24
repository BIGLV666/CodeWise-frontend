<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/User'
import AppNavBar from '@/components/layout/AppNavBar.vue'
import BrandLogo from '@/components/brand/BrandLogo.vue'
import ChaoxingCoach from '@/components/ChaoxingCoach.vue'

const user = useUserStore()
const route = useRoute()
const coach = ref<InstanceType<typeof ChaoxingCoach>>()
onMounted(() => {
  if (route.query.mode === 'practice') coach.value?.showSection('practice')
})
</script>

<template>
  <div class="coach-view cw-studio">
    <AppNavBar v-if="user.isLoggedIn" active="coach" />
    <header v-else>
      <RouterLink to="/"><BrandLogo :size="26" /></RouterLink>
      <RouterLink to="/login?redirect=/coach">登录 CodeWise</RouterLink>
    </header>
    <main><ChaoxingCoach ref="coach" full-page /></main>
  </div>
</template>

<style scoped>
.coach-view { height: 100vh; height: 100dvh; display: flex; flex-direction: column; background: white; }
header { display: flex; align-items: center; justify-content: space-between; min-height: 58px;
  padding: 0 var(--cw-page-gutter); border-bottom: 1px solid var(--cw-border); }
a { color: var(--cw-brand); text-decoration: none; font-size: 14px; }
a:first-child { color: inherit; display: flex; }
main { flex: 1; min-height: 0; }
</style>
