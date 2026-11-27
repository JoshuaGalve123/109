<script setup lang="ts">
const { api } = useApi()
function todayLocal() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
const from = ref(todayLocal())
const to = ref(todayLocal())
const report = ref<any>(null)
const error = ref('')
const loading = ref(false)
const money = (v: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(v || 0))
async function load() {
  error.value = ''; loading.value = true
  try { report.value = await api(`/dashboard/reports?from=${from.value}&to=${to.value}`) }
  catch (err: any) { error.value = err?.data?.error || 'Could not load report.' }
  finally { loading.value = false }
}
onMounted(load)
</script>

<template>
  <div class="page-head"><div><div class="eyebrow">Business performance</div><h1 class="page-title">Reports</h1><p class="page-description">Review order value and actual payments received during a date range.</p></div></div>
  <div v-if="error" class="alert alert-error">{{ error }}</div>
  <section class="panel"><div class="toolbar" style="align-items:end"><div class="field"><label>From</label><input v-model="from" class="input" type="date"></div><div class="field"><label>To</label><input v-model="to" class="input" type="date"></div><button class="button button-primary" @click="load">Run report</button></div></section>
  <div v-if="loading" class="muted">Loading report…</div>
  <template v-else-if="report">
    <div class="stats-grid"><div class="stat-card"><div class="stat-label">Orders</div><div class="stat-value">{{ report.summary.order_count }}</div><div class="stat-note">Non-cancelled orders created</div></div><div class="stat-card"><div class="stat-label">Order sales value</div><div class="stat-value">{{ money(report.summary.sales) }}</div><div class="stat-note">Total order value less discounts</div></div><div class="stat-card"><div class="stat-label">Payments collected</div><div class="stat-value">{{ money(report.summary.collected) }}</div><div class="stat-note">Payments received during the period</div></div><div class="stat-card"><div class="stat-label">Discounts given</div><div class="stat-value">{{ money(report.summary.discounts) }}</div><div class="stat-note">Discount amount on orders</div></div></div>
    <section class="panel"><div class="panel-head"><h2 class="panel-title">Daily order activity</h2><span class="muted" style="font-size:11px">{{ report.from }} to {{ report.to }}</span></div><div v-if="!report.daily.length" class="empty-state">No orders in this date range.</div><div v-else class="table-wrap"><table><thead><tr><th>Date</th><th>Orders</th><th>Order sales</th></tr></thead><tbody><tr v-for="day in report.daily" :key="day.day"><td>{{ new Date(day.day + 'T00:00:00').toLocaleDateString('en-PH',{dateStyle:'medium'}) }}</td><td>{{ day.orders }}</td><td class="amount">{{ money(day.sales) }}</td></tr></tbody></table></div></section>
    <section class="panel"><div class="panel-head"><h2 class="panel-title">Payments by method</h2></div><div v-if="!report.payment_methods.length" class="empty-state">No payments received in this date range.</div><div v-else class="table-wrap"><table><thead><tr><th>Method</th><th>Transactions</th><th>Collected</th></tr></thead><tbody><tr v-for="row in report.payment_methods" :key="row.method"><td style="text-transform:capitalize">{{ row.method.replace('_',' ') }}</td><td>{{ row.transactions }}</td><td class="amount">{{ money(row.amount) }}</td></tr></tbody></table></div></section>
  </template>
</template>
