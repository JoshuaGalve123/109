<script setup lang="ts">
type GoogleConnection = {
  enabled: boolean
  connected: boolean
  email: string | null
  createdAt: string | null
}

const { api, apiWithCsrf } = useApi()
const { user } = useAuth()
const route = useRoute()
const settings = reactive({ business_name: 'My Laundry Shop', currency: 'PHP' })
const google = reactive<GoogleConnection>({ enabled: false, connected: false, email: null, createdAt: null })
const staff = ref<any[]>([])
const staffForm = reactive({ name: '', email: '', password: '', role: 'staff' })
const error = ref('')
const success = ref('')
const saving = ref(false)
const staffSaving = ref(false)
const googleBusy = ref(false)
const showUnlinkForm = ref(false)
const unlinkConfirmed = ref(false)
const linkPassword = ref('')
const unlinkPassword = ref('')
const passwordForm = reactive({ current_password: '', new_password: '', confirm_password: '' })
const passwordSaving = ref(false)
const isAdmin = computed(() => user.value?.role === 'admin')

const googleMessages: Record<string, { type: 'success' | 'error'; text: string }> = {
  connected: { type: 'success', text: 'Google account connected.' },
  already_connected: { type: 'success', text: 'That Google account is already connected to your profile.' },
  already_linked: { type: 'error', text: 'That Google account is already connected to another Laundry Desk account.' },
  different_google_connected: { type: 'error', text: 'A different Google account is already connected to your profile. Disconnect it before connecting another.' },
  cancelled: { type: 'error', text: 'Google account linking was cancelled.' },
  expired_transaction: { type: 'error', text: 'The Google account linking request expired. Please try again.' },
  invalid_transaction: { type: 'error', text: 'Google could not verify this linking request. Please try again.' },
  session_changed: { type: 'error', text: 'Your sign-in session changed. Sign in again and restart account linking.' },
  unverified_email: { type: 'error', text: 'Google could not confirm this email address.' },
  failed: { type: 'error', text: 'Google account linking could not be completed. Please try again.' },
  not_configured: { type: 'error', text: 'Google sign-in is not configured for this installation.' }
}

async function load() {
  try {
    const result = await api<{ settings: any }>('/dashboard/settings')
    Object.assign(settings, result.settings)
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not load shop settings.'
  }

  try {
    const result = await api<{ google: GoogleConnection }>('/auth/google/connections')
    Object.assign(google, result.google)
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not load connected accounts.'
  }

  if (isAdmin.value) {
    try {
      const result = await api<{ staff: any[] }>('/auth/staff')
      staff.value = result.staff
    } catch (err: any) {
      error.value = err?.data?.error || 'Could not load staff accounts.'
    }
  }
}

onMounted(async () => {
  const googleResult = route.query.google
  if (typeof googleResult === 'string' && googleMessages[googleResult]) {
    const message = googleMessages[googleResult]
    if (message.type === 'success') success.value = message.text
    else error.value = message.text
  }
  await load()
})

async function saveSettings() {
  error.value = ''
  success.value = ''
  saving.value = true
  try {
    const result = await api<{ settings: any }>('/dashboard/settings', { method: 'PATCH', body: settings })
    Object.assign(settings, result.settings)
    success.value = 'Shop settings saved.'
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not save settings.'
  } finally {
    saving.value = false
  }
}

async function changePassword() {
  error.value = ''
  success.value = ''
  if (passwordForm.new_password !== passwordForm.confirm_password) {
    error.value = 'New password and confirmation do not match.'
    return
  }
  passwordSaving.value = true
  try {
    await api('/auth/change-password', {
      method: 'POST',
      body: { current_password: passwordForm.current_password, new_password: passwordForm.new_password }
    })
    Object.assign(passwordForm, { current_password: '', new_password: '', confirm_password: '' })
    success.value = 'Password changed. Sign out and sign in again.'
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not change password.'
  } finally {
    passwordSaving.value = false
  }
}

async function addStaff() {
  error.value = ''
  success.value = ''
  staffSaving.value = true
  try {
    await api('/auth/staff', { method: 'POST', body: staffForm })
    Object.assign(staffForm, { name: '', email: '', password: '', role: 'staff' })
    success.value = 'Staff account created.'
    const result = await api<{ staff: any[] }>('/auth/staff')
    staff.value = result.staff
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not create staff account.'
  } finally {
    staffSaving.value = false
  }
}

