

type ToastType = 'success' | 'error'

export function useToast() {
  const toast = useState('app-toast', () => ({
    message: '',
    type: 'success' as ToastType,
    id: 0
  }))

  function showToast(message: string, type: ToastType = 'success') {
    toast.value = {
      message,
      type,
      id: toast.value.id + 1
    }
  }

  return { toast, showToast }
}
