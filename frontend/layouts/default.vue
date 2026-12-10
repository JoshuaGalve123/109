<script setup lang="ts">
const route = useRoute()
const { user, loaded, load, logout } = useAuth()
const drawerOpen = ref(false)
const isLogin = computed(() => route.path === '/login')

onMounted(async () => {
  if (isLogin.value) return
  const currentUser = user.value || await load()
  if (!currentUser) await navigateTo('/login')
})
watch(() => route.path, async (path) => {
  drawerOpen.value = false
  if (path !== '/login' && loaded.value && !user.value) await navigateTo('/login')
})

const navItems = [
  { label: 'Overview', to: '/', icon: '▦' },
  { label: 'Orders', to: '/orders', icon: '▤' },
  { label: 'Customers', to: '/customers', icon: '♙' },
  { label: 'Services & Pricing', to: '/services', icon: '◈' },
  { label: 'Reports', to: '/reports', icon: '▥' },
  { label: 'Settings', to: '/settings', icon: '⚙' }
]
</script>

<template>
  <slot v-if="isLogin" />
  <div v-else-if="!loaded || !user" class="login-page"><div class="muted">Loading your workspace…</div></div>
  <div v-else class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">L</div>
        <div><div class="brand-name">Laundry Desk</div><div class="brand-sub">SHOP MANAGEMENT</div></div>
      </div>
      <div>
        <div class="nav-label">Workspace</div>
        <nav class="nav-list">
          <NuxtLink v-for="item in navItems" :key="item.to" :to="item.to" class="nav-link">
            <span class="nav-icon">{{ item.icon }}</span>{{ item.label }}
          </NuxtLink>
        </nav>
      </div>
      <div class="sidebar-bottom">Single-shop laundry operations<br>Signed in as {{ user.name }}</div>
    </aside>

    <div class="main-area">
      <header class="topbar">
        <div class="row" style="display:flex;align-items:center;gap:12px">
          <button class="button button-secondary mobile-menu" @click="drawerOpen = true">☰</button>
          <div class="topbar-title">Laundry Management</div>
        </div>
        <div class="user-chip">
          <div class="avatar">{{ user.name.charAt(0).toUpperCase() }}</div>
          <div class="user-name"><div>{{ user.name }}</div><div class="muted" style="font-size:10px;text-transform:capitalize">{{ user.role }}</div></div>
          <button class="button button-secondary button-small" @click="logout">Sign out</button>
        </div>
      </header>
      <main class="content"><slot /></main>
    </div>

    <div v-if="drawerOpen" class="nav-drawer">
      <button class="drawer-close" @click="drawerOpen = false">✕</button>
      <div class="brand"><div class="brand-mark">L</div><div><div class="brand-name">Laundry Desk</div><div class="brand-sub">SHOP MANAGEMENT</div></div></div>
      <nav class="nav-list">
        <NuxtLink v-for="item in navItems" :key="item.to" :to="item.to" class="nav-link"><span class="nav-icon">{{ item.icon }}</span>{{ item.label }}</NuxtLink>
      </nav>
      <div class="sidebar-bottom">Signed in as {{ user.name }}</div>
    </div>
  </div>
</template>
