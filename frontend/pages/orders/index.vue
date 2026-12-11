
<script setup lang="ts">
const { api } = useApi()

const orders = ref<any[]>([])
const search = ref('')
const status = ref('')
const error = ref('')
const loading = ref(false)

const money = (v: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP'
  }).format(Number(v || 0))

async function load() {
  loading.value = true

  try {
    const result = await api<{ orders: any[] }>(
      `/orders?search=${encodeURIComponent(search.value)}&status=${encodeURIComponent(status.value)}`
    )

    orders.value = result.orders
    error.value = ''
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not load orders.'
  } finally {
    loading.value = false
  }
}

let timer: ReturnType<typeof setTimeout>

watch([search, status], () => {
  clearTimeout(timer)
  timer = setTimeout(load, 200)
})

onMounted(load)
</script>

<template>
  <div class="page-head">
    <div>
      <div class="eyebrow">Laundry workflow</div>
      <h1 class="page-title">Orders</h1>
      <p class="page-description">
        Create orders and follow each customer's laundry through the shop.
      </p>
    </div>

    <NuxtLink to="/orders/new" class="button button-primary">
      ＋ Create order
    </NuxtLink>
  </div>

  <div v-if="error" class="alert alert-error">{{ error }}</div>

  <section class="panel">
    <div class="toolbar">
      <input
        v-model="search"
        class="input search-input"
        placeholder="Search order, customer, or phone…"
      >

      <select v-model="status" class="select" style="width:auto;min-width:155px">
        <option value="">All statuses</option>
        <option value="received">Received</option>
        <option value="washing">Washing</option>
        <option value="ready">Ready</option>
        <option value="picked_up">Picked up</option>
        <option value="cancelled">Cancelled</option>
      </select>

      <button class="button button-secondary" @click="load">
        Refresh
      </button>
    </div>

    <div v-if="loading" class="empty-state">
      Loading orders…
    </div>

    <div v-else-if="!orders.length" class="empty-state">
      <div class="empty-icon">▤</div>
      No matching orders. Create your first order.
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Order no.</th>
            <th>Customer</th>
            <th>Date</th>
            <th>Status</th>
            <th>Payment</th>
            <th>Total</th>
            <th>Balance</th>
          </tr>
        </thead>

        <tbody>
          <tr v-for="order in orders" :key="order.id">
            <td>
              <NuxtLink class="primary-cell" :to="`/orders/${order.id}`">
                {{ order.order_number }}
              </NuxtLink>
            </td>

            <td>
              {{ order.customer_name }}
              <div class="muted" style="font-size:10px">
                {{ order.customer_phone || '' }}
              </div>
            </td>

            <td class="muted">
              {{ new Date(order.created_at + 'Z').toLocaleDateString('en-PH') }}
            </td>

            <td>
              <span :class="`status status-${order.status}`">
                {{ order.status.replace('_', ' ') }}
              </span>
            </td>

            <td>
              <span :class="`status status-${order.payment_status}`">
                {{ order.payment_status }}
              </span>
            </td>

            <td class="amount">{{ money(order.total) }}</td>
            <td class="amount">{{ money(order.balance) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
