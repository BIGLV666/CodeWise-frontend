<template>
  <header class="app-navbar" :class="{ searchable: showSearch }">
    <div class="navbar-left">
      <MobileNavToggle
        :open="nav.open.value"
        :controls="NAV_MENU_ID"
        label="打开主导航"
        @toggle="nav.toggle"
      />
      <button class="logo" type="button" aria-label="回到题库" @click="goHome">
        <BrandLogo :size="26" />
      </button>
      <nav
        :id="NAV_MENU_ID"
        class="nav-menu cw-offcanvas"
        :class="{ 'is-open': nav.open.value }"
        aria-label="主导航"
      >
        <div class="nav-drawer-head cw-only-phone">
          <span>导航</span>
          <button class="nav-drawer-close cw-tap" type="button" aria-label="收起导航" @click="nav.close">
            <el-icon><Close /></el-icon>
          </button>
        </div>
        <button
          v-for="item in NAV_ITEMS"
          :key="item.key"
          type="button"
          class="nav-item"
          :class="{ active: active === item.key }"
          :aria-current="active === item.key ? 'page' : undefined"
          @click="nav.close(); item.go()"
        >
          {{ item.label }}
        </button>
        <LegalDrawerLinks />
      </nav>
    </div>

    <div class="navbar-right">
      <el-input
        v-if="showSearch"
        :model-value="search"
        class="search-input"
        :placeholder="searchPlaceholder || '搜索题目...'"
        :aria-label="searchPlaceholder || '搜索题目'"
        size="small"
        :prefix-icon="Search"
        clearable
        @update:model-value="onSearchInput"
      />
      <slot name="actions" />
      <LegalHelpMenu class="cw-hide-phone" />
      <InboxButton v-if="active !== 'inbox'" />
      <el-button
        v-if="userStore.isAdmin"
        type="primary"
        :icon="Tools"
        circle
        title="管理后台"
        @click="goAdmin"
      />
      <button class="avatar-entry" type="button" aria-label="进入个人主页" @click="goProfile">
        <el-avatar :size="32" :src="avatarUrl">{{ avatarText }}</el-avatar>
      </button>
    </div>
  </header>

  <MobileNavBackdrop v-if="nav.open.value" @close="nav.close" />
</template>

<script setup lang="ts">
/**
 * 全站统一的顶部导航栏。
 *
 * 结构固定：品牌 logo + 导航项（题库/计划/收藏/笔记/讨论/小组/学习报告/复习/Agent）+ 右侧簇
 * （可选搜索框、页面自定义动作 slot、收件箱、管理员入口、头像个人主页入口）。
 * 页面通过 `active` 声明当前高亮的导航项；`showSearch` + `v-model:search`
 * 控制搜索框（题库/收藏类页面使用）；页面特有的控件（如收件箱页的刷新）
 * 放进 `actions` 插槽。头像与管理员入口组件内部自行读取用户 store，无需各页传递。
 *
 * 手机档：导航项从横向导航条切换为左侧抽屉（.cw-offcanvas，见 responsive.css），
 * 由左侧汉堡按钮开合。抽屉复用同一份 nav 标记，不复制 DOM。
 * 收件箱/管理员/头像仍留在顶栏，所以窄屏也能一键到达。
 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Close, Search, Tools } from '@element-plus/icons-vue'
import BrandLogo from '@/components/brand/BrandLogo.vue'
import LegalDrawerLinks from '@/components/legal/LegalDrawerLinks.vue'
import LegalHelpMenu from '@/components/legal/LegalHelpMenu.vue'
import InboxButton from '@/components/notification/InboxButton.vue'
import MobileNavToggle from '@/components/layout/MobileNavToggle.vue'
import MobileNavBackdrop from '@/components/layout/MobileNavBackdrop.vue'
import { useMobileNav } from '@/composables/useMobileNav'
import { navigateTopLevel } from '@/utils/navigation'
import { normalizeAvatarUrl } from '@/utils/avatar'
import { useUserStore } from '@/stores/User'

const props = defineProps<{
  /** 当前高亮的导航项：home | plan | favorites | notes | discuss | groups | report | review | agent | inbox */
  active?: string
  /** 是否显示搜索框（题库/收藏类页面使用）。 */
  showSearch?: boolean
  searchPlaceholder?: string
  /** 搜索关键字（配合 v-model:search 使用）。 */
  search?: string
}>()

