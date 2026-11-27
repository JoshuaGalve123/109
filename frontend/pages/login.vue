<script setup lang="ts">
definePageMeta({ layout: 'default' })
const { login, user, load } = useAuth()
const email = ref('admin@laundry.local')
const password = ref('ChangeMe123!')
const busy = ref(false)
const error = ref('')

onMounted(async () => {
  const currentUser = user.value || await load()
  if (currentUser) await navigateTo('/')
})

async function submit() {
  error.value = ''
  busy.value = true
  try {
    await login(email.value, password.value)
    await navigateTo('/')
  } catch (err: any) {
    error.value = err?.data?.error || 'Unable to sign in. Check that the API is running.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <form class="login-card" @submit.prevent="submit">
      <div class="brand" style="padding:0;color:var(--ink)">
        <div class="brand-mark">L</div>
        <div><div class="brand-name">Laundry Desk</div><div class="brand-sub" style="color:var(--muted)">SHOP MANAGEMENT</div></div>
      </div>
      <h1>Welcome back</h1>
      <p>Sign in to manage orders, customers, and payments.</p>
      <div v-if="error" class="alert alert-error">{{ error }}</div>
      <div class="login-fields">
        <div class="field"><label>Email address</label><input v-model="email" class="input" type="email" autocomplete="username" required></div>
        <div class="field"><label>Password</label><input v-model="password" class="input" type="password" autocomplete="current-password" required></div>
        <button class="button button-primary" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
      </div>
      <div class="footer-note">First setup: use the temporary admin login, then change it before real shop use.</div>
    </form>
  </div>
</template>
