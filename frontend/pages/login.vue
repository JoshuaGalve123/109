<script setup lang="ts">
definePageMeta({ layout: 'auth' })

const { login, user, load } = useAuth()
const { api } = useApi()
const route = useRoute()
const email = ref('')
const password = ref('')
const busy = ref(false)
const googleBusy = ref(false)
const googleEnabled = ref(false)
const googleStatusLoaded = ref(false)
const error = ref('')

const googleErrors: Record<string, string> = {
  cancelled: 'Google sign-in was cancelled.',
  not_linked: 'This Google account is not connected to a Laundry Desk account. Sign in with your password, then connect it in Settings.',
  account_unavailable: 'This Laundry Desk account is unavailable. Contact an administrator.',
  invalid_transaction: 'Google sign-in could not be verified. Please try again.',
  expired_transaction: 'The Google sign-in request expired. Please try again.',
  unverified_email: 'Google could not confirm this email address.',
  not_configured: 'Google sign-in is not configured for this installation.',
  failed: 'Google sign-in could not be completed. Please try again.'
}

onMounted(async () => {
  const googleResult = route.query.google
  if (typeof googleResult === 'string' && googleErrors[googleResult]) {
    error.value = googleErrors[googleResult]
  }

  const [currentUser] = await Promise.all([
    user.value ? Promise.resolve(user.value) : load(),
    api<{ enabled: boolean }>('/auth/google/status')
      .then((result) => { googleEnabled.value = result.enabled })
      .catch(() => { googleEnabled.value = false })
      .finally(() => { googleStatusLoaded.value = true })
  ])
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

function startGoogleSignIn() {
  if (busy.value || googleBusy.value || !googleEnabled.value) return
  googleBusy.value = true
  error.value = ''
  const apiBase = String(useRuntimeConfig().public.apiBase).replace(/\/$/, '')
  window.location.assign(`${apiBase}/auth/google`)
}
</script>

<template>
  <div class="login-page">
    <form class="login-card" @submit.prevent="submit">
      <div class="brand" style="padding: 0; color: var(--ink)">
        <div class="brand-mark">L</div>
        <div>
          <div class="brand-name">Laundry Desk</div>
          <div class="brand-sub" style="color: var(--muted)">SHOP MANAGEMENT</div>
        </div>
      </div>
      <h1>Welcome back</h1>
      <p>Sign in to manage orders, customers, and payments.</p>
      <div v-if="error" class="alert alert-error" role="alert">{{ error }}</div>
      <div class="login-fields">
        <div class="field">
          <label for="login-email">Email address</label>
          <input id="login-email" v-model="email" class="input" type="email" autocomplete="username" required>
        </div>
        <div class="field">
          <label for="login-password">Password</label>
          <input id="login-password" v-model="password" class="input" type="password" autocomplete="current-password" required>
        </div>
        <button class="button button-primary" :disabled="busy || googleBusy">
          {{ busy ? 'Signing in...' : 'Sign in' }}
        </button>
      </div>

      <div class="signin-divider" aria-hidden="true"><span>or</span></div>
      <button
        class="google-button"
        type="button"
        :disabled="busy || googleBusy || !googleStatusLoaded || !googleEnabled"
        aria-describedby="google-signin-status"
        @click="startGoogleSignIn"
      >
        <GoogleMark />
        <span>{{ googleBusy ? 'Redirecting to Google...' : 'Sign in with Google' }}</span>
      </button>
      <p id="google-signin-status" class="google-status" aria-live="polite">
        <template v-if="!googleStatusLoaded">Checking Google sign-in availability...</template>
        <template v-else-if="!googleEnabled">Google sign-in is not configured. Use your email and password.</template>
      </p>
      <div class="footer-note">Use the account created for your shop.</div>
    </form>
  </div>
</template>

<style scoped>
.signin-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0;
  color: #82908a;
  font-size: 11px;
}

.signin-divider::before,
.signin-divider::after {
  height: 1px;
  flex: 1;
  background: #e5ebe8;
  content: '';
}

.google-button {
  display: flex;
  width: 100%;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #747775;
  border-radius: 8px;
  background: #fff;
  color: #1f1f1f;
  font-family: Arial, sans-serif;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color .15s ease, box-shadow .15s ease;
}

.google-button:hover:not(:disabled) {
  background: #f8faff;
  box-shadow: 0 1px 3px rgb(60 64 67 / 30%);
}

.google-button:focus-visible {
  outline: 3px solid #7ab5ff;
  outline-offset: 2px;
}

.google-button:disabled {
  cursor: not-allowed;
  opacity: .58;
}

.google-status {
  min-height: 15px;
  margin: 8px 0 0;
  color: #71807b;
  font-size: 10px;
  line-height: 1.5;
  text-align: center;
}
</style>
