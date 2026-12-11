
<script setup lang="ts">
const { api } = useApi()
const customers = ref<any[]>([])
const services = ref<any[]>([])
const busy = ref(false)
const error = ref('')
const customerId = ref<number | ''>('')
const showCustomerForm = ref(false)
const customerBusy = ref(false)
const newCustomer = ref({ name: '', phone: '', email: '', notes: '' })
const discount = ref(0)
const notes = ref('')
const dueAt = ref('')
const items = ref<Array<{ service_id: number | ''; quantity: number }>>([{ service_id: '', quantity: 1 }])
const money = (v: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(v || 0))
const lineDetails = computed(() => items.value.map(item => {
  const service = services.value.find(s => s.id === Number(item.service_id))
  return { ...item, service, total: service ? Number(item.quantity || 0) * Number(service.price) : 0 }
}))
const subtotal = computed(() => lineDetails.value.reduce((sum, item) => sum + item.total, 0))
const total = computed(() => Math.max(0, subtotal.value - Number(discount.value || 0)))

onMounted(async () => {
  try {
    const [c, s] = await Promise.all([api<{ customers: any[] }>('/customers'), api<{ services: any[] }>('/services')])
    customers.value = c.customers; services.value = s.services
  } catch (err: any) { error.value = err?.data?.error || 'Could not load customers and services.' }
})
function addItem() { items.value.push({ service_id: '', quantity: 1 }) }
function removeItem(index: number) { if (items.value.length > 1) items.value.splice(index, 1) }
async function addCustomer() {
  error.value = ''
  if (newCustomer.value.name.trim().length < 2) { error.value = 'Customer name must be at least 2 characters.'; return }
  customerBusy.value = true
  try {
    const result = await api<{ customer: any }>('/customers', { method: 'POST', body: newCustomer.value })
    customers.value.unshift(result.customer)
    customerId.value = result.customer.id
    newCustomer.value = { name: '', phone: '', email: '', notes: '' }
    showCustomerForm.value = false
  } catch (err: any) { error.value = err?.data?.error || 'Could not add customer.' }
  finally { customerBusy.value = false }
}
async function submit() {
  error.value = ''
  if (!customerId.value) { error.value = 'Choose a customer first.'; return }
  const validItems = items.value.filter(item => item.service_id && Number(item.quantity) > 0)
  if (!validItems.length) { error.value = 'Add at least one service with a valid quantity.'; return }
  if (Number(discount.value) > subtotal.value) { error.value = 'Discount cannot be greater than the subtotal.'; return }
  busy.value = true
  try {
    const result = await api<{ order: any }>('/orders', { method: 'POST', body: { customer_id: customerId.value, items: validItems, discount: discount.value, notes: notes.value, due_at: dueAt.value || null } })
    await navigateTo(`/orders/${result.order.id}`)
  } catch (err: any) { error.value = err?.data?.error || 'Could not create order.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="page-head"><div><div class="eyebrow">New transaction</div><h1 class="page-title">Create order</h1><p class="page-description">Choose a customer, add laundry services, and review the total.</p></div><NuxtLink to="/orders" class="button button-secondary">← Back to orders</NuxtLink></div>
  <div v-if="error" class="alert alert-error">{{ error }}</div>
  <div class="detail-grid">
    <section class="form-card"><h2 class="form-section-title">Order details</h2><form @submit.prevent="submit">
      <div class="field" style="margin-bottom:17px">
        <label>Customer *</label>
        <div style="display:flex;gap:8px;align-items:center">
          <select v-model="customerId" class="select" required style="flex:1">
            <option value="" disabled>Select customer</option>
            <option v-for="customer in customers" :key="customer.id" :value="customer.id">{{ customer.name }} {{ customer.phone ? `— ${customer.phone}` : '' }}</option>
          </select>
          <button type="button" class="button button-secondary button-small" @click="showCustomerForm = !showCustomerForm">＋ Add New</button>
        </div>
        <div v-if="showCustomerForm" class="panel" style="margin-top:12px;padding:14px">
          <h3 class="form-section-title">New customer</h3>
          <div class="field"><label>Name *</label><input v-model="newCustomer.name" class="input" required minlength="2" placeholder="Customer name"></div>
          <div class="field" style="margin-top:10px"><label>Phone (optional)</label><input v-model="newCustomer.phone" class="input" placeholder="Phone number"></div>
          <div class="field" style="margin-top:10px"><label>Email (optional)</label><input v-model="newCustomer.email" class="input" type="email" placeholder="Email address"></div>
          <div class="field" style="margin-top:10px"><label>Notes (optional)</label><textarea v-model="newCustomer.notes" class="textarea" placeholder="Customer notes"></textarea></div>
          <div class="form-actions">
            <button type="button" class="button button-secondary" @click="showCustomerForm = false">Cancel</button>
            <button type="button" class="button button-primary" :disabled="customerBusy" @click="addCustomer">{{ customerBusy ? 'Saving…' : 'Save Customer' }}</button>
          </div>
        </div>
      </div>
      <div class="panel-head"><h3 class="form-section-title" style="margin:0">Services</h3><button type="button" class="button button-secondary button-small" @click="addItem">＋ Add line</button></div>
      <div v-for="(item, index) in items" :key="index" class="inline-fields" style="margin-bottom:12px">
        <div class="field"><label>Service</label><select v-model.number="item.service_id" class="select"><option value="">Choose service</option><option v-for="service in services" :key="service.id" :value="service.id">
  {{ service.name }} — {{ service.description || 'No description' }} — {{ money(service.price) }}/{{ service.unit }}
</option></select></div>
        <div class="field" style="max-width:110px"><label>Quantity</label><input v-model.number="item.quantity" class="input" type="number" min="1" step="1"></div>
        <button type="button" class="button button-danger button-small" style="margin-bottom:1px" :disabled="items.length === 1" @click="removeItem(index)">×</button>
      </div>
      <div class="field" style="margin-top:18px"><label>Order notes (optional)</label><textarea v-model="notes" class="textarea" placeholder="Special instructions, stain notes, or customer requests"></textarea></div>
      <div class="field" style="margin-top:14px"><label>Expected ready date (optional)</label><input v-model="dueAt" class="input" type="date"></div>
      <div class="field" style="margin-top:14px"><label>Discount (₱)</label><input v-model.number="discount" class="input" type="number" min="0" step="0.01"></div>
      <div class="form-actions"><NuxtLink to="/orders" class="button button-secondary">Cancel</NuxtLink><button class="button button-primary" :disabled="busy || !services.length">{{ busy ? 'Creating…' : 'Create order' }}</button></div>
    </form></section>
    <aside class="panel" style="height:max-content"><h2 class="panel-title">Order summary</h2><div v-for="(line, index) in lineDetails" :key="index" class="summary-row"><div>{{ line.service?.name || 'Select a service' }}<div class="muted">{{ line.quantity }} {{ line.service?.unit || '' }}</div></div><strong>{{ money(line.total) }}</strong></div><div class="summary-row"><span class="muted">Subtotal</span><strong>{{ money(subtotal) }}</strong></div><div class="summary-row"><span class="muted">Discount</span><strong>−{{ money(discount) }}</strong></div><div class="summary-row"><span class="summary-total">Total</span><span class="summary-total">{{ money(total) }}</span></div><p class="muted" style="font-size:10px;line-height:1.5;margin-top:14px">Payments are recorded after the order is created. You can collect a deposit or full payment on the order detail page.</p></aside>
  </div>
</template>
