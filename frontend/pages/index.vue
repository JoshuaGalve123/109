<script setup lang="ts">
const { api } = useApi()
const data = ref<any>(null)
const error = ref('')
const loading = ref(true)
const formatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
const money = (value: number) => formatter.format(Number(value || 0))
const dateTime = (value: string) => new Date(value + (value?.endsWith('Z') ? '' : 'Z')).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })

async function load() {
  loading.value = true
  try { data.value = await api('/dashboard'); error.value = '' }
  catch (err: any) { error.value = err?.data?.error || 'Could not load dashboard.' }
  finally { loading.value = false }
}
onMounted(load)
</script>

<template>
  <div class="page-head">
    <div><div class="eyebrow">Your workspace</div><h1 class="page-title">Overview</h1><p class="page-description">A quick look at what is happening in your laundry shop today.</p></div>
    <NuxtLink to="/orders/new" class="button button-primary">＋ Create order</NuxtLink>
  </div>
  <div v-if="error" class="alert alert-error">{{ error }}</div>
  <div v-if="loading" class="muted">Loading dashboard…</div>
  <template v-else-if="data">
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-label">Orders created today</div><div class="stat-value">{{ data.today.order_count }}</div><div class="stat-note">All orders created today</div></div>
      <div class="stat-card"><div class="stat-label">Payments collected today</div><div class="stat-value">{{ money(data.today.paid) }}</div><div class="stat-note">Cash and digital payments received</div></div>
      <div class="stat-card"><div class="stat-label">Active orders</div><div class="stat-value">{{ data.today.active_count }}</div><div class="stat-note">Not yet picked up or cancelled</div></div>
      <div class="stat-card"><div class="stat-label">Ready for pickup</div><div class="stat-value">{{ data.today.ready_count }}</div><div class="stat-note">Orders waiting for customers</div></div>
    </div>
    <section class="panel">
      <div class="panel-head"><h2 class="panel-title">Recent orders</h2><NuxtLink to="/orders" class="button button-secondary button-small">View all orders →</NuxtLink></div>
      <div v-if="!data.recent_orders.length" class="empty-state"><div class="empty-icon">▤</div>No orders yet. Create your first order to get started.</div>
      <div v-else class="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Payment</th><th>Total</th><th>Created</th></tr></thead><tbody>
        <tr v-for="order in data.recent_orders" :key="order.id"><td><NuxtLink class="primary-cell" :to="`/orders/${order.id}`">{{ order.order_number }}</NuxtLink></td><td>{{ order.customer_name }}</td><td><span :class="`status status-${order.status}`">{{ order.status.replace('_',' ') }}</span></td><td><span :class="`status status-${order.payment_status}`">{{ order.payment_status }}</span></td><td class="amount">{{ money(order.total) }}</td><td class="muted">{{ dateTime(order.created_at) }}</td></tr>
      </tbody></table></div>
    </section>
  </template>
</template>
