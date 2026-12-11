export function useApi() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string

  async function api<T = any>(path: string, options: Record<string, any> = {}): Promise<T> {
    return await $fetch<T>(`${apiBase}${path}`, {
      credentials: 'include',
      ...options
    })
  }

  async function apiWithCsrf<T = any>(path: string, options: Record<string, any> = {}): Promise<T> {
    const { csrfToken } = await api<{ csrfToken: string }>('/auth/csrf')
    const headers = new Headers(options.headers as HeadersInit | undefined)
    headers.set('X-CSRF-Token', csrfToken)
    return await api<T>(path, { ...options, headers })
  }

  return { api, apiWithCsrf }
}