const emit = defineEmits<{
  (event: 'update:search', value: string): void
  /** 输入/清空时同步触发，供需要即时过滤的页面监听。 */
  (event: 'search', value: string): void
}>()

const NAV_MENU_ID = 'app-nav-menu'

const NAV_ITEMS = [
  { key: 'home', label: '题库', go: () => goHome() },
  { key: 'plan', label: '计划', go: () => navigate('plan') },
  { key: 'favorites', label: '收藏', go: () => navigate('favorites') },
  { key: 'notes', label: '笔记', go: () => navigate('notes') },
  { key: 'discuss', label: '讨论', go: () => navigate('discuss') },
  { key: 'groups', label: '小组', go: () => navigate('groups') },
  { key: 'report', label: '学习报告', go: () => navigate('report') },
  { key: 'review', label: '复习', go: () => navigate('review') },
  { key: 'agent', label: 'Agent', go: () => navigate('agent') },
] as const

const router = useRouter()
const userStore = useUserStore()
const nav = useMobileNav()

const goHome = () => navigateTopLevel(router, '/home')
const navigate = (path: string) => navigateTopLevel(router, `/${path}`)
const goAdmin = () => router.push('/admin')
const goProfile = () => navigateTopLevel(router, '/profile')

const avatarUrl = computed(() => normalizeAvatarUrl(userStore.getAvatarUrl || ''))
const avatarText = computed(() => (userStore.getUsername || 'CW').slice(0, 2).toUpperCase())

function onSearchInput(value: string) {
  emit('update:search', value)
  emit('search', value)
}
</script>

<style scoped>
.app-navbar {
  position: sticky;
  top: 0;
  z-index: 20;
  box-sizing: border-box;
  height: var(--cw-navbar-height);
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.94);
  border-bottom: 1px solid var(--cw-border);
}

.navbar-left,
.navbar-right,
.nav-menu {
  display: flex;
  align-items: center;
}

.navbar-left {
  gap: clamp(16px, 2vw, 32px);
  min-width: 0;
}

.navbar-right {
  gap: 10px;
  min-width: 0;
}

.logo {
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  flex: 0 0 auto;
}

.nav-menu {
  gap: 2px;
}

.nav-menu button {
  border: 0;
  background: transparent;
  cursor: pointer;
}

.nav-item {
  padding: 8px clamp(7px, .8vw, 13px);
  white-space: nowrap;
  color: var(--cw-text-2);
  font-size: 14px;
  font-weight: 500;
  border-radius: 20px;
  transition: color .18s, background-color .18s;
}

.nav-item:hover,
.nav-item.active {
  color: var(--cw-brand);
  background: var(--cw-brand-soft);
}

.search-input {
  width: 180px;
  /* 允许收缩：平板/窄屏下导航项与右侧簇会挤压搜索框，而不是把它顶破 */
  flex: 0 1 180px;
  min-width: 88px;
}

.search-input :deep(.el-input__wrapper) {
  border-radius: 20px;
  background: var(--cw-bg-page);
  min-height: 32px;
  padding: 0 12px;
}

.avatar-entry {
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  flex: 0 0 auto;
}

/* 平板档：收窄留白与导航项内边距，避免 769–900px 区间横向溢出 */
@media (max-width: 1024px) {
  .app-navbar {
    padding: 0 18px;
  }

  .navbar-left {
    gap: 18px;
  }

  .navbar-right {
    gap: 10px;
  }

  .nav-item {
    padding: 7px 5px;
    font-size: 13px;
  }

  .logo :deep(.brand-logo > span) { display: none; }

  .search-input {
    width: 150px;
    flex: 0 1 150px;
  }
}

@media (max-width: 768px) {
  /* 打开抽屉时让菜单与遮罩在同一层级比较 z-index。 */
  .app-navbar:has(.nav-menu.is-open) { position: static; z-index: auto; }

  .app-navbar {
    padding: 0 12px;
    gap: 8px;
  }

  .app-navbar:not(.searchable) .logo :deep(.brand-logo > span) { display: inline; }

  .navbar-left {
    gap: 10px;
    flex: 1 1 auto;
  }

  .navbar-right {
    gap: 6px;
    flex: 0 1 auto;
    justify-content: flex-end;
  }

  .search-input {
    width: auto;
    flex: 1 1 150px;
    min-width: 0;
  }
}
@media (max-width: 560px) {
  .logo :deep(.brand-logo > span) { display: none; }
  .navbar-right { gap: 4px; }
  .navbar-left { gap: 4px; }
}
</style>
