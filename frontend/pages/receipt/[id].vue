<script setup lang="ts">
const route = useRoute()
const { api } = useApi()
const order = ref<any>(null)
const businessName = ref('Laundry Shop')
const error = ref('')
const money = (v: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(v || 0))
function printReceipt() { window.print() }
onMounted(async () => {
  try {
    const [o, s] = await Promise.all([api<{ order: any }>(`/orders/${route.params.id}`), api<{ settings: any }>('/dashboard/settings')])
    order.value = o.order; businessName.value = s.settings.business_name || businessName.value
  } catch (err: any) { error.value = err?.data?.error || 'Could not load receipt.' }
})
</script>

<template>
  <div class="no-print page-head"><div><div class="eyebrow">Customer copy</div><h1 class="page-title">Receipt</h1><p class="page-description">Use your browser's print dialog to print or save as PDF.</p></div><div class="toolbar"><NuxtLink :to="`/orders/${route.params.id}`" class="button button-secondary">← Order</NuxtLink><button class="button button-primary" @click="printReceipt">Print receipt</button></div></div>
  <div v-if="error" class="alert alert-error no-print">{{ error }}</div>
  <section v-if="order" class="receipt" style="width:min(620px,100%);margin:20px auto;background:white;padding:34px;border:1px solid #e5e5e5;color:#17211f">
    <div style="text-align:center;border-bottom:1px dashed #aaa;padding-bottom:18px"><h1 style="font:800 22px Manrope;margin:0 0 6px">{{ businessName }}</h1><div style="font-size:12px;color:#69736e">Laundry service receipt</div></div>
    <div style="display:flex;justify-content:space-between;gap:15px;padding:18px 0;font-size:12px"><div><strong>{{ order.order_number }}</strong><div style="color:#69736e;margin-top:5px">{{ new Date(order.created_at + 'Z').toLocaleString('en-PH') }}</div></div><div style="text-align:right"><strong>{{ order.customer_name }}</strong><div style="color:#69736e;margin-top:5px">{{ order.customer_phone || '' }}</div></div></div>
    <table><thead><tr><th>Service</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody><tr v-for="item in order.items" :key="item.id"><td>{{ item.service_name }}</td><td>{{ item.quantity }} {{ item.unit }}</td><td>{{ money(item.unit_price) }}</td><td>{{ money(item.line_total) }}</td></tr></tbody></table>
    <div style="width:260px;margin:18px 0 0 auto;font-size:12px"><div class="summary-row"><span>Subtotal</span><strong>{{ money(order.subtotal) }}</strong></div><div class="summary-row"><span>Discount</span><strong>−{{ money(order.discount) }}</strong></div><div class="summary-row"><strong>Total</strong><strong style="font-size:18px">{{ money(order.total) }}</strong></div><div class="summary-row"><span>Paid</span><strong>{{ money(order.amount_paid) }}</strong></div><div class="summary-row"><strong>Balance</strong><strong>{{ money(order.balance) }}</strong></div></div>
    <div style="text-align:center;border-top:1px dashed #aaa;margin-top:22px;padding-top:18px;font-size:11px;color:#69736e">Thank you for your business!</div>
  </section>
</template>

<style scoped>
@media print { :global(body){background:#fff!important} .receipt{border:0!important;margin:0 auto!important;padding:15px!important;width:100%!important} }
</style>
