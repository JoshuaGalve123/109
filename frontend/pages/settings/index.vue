<script setup lang="ts">
const { api } = useApi()
const { user } = useAuth()
const settings = reactive({ business_name: 'My Laundry Shop', currency: 'PHP' })
const staff = ref<any[]>([])
const staffForm = reactive({ name: '', email: '', password: '', role: 'staff' })
const error = ref('')
const success = ref('')
const saving = ref(false)
const staffSaving = ref(false)
const passwordForm = reactive({ current_password: '', new_password: '', confirm_password: '' })
const passwordSaving = ref(false)
const isAdmin = computed(() => user.value?.role === 'admin')

async function load() {
  try {
    const result = await api<{ settings: any }>('/dashboard/settings')
    Object.assign(settings, result.settings)
    if (isAdmin.value) {
      const users = await api<{ staff: any[] }>('/auth/staff')
      staff.value = users.staff
    }
  } catch (err: any) { error.value = err?.data?.error || 'Could not load settings.' }
}
onMounted(load)

async function saveSettings() {
  error.value = ''; success.value = ''; saving.value = true
  try { const result = await api<{ settings: any }>('/dashboard/settings', { method: 'PATCH', body: settings }); Object.assign(settings, result.settings); success.value = 'Shop settings saved.' }
  catch (err: any) { error.value = err?.data?.error || 'Could not save settings.' }
  finally { saving.value = false }
}
async function changePassword() {
  error.value = ''; success.value = ''
  if (passwordForm.new_password !== passwordForm.confirm_password) { error.value = 'New password and confirmation do not match.'; return }
  passwordSaving.value = true
  try {
    await api('/auth/change-password', { method: 'POST', body: { current_password: passwordForm.current_password, new_password: passwordForm.new_password } })
    Object.assign(passwordForm, { current_password: '', new_password: '', confirm_password: '' })
    success.value = 'Password changed. Sign out and sign in again.'
  } catch (err: any) { error.value = err?.data?.error || 'Could not change password.' }
  finally { passwordSaving.value = false }
}

async function addStaff() {
  error.value = ''; success.value = ''; staffSaving.value = true
  try {
    await api('/auth/staff', { method: 'POST', body: staffForm })
    Object.assign(staffForm, { name: '', email: '', password: '', role: 'staff' })
    success.value = 'Staff account created.'
    const result = await api<{ staff: any[] }>('/auth/staff'); staff.value = result.staff
  } catch (err: any) { error.value = err?.data?.error || 'Could not create staff account.' }
  finally { staffSaving.value = false }
}
</script>

<template>
  <div class="page-head"><div><div class="eyebrow">Workspace configuration</div><h1 class="page-title">Settings</h1><p class="page-description">Configure your shop details and staff access.</p></div></div>
  <div v-if="error" class="alert alert-error">{{ error }}</div><div v-if="success" class="alert alert-success">{{ success }}</div>
  <section class="form-card" style="margin-bottom:18px"><h2 class="form-section-title">Shop information</h2><form @submit.prevent="saveSettings"><div class="form-grid"><div class="field"><label>Business name</label><input v-model="settings.business_name" class="input" required :disabled="!isAdmin"></div><div class="field"><label>Currency</label><select v-model="settings.currency" class="select" disabled><option value="PHP">Philippine Peso (PHP)</option></select><span class="muted" style="font-size:10px">The first version uses Philippine Peso for all displays.</span></div></div><div v-if="isAdmin" class="form-actions"><button class="button button-primary" :disabled="saving">{{ saving ? 'Saving…' : 'Save settings' }}</button></div><div v-else class="muted" style="font-size:11px;margin-top:12px">Only administrators can change shop information.</div></form></section>
  <section class="form-card" style="margin-bottom:18px"><h2 class="form-section-title">Change your password</h2><form @submit.prevent="changePassword"><div class="form-grid"><div class="field"><label>Current password</label><input v-model="passwordForm.current_password" class="input" type="password" autocomplete="current-password" required></div><div></div><div class="field"><label>New password</label><input v-model="passwordForm.new_password" class="input" type="password" minlength="8" autocomplete="new-password" required></div><div class="field"><label>Confirm new password</label><input v-model="passwordForm.confirm_password" class="input" type="password" minlength="8" autocomplete="new-password" required></div></div><div class="form-actions"><button class="button button-primary" :disabled="passwordSaving">{{ passwordSaving ? 'Updating…' : 'Change password' }}</button></div></form></section>
  <section v-if="isAdmin" class="form-card" style="margin-bottom:18px"><h2 class="form-section-title">Create staff account</h2><form @submit.prevent="addStaff"><div class="form-grid form-grid-3"><div class="field"><label>Full name</label><input v-model="staffForm.name" class="input" required></div><div class="field"><label>Email address</label><input v-model="staffForm.email" class="input" type="email" required></div><div class="field"><label>Temporary password</label><input v-model="staffForm.password" class="input" type="password" minlength="8" required placeholder="At least 8 characters"></div><div class="field"><label>Role</label><select v-model="staffForm.role" class="select"><option value="staff">Staff</option><option value="admin">Administrator</option></select></div></div><div class="form-actions"><button class="button button-primary" :disabled="staffSaving">{{ staffSaving ? 'Creating…' : 'Create account' }}</button></div></form></section>
  <section v-if="isAdmin" class="panel"><div class="panel-head"><h2 class="panel-title">Staff accounts</h2></div><div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account status</th></tr></thead><tbody><tr v-for="person in staff" :key="person.id"><td class="primary-cell">{{ person.name }}</td><td>{{ person.email }}</td><td style="text-transform:capitalize">{{ person.role }}</td><td><span :class="['status', person.active ? 'status-ready' : 'status-cancelled']">{{ person.active ? 'Active' : 'Inactive' }}</span></td></tr></tbody></table></div></section>
</template>