async function connectGoogle() {
  error.value = ''
  success.value = ''
  googleBusy.value = true
  try {
    const result = await apiWithCsrf<{ authorizationUrl: string }>('/auth/google/link', {
      method: 'POST',
      body: { current_password: linkPassword.value }
    })
    const authorizationUrl = new URL(result.authorizationUrl)
    if (authorizationUrl.origin !== 'https://accounts.google.com') throw new Error('Invalid authorization endpoint.')
    linkPassword.value = ''
    window.location.assign(authorizationUrl.toString())
    return
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not start Google account linking.'
  }
  googleBusy.value = false
}

async function disconnectGoogle() {
  error.value = ''
  success.value = ''
  googleBusy.value = true
  try {
    await apiWithCsrf('/auth/google/unlink', {
      method: 'POST',
      body: { current_password: unlinkPassword.value, confirmed: unlinkConfirmed.value }
    })
    unlinkPassword.value = ''
    unlinkConfirmed.value = false
    showUnlinkForm.value = false
    success.value = 'Google account disconnected. You can still sign in with your password.'
    const result = await api<{ google: GoogleConnection }>('/auth/google/connections')
    Object.assign(google, result.google)
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not disconnect the Google account.'
  } finally {
    googleBusy.value = false
  }
}

function cancelDisconnect() {
  showUnlinkForm.value = false
  unlinkPassword.value = ''
  unlinkConfirmed.value = false
}
</script>

