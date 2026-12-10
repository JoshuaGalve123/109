<script setup lang="ts">
const { api } = useApi()
const services = ref<any[]>([])
const showForm = ref(false)
const editingId = ref<number | null>(null)
const busy = ref(false)
const error = ref('')
const success = ref('')
const form = reactive({ name: '', description: '', price: 0, unit: 'kg' })
const { user } = useAuth()
const money = (v: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(v || 0))

async function load() {
  try { const result = await api<{ services: any[] }>('/services?all=true'); services.value = result.services }
  catch (err: any) { error.value = err?.data?.error || 'Could not load services.' }
}
onMounted(load)

function resetForm() {
  Object.assign(form, { name: '', description: '', price: 0, unit: 'kg' })
  editingId.value = null
  showForm.value = false
}
function editService(service: any) {
  Object.assign(form, { name: service.name, description: service.description || '', price: service.price, unit: service.unit })
  editingId.value = service.id
  showForm.value = true
}
async function save() {
  error.value = ''; success.value = ''; busy.value = true
  try {
    if (editingId.value) {
      await api(`/services/${editingId.value}`, { method: 'PATCH', body: form })
      success.value = 'Service updated.'
    } else {
      await api('/services', { method: 'POST', body: form })
      success.value = 'Service added.'
    }
    resetForm()
    await load()
  } catch (err: any) { error.value = err?.data?.error || 'Could not save service.' }
  finally { busy.value = false }
}
async function toggle(service: any) {
  try { await api(`/services/${service.id}`, { method: 'PATCH', body: { active: !service.active } }); await load() }
  catch (err: any) { error.value = err?.data?.error || 'Could not update service.' }
}
</script>

<template>
  <div class="page-head"><div><div class="eyebrow">Configuration</div><h1 class="page-title">Services & pricing</h1><p class="page-description">Set the services available to staff when creating a laundry order.</p></div><button v-if="user?.role === 'admin'" class="button button-primary" @click="showForm = !showForm; editingId = null; Object.assign(form, { name: '', description: '', price: 0, unit: 'kg' })">＋ Add service</button></div>
  <div v-if="error" class="alert alert-error">{{ error }}</div><div v-if="success" class="alert alert-success">{{ success }}</div>
  <section v-if="showForm" class="form-card" style="margin-bottom:18px"><h2 class="form-section-title">{{ editingId ? 'Edit service' : 'New service' }}</h2><form @submit.prevent="save"><div class="form-grid form-grid-3">
    <div class="field"><label>Service name *</label><input v-model="form.name" class="input" required placeholder="e.g. Wash & Fold"></div>
    <div class="field"><label>Price (₱) *</label><input v-model.number="form.price" class="input" type="number" min="0" step="0.01" required></div>
    <div class="field"><label>Pricing unit</label><select v-model="form.unit" class="select"><option value="kg">Per kilogram (kg)</option><option value="load">Per load</option><option value="piece">Per piece</option></select></div>
    <div class="field" style="grid-column:1/-1"><label>Description</label><input v-model="form.description" class="input" placeholder="Optional details"></div>
  </div><div class="form-actions"><button type="button" class="button button-secondary" @click="resetForm">Cancel</button><button class="button button-primary" :disabled="busy">{{ busy ? 'Saving…' : editingId ? 'Save changes' : 'Save service' }}</button></div></form></section>
  <section class="panel"><div v-if="!services.length" class="empty-state">No services created yet.</div><div v-else class="table-wrap"><table><thead><tr><th>Service</th><th>Description</th><th>Price</th><th>Unit</th><th>Status</th><th v-if="user?.role === 'admin'">Action</th></tr></thead><tbody>
    <tr v-for="service in services" :key="service.id"><td class="primary-cell">{{ service.name }}</td><td class="muted">{{ service.description || '—' }}</td><td class="amount">{{ money(service.price) }}</td><td>per {{ service.unit }}</td><td><span :class="['status', service.active ? 'status-ready' : 'status-cancelled']">{{ service.active ? 'Active' : 'Inactive' }}</span></td><td v-if="user?.role === 'admin'"><div class="toolbar" style="margin:0"><button class="button button-secondary button-small" @click="editService(service)">Edit</button><button class="button button-secondary button-small" @click="toggle(service)">{{ service.active ? 'Deactivate' : 'Activate' }}</button></div></td></tr>
  </tbody></table></div></section>
  <p class="muted" style="font-size:11px">Only administrators can change service pricing. Existing orders keep their original recorded prices.</p>
</template>
