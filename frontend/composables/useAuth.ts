type User = { id: number; name: string; email: string; role: 'admin' | 'staff' }

export function useAuth() {
  const user = useState<User | null>('auth-user', () => null)
  const loaded = useState<boolean>('auth-loaded', () => false)
  const { api } = useApi()

  async function load() {
    try {
      const result = await api<{ user: User }>('/auth/me')
      user.value = result.user
    } catch {
      user.value = null
    } finally {
      loaded.value = true
    }
    return user.value
  }

  async function login(email: string, password: string) {
    const result = await api<{ user: User }>('/auth/login', { method: 'POST', body: { email, password } })
    user.value = result.user
    loaded.value = true
    return result.user
  }

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }) } finally {
      user.value = null
      await navigateTo('/login')
    }
  }

  return { user, loaded, load, login, logout }
}