<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">Workspace configuration</div>
      <h1 class="page-title">Settings</h1>
      <p class="page-description">Configure your shop details and staff access.</p>
    </div>
  </div>
  <div v-if="error" class="alert alert-error" role="alert">{{ error }}</div>
  <div v-if="success" class="alert alert-success" role="status">{{ success }}</div>

  <section class="form-card settings-section">
    <h2 class="form-section-title">Connected accounts</h2>
    <div class="connected-account">
      <div class="connected-account-brand"><GoogleMark /><strong>Google</strong></div>
      <div class="connected-account-detail">
        <template v-if="google.connected">
          <span class="status status-ready">Connected</span>
          <span class="connected-account-email">{{ google.email }}</span>
        </template>
        <span v-else class="muted">Not connected</span>
      </div>
      <button
        v-if="google.connected && !showUnlinkForm"
        class="button button-secondary"
        type="button"
        :disabled="googleBusy"
        @click="showUnlinkForm = true"
      >
        Disconnect Google account
      </button>
    </div>

    <p v-if="!google.enabled" class="connected-account-note" role="status">
      Google sign-in is not configured. Email and password sign-in remain available.
    </p>

    <form v-if="!google.connected && google.enabled" class="account-action" @submit.prevent="connectGoogle">
      <p class="muted account-action-copy">Confirm your password before connecting a Google account.</p>
      <div class="account-action-fields">
        <div class="field">
          <label for="google-link-password">Current password</label>
          <input
            id="google-link-password"
            v-model="linkPassword"
            class="input"
            type="password"
            autocomplete="current-password"
            required
          >
        </div>
        <button class="button button-primary" :disabled="googleBusy || !linkPassword">
          {{ googleBusy ? 'Starting Google sign-in...' : 'Connect Google account' }}
        </button>
      </div>
    </form>

    <form v-if="google.connected && showUnlinkForm" class="account-action" @submit.prevent="disconnectGoogle">
      <p class="muted account-action-copy">
        Re-enter your password to confirm this change. Your local password sign-in will remain available.
      </p>
      <div class="account-action-fields">
        <div class="field">
          <label for="google-unlink-password">Current password</label>
          <input
            id="google-unlink-password"
            v-model="unlinkPassword"
            class="input"
            type="password"
            autocomplete="current-password"
            required
          >
        </div>
        <label class="unlink-confirm">
          <input v-model="unlinkConfirmed" type="checkbox">
          I understand Google sign-in will be disconnected from this account.
        </label>
      </div>
      <div class="form-actions">
        <button class="button button-secondary" type="button" :disabled="googleBusy" @click="cancelDisconnect">
          Cancel
        </button>
        <button class="button button-danger" :disabled="googleBusy || !unlinkPassword || !unlinkConfirmed">
          {{ googleBusy ? 'Disconnecting...' : 'Confirm disconnect' }}
        </button>
      </div>
    </form>
  </section>

  <section class="form-card settings-section">
    <h2 class="form-section-title">Shop information</h2>
    <form @submit.prevent="saveSettings">
      <div class="form-grid">
        <div class="field">
          <label for="business-name">Business name</label>
          <input id="business-name" v-model="settings.business_name" class="input" required :disabled="!isAdmin">
        </div>
        <div class="field">
          <label for="currency">Currency</label>
          <input id="currency" class="input" value="Philippine Peso (PHP)" disabled>
        </div>
      </div>
      <div v-if="isAdmin" class="form-actions">
        <button class="button button-primary" :disabled="saving">{{ saving ? 'Saving...' : 'Save settings' }}</button>
      </div>
      <div v-else class="muted" style="font-size: 11px; margin-top: 12px">Only administrators can change shop information.</div>
    </form>
  </section>

  <section class="form-card settings-section">
    <h2 class="form-section-title">Change your password</h2>
    <form @submit.prevent="changePassword">
      <div class="form-grid">
        <div class="field">
          <label for="current-password">Current password</label>
          <input id="current-password" v-model="passwordForm.current_password" class="input" type="password" autocomplete="current-password" required>
        </div>
        <div></div>
        <div class="field">
          <label for="new-password">New password</label>
          <input id="new-password" v-model="passwordForm.new_password" class="input" type="password" minlength="8" autocomplete="new-password" required>
        </div>
        <div class="field">
          <label for="confirm-password">Confirm new password</label>
          <input id="confirm-password" v-model="passwordForm.confirm_password" class="input" type="password" minlength="8" autocomplete="new-password" required>
        </div>
      </div>
      <div class="form-actions">
        <button class="button button-primary" :disabled="passwordSaving">{{ passwordSaving ? 'Updating...' : 'Change password' }}</button>
      </div>
    </form>
  </section>

  <section v-if="isAdmin" class="form-card settings-section">
    <h2 class="form-section-title">Create staff account</h2>
    <form @submit.prevent="addStaff">
      <div class="form-grid form-grid-3">
        <div class="field">
          <label for="staff-name">Full name</label>
          <input id="staff-name" v-model="staffForm.name" class="input" required>
        </div>
        <div class="field">
          <label for="staff-email">Email address</label>
          <input id="staff-email" v-model="staffForm.email" class="input" type="email" required>
        </div>
        <div class="field">
          <label for="staff-password">Temporary password</label>
          <input id="staff-password" v-model="staffForm.password" class="input" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters">
        </div>
        <div class="field">
          <label for="staff-role">Role</label>
          <select id="staff-role" v-model="staffForm.role" class="select">
            <option value="staff">Staff</option>
            <option value="admin">Administrator</option>
          </select>
        </div>
      </div>
      <div class="form-actions">
        <button class="button button-primary" :disabled="staffSaving">{{ staffSaving ? 'Creating...' : 'Create account' }}</button>
      </div>
    </form>
  </section>

  <section v-if="isAdmin" class="panel">
    <div class="panel-head"><h2 class="panel-title">Staff accounts</h2></div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account status</th></tr></thead>
        <tbody>
          <tr v-for="person in staff" :key="person.id">
            <td class="primary-cell">{{ person.name }}</td>
            <td>{{ person.email }}</td>
            <td style="text-transform: capitalize">{{ person.role }}</td>
            <td><span :class="['status', person.active ? 'status-ready' : 'status-cancelled']">{{ person.active ? 'Active' : 'Inactive' }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.settings-section {
  margin-bottom: 18px;
}

.connected-account,
.connected-account-brand,
.connected-account-detail,
.account-action-fields {
  display: flex;
  align-items: center;
  gap: 12px;
}

.connected-account {
  justify-content: space-between;
  flex-wrap: wrap;
}

.connected-account-brand {
  min-width: 100px;
  color: #1f1f1f;
  font-size: 13px;
}

.connected-account-detail {
  min-width: 0;
  flex: 1;
  flex-wrap: wrap;
}

.connected-account-email {
  overflow-wrap: anywhere;
  color: #53625d;
  font-size: 12px;
}

.connected-account-note,
.account-action-copy {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.6;
}

.account-action {
  margin-top: 16px;
  padding-top: 15px;
  border-top: 1px solid var(--line);
}

.account-action-fields {
  align-items: end;
  flex-wrap: wrap;
  margin-top: 12px;
}

.account-action-fields > .field {
  width: min(320px, 100%);
}

.unlink-confirm {
  display: flex;
  max-width: 480px;
  align-items: flex-start;
  gap: 8px;
  color: #53625d;
  font-size: 12px;
  line-height: 1.5;
}

.unlink-confirm input {
  margin: 2px 0 0;
}

@media (max-width: 560px) {
  .connected-account {
    align-items: flex-start;
    flex-direction: column;
  }

  .connected-account-detail,
  .account-action-fields > .field,
  .connected-account > .button {
    width: 100%;
  }
}
</style>
