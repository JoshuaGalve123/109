export default defineNuxtConfig({
  ssr: false,
  // This client-only app does not use the Nuxt app manifest; Vite cannot resolve its virtual alias in dev.
  experimental: {
    appManifest: false
  },
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:4000/api'
    }
  },
  app: {
    head: {
      title: 'Laundry Desk',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }]
    }
  }
})
