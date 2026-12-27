<template>
  <span class="brand-logo" :class="{ inverse }">
    <img :src="codewiseMark" :alt="showName ? '' : 'CodeWise'" :width="size" :height="size" />
    <span v-if="showName">CodeWise</span>
  </span>
</template>

<script setup lang="ts">
import codewiseMark from '@/assets/codewise-mark.svg'

withDefaults(defineProps<{
  size?: number
  inverse?: boolean
  showName?: boolean
}>(), {
  size: 30,
  inverse: false,
  showName: true,
})

</script>

<style scoped>
.brand-logo {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: #171719;
  color-scheme: light;
  font-size: var(--wordmark-size, 18px);
  letter-spacing: -.035em;
  font-weight: 750;
  line-height: 1;
  white-space: nowrap;
}

.brand-logo.inverse { color: #fff; color-scheme: dark; }
.brand-logo img { display: block; flex: 0 0 auto; }
</style>
