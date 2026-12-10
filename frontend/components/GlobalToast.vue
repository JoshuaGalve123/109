
<script setup lang="ts">
const { toast } = useToast()
const visible = ref(false)
let timer: ReturnType<typeof setTimeout>

watch(
  () => toast.value.id,
  () => {
    if (!toast.value.message) return

    clearTimeout(timer)
    visible.value = true

    timer = setTimeout(() => {
      visible.value = false
    }, 3000)
  }
)

onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <Transition name="toast">
    <div
      v-if="visible"
      class="global-toast"
      :class="`toast-${toast.type}`"
    >
      {{ toast.message }}
    </div>
  </Transition>
</template>

<style scoped>
.global-toast {
  position: fixed;
  top: 85px;
  right: 24px;
  z-index: 9999;
  padding: 14px 20px;
  border-radius: 8px;
  color: white;
  font-size: 14px;
  box-shadow: 0 4px 15px rgba(0, 0, 0, 0.15);
}

.toast-success {
  background: #15803d;
}

.toast-error {
  background: #dc2626;
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.25s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
