
<script setup lang="ts">
const route = useRoute()
const { api } = useApi()
const { showToast } = useToast()

const order = ref<any>(null)
const loading = ref(true)
const error = ref('')
const success = ref('')
const statusBusy = ref(false)
const paymentBusy = ref(false)
const emailBusy = ref(false)

const payment = reactive({
  method: 'cash',
  reference: ''
})

const statusOptions = [
  { value: 'received', label: 'Received' },
  { value: 'washing', label: 'Washing' },
  { value: 'ready', label: 'Ready for pickup' },
  { value: 'picked_up', label: 'Picked up' },
  { value: 'cancelled', label: 'Cancelled' }
]

const money = (v: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP'
  }).format(Number(v || 0))

const dateTime = (v: string) =>
  v
    ? new Date(v + (v.endsWith('Z') ? '' : 'Z')).toLocaleString('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : '—'

async function load() {
  loading.value = true

  try {
    const result = await api<{ order: any }>(
      `/orders/${route.params.id}`
    )

    order.value = result.order
    error.value = ''
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not load order.'
  } finally {
    loading.value = false
  }
}

onMounted(load)


async function updateStatus() {
  if (!order.value) return

  error.value = ''
  success.value = ''
  statusBusy.value = true

  try {
    const result = await api<{ order: any }>(
      `/orders/${order.value.id}/status`,
      {
        method: 'PATCH',
        body: { status: order.value.status }
      }
    )

    order.value = result.order

    showToast('Order status updated successfully!')
    await navigateTo('/')
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not update status.'
    showToast(error.value, 'error')
    await load()
  } finally {
    statusBusy.value = false
  }
}


async function sendReadyEmail() {
  error.value = ''
  success.value = ''
  emailBusy.value = true

  try {
    const result = await api<{ message: string; order: any }>(
      `/orders/${order.value.id}/notify-ready`,
      { method: 'POST' }
    )

    order.value = result.order
    success.value = result.message
  } catch (err: any) {
    if (err?.data?.order) order.value = err.data.order
    error.value = err?.data?.error || 'Could not send the email notification.'
  } finally {
    emailBusy.value = false
  }
}

async function addPayment() {
  if (!order.value || order.value.balance <= 0) return

  error.value = ''
  success.value = ''
  paymentBusy.value = true

  try {
    const result = await api<{ order: any }>(
      `/orders/${order.value.id}/payments`,
      {
        method: 'POST',
        body: {
          amount: order.value.balance,
          method: payment.method,
          reference: payment.reference
        }
      }
    )

    order.value = result.order

    Object.assign(payment, {
      method: 'cash',
      reference: ''
    })

    success.value = 'Order marked as paid.'
  } catch (err: any) {
    error.value = err?.data?.error || 'Could not record payment.'
  } finally {
    paymentBusy.value = false
  }
}
</script>

<template>
  <div v-if="loading" class="muted">
    Loading order…
  </div>

  <template v-else-if="order">
    <div class="page-head">
      <div>
        <div class="eyebrow">Order details</div>
        <h1 class="page-title">{{ order.order_number }}</h1>
        <p class="page-description">
          Created {{ dateTime(order.created_at) }} ·
          {{ order.created_by_name || 'Staff' }}
        </p>
      </div>

      <div class="toolbar no-print">
        <NuxtLink to="/orders" class="button button-secondary">
          ← Orders
        </NuxtLink>

        <NuxtLink
          :to="`/receipt/${order.id}`"
          class="button button-primary"
        >
          Print receipt ↗
        </NuxtLink>
      </div>
    </div>

    <div v-if="error" class="alert alert-error">
      {{ error }}
    </div>

    <div v-if="success" class="alert alert-success">
      {{ success }}
    </div>

    <div class="detail-grid">
      <div>
        <!-- Laundry items -->
        <section class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Laundry items</h2>
            <span :class="`status status-${order.status}`">
              {{ order.status.replace('_', ' ') }}
            </span>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Quantity</th>
                  <th>Unit price</th>
                  <th>Amount</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="item in order.items" :key="item.id">
                  <td class="primary-cell">
                    {{ item.service_name }}
                  </td>
                  <td>{{ item.quantity }} {{ item.unit }}</td>
                  <td>{{ money(item.unit_price) }}</td>
                  <td class="amount">{{ money(item.line_total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="max-width:310px;margin:14px 0 0 auto">
            <div class="summary-row">
              <span class="muted">Subtotal</span>
              <strong>{{ money(order.subtotal) }}</strong>
            </div>

            <div class="summary-row">
              <span class="muted">Discount</span>
              <strong>−{{ money(order.discount) }}</strong>
            </div>

            <div class="summary-row">
              <strong>Total</strong>
              <span class="summary-total">
                {{ money(order.total) }}
              </span>
            </div>
          </div>
        </section>

        <!-- Payment history -->
        <section class="panel">
          <div class="panel-head">
            <h2 class="panel-title">Payment history</h2>
            <span :class="`status status-${order.payment_status}`">
              {{ order.payment_status }}
            </span>
          </div>

          <div class="summary-row">
            <span class="muted">Amount paid</span>
            <strong>{{ money(order.amount_paid) }}</strong>
          </div>

          <div class="summary-row">
            <span class="muted">Remaining balance</span>
            <strong>{{ money(order.balance) }}</strong>
          </div>

          <div
            v-if="order.payments.length"
            class="table-wrap"
            style="margin-top:12px"
          >
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Amount</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="p in order.payments" :key="p.id">
                  <td>{{ dateTime(p.created_at) }}</td>
                  <td style="text-transform:capitalize">
                    {{ p.method.replace('_', ' ') }}
                  </td>
                  <td>{{ p.reference || '—' }}</td>
                  <td class="amount">{{ money(p.amount) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <aside>
        <!-- Customer -->
        <section class="panel">
          <h2 class="panel-title" style="margin-bottom:15px">
            Customer
          </h2>

          <div class="primary-cell">
            {{ order.customer_name }}
          </div>

          <div class="muted" style="font-size:12px;margin-top:5px">
            {{ order.customer_phone || 'No phone number' }}
          </div>

          <div class="muted" style="font-size:12px">
            {{ order.customer_email || '' }}
          </div>

          <div class="summary-row" style="margin-top:12px">
            <span class="muted">Expected ready</span>
            <strong>
              {{ order.due_at ? order.due_at.slice(0, 10) : 'Not set' }}
            </strong>
          </div>

          <div
            v-if="order.notes"
            style="font-size:12px;background:#f6f8f7;padding:11px;border-radius:8px;margin-top:12px"
          >
            {{ order.notes }}
          </div>
        </section>

        <!-- Status -->
        <section class="panel no-print">
          <h2 class="panel-title" style="margin-bottom:15px">
            Update order status
          </h2>

          <form @submit.prevent="updateStatus">
            <div class="field">
              <label>Current status</label>
              <select v-model="order.status" class="select">
                <option
                  v-for="option in statusOptions"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
            </div>

            <button
              class="button button-primary"
              style="width:100%;margin-top:12px"
              :disabled="statusBusy"
            >
              {{ statusBusy ? 'Saving…' : 'Save status' }}
            </button>
          </form>
        </section>

        <!-- Email notification -->
        <section
          v-if="order.status === 'ready'"
          class="panel no-print"
        >
          <h2 class="panel-title" style="margin-bottom:8px">
            Customer notification
          </h2>

          <p class="muted" style="font-size:12px;margin-bottom:12px">
            Send an email to {{ order.customer_email || 'the customer' }}
            to let them know this order is ready.
          </p>

          <button
            class="button button-primary"
            style="width:100%"
            :disabled="emailBusy || !order.customer_email"
            @click="sendReadyEmail"
          >
            {{ emailBusy ? 'Sending…' : 'Send ready email' }}
          </button>

          <p
            v-if="order.notifications?.length"
            class="muted"
            style="font-size:11px;margin-top:12px"
          >
            Latest attempt: {{ order.notifications[0].status }} ·
            {{ dateTime(order.notifications[0].created_at) }}
          </p>
        </section>

        <!-- Payment -->
        <section class="panel no-print">
          <h2 class="panel-title" style="margin-bottom:15px">
            Payment
          </h2>

          <div class="summary-row">
            <span class="muted">Total order</span>
            <strong>{{ money(order.total) }}</strong>
          </div>

          <div class="summary-row">
            <span class="muted">Amount paid</span>
            <strong>{{ money(order.amount_paid) }}</strong>
          </div>

          <div class="summary-row">
            <span class="muted">Remaining balance</span>
            <strong>{{ money(order.balance) }}</strong>
          </div>

          <div v-if="order.balance <= 0" class="alert alert-success">
            This order is fully paid.
          </div>

          <form v-else @submit.prevent="addPayment">
            <div class="field">
              <label>Payment method</label>
              <select v-model="payment.method" class="select">
                <option value="cash">Cash</option>
                <option value="gcash">GCash</option>
              </select>
            </div>

            <div class="field" style="margin-top:12px">
              <label>Reference (optional)</label>
              <input
                v-model="payment.reference"
                class="input"
                placeholder="GCash reference number"
              >
            </div>

            <button
              class="button button-primary"
              style="width:100%;margin-top:14px"
              :disabled="paymentBusy"
            >
              {{ paymentBusy ? 'Processing…' : 'Mark as Paid' }}
            </button>
          </form>
        </section>
      </aside>
    </div>
  </template>

  <div v-else class="alert alert-error">
    {{ error || 'Order not found.' }}
  </div>
</template>
