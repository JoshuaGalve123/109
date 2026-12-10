<script setup lang="ts">
const { api } = useApi()
const customers = ref<any[]>([])
const search = ref('')
const showForm = ref(false)
const editingId = ref<number | null>(null)
const busy = ref(false)
const error = ref('')
const success = ref('')
const form = reactive({ name: '', phone: '', email: '', notes: '' })
const money = (v: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(v || 0))

async function load() {
  try { const result = await api<{ customers: any[] }>(`/customers?search=${encodeURIComponent(search.value)}`); customers.value = result.customers }
  catch (err: any) { error.value = err?.data?.error || 'Could not load customers.' }
}
let timer: ReturnType<typeof setTimeout>
watch(search, () => { clearTimeout(timer); timer = setTimeout(load, 250) })
onMounted(load)

function resetForm() {
  Object.assign(form, { name: '', phone: '', email: '', notes: '' })
  editingId.value = null
  showForm.value = false
}
function editCustomer(customer: any) {
  Object.assign(form, { name: customer.name, phone: customer.phone || '', email: customer.email || '', notes: customer.notes || '' })
  editingId.value = customer.id
  showForm.value = true
}
async function save() {
  error.value = ''; success.value = ''; busy.value = true
  try {
    if (editingId.value) {
      await api(`/customers/${editingId.value}`, { method: 'PATCH', body: form })
      success.value = 'Customer updated.'
    } else {
      await api('/customers', { method: 'POST', body: form })
      success.value = 'Customer added successfully.'
    }
    resetForm(); await load()
  } catch (err: any) { error.value = err?.data?.error || 'Could not save customer.' }
  finally { busy.value = false }
}
async function deleteCustomer(customer: any) {
  if (!window.confirm(`Delete ${customer.name}? Customers with order history cannot be deleted.`)) return
  error.value = ''; success.value = ''
  try { await api(`/customers/${customer.id}`, { method: 'DELETE' }); success.value = 'Customer deleted.'; await load() }
  catch (err: any) { error.value = err?.data?.error || 'Could not delete customer.' }
}
</script>

<template>
  <div class="page-head"><div><div class="eyebrow">People</div><h1 class="page-title">Customers</h1><p class="page-description">Keep customer contact details and view their laundry history.</p></div><button class="button button-primary" @click="showForm = !showForm; editingId = null; Object.assign(form, { name: '', phone: '', email: '', notes: '' })">＋ Add customer</button></div>
  <div v-if="error" class="alert alert-error">{{ error }}</div><div v-if="success" class="alert alert-success">{{ success }}</div>
  <section v-if="showForm" class="form-card" style="margin-bottom:18px"><h2 class="form-section-title">{{ editingId ? 'Edit customer' : 'New customer' }}</h2><form @submit.prevent="save">
    <div class="form-grid"><div class="field"><label>Customer name *</label><input v-model="form.name" class="input" required minlength="2" placeholder="e.g. Maria Santos"></div><div class="field"><label>Phone number</label><input v-model="form.phone" class="input" placeholder="09XX XXX XXXX"></div><div class="field"><label>Email (optional)</label><input v-model="form.email" class="input" type="email" placeholder="customer@email.com"></div><div class="field"><label>Notes (optional)</label><input v-model="form.notes" class="input" placeholder="Helpful details"></div></div>
    <div class="form-actions"><button type="button" class="button button-secondary" @click="resetForm">Cancel</button><button class="button button-primary" :disabled="busy">{{ busy ? 'Saving…' : editingId ? 'Save changes' : 'Save customer' }}</button></div>
  </form></section>
  <section class="panel"><div class="toolbar"><input v-model="search" class="input search-input" placeholder="Search name, phone, or email…"></div>
    <div v-if="!customers.length" class="empty-state"><div class="empty-icon">♙</div>No customers found. Add a customer to create an order.</div>
    <div v-else class="table-wrap"><table><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Orders</th><th>Lifetime order value</th><th>Added</th><th>Actions</th></tr></thead><tbody>
      <tr v-for="customer in customers" :key="customer.id"><td class="primary-cell">{{ customer.name }}</td><td>{{ customer.phone || '—' }}</td><td>{{ customer.email || '—' }}</td><td>{{ customer.order_count }}</td><td class="amount">{{ money(customer.lifetime_total) }}</td><td class="muted">{{ new Date(customer.created_at + 'Z').toLocaleDateString('en-PH') }}</td><td><div class="toolbar" style="margin:0"><button class="button button-secondary button-small" @click="editCustomer(customer)">Edit</button><button class="button button-secondary button-small" @click="deleteCustomer(customer)">Delete</button></div></td></tr>
    </tbody></table></div>
  </section>
</template>
