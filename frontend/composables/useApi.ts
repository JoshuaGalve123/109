export function useApi() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string

  async function api<T = any>(path: string, options: Record<string, any> = {}): Promise<T> {
    return await $fetch<T>(`${apiBase}${path}`, {
      credentials: 'include',
      ...options
    })
  }

  return { api }
}
