import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
/** Build separado, apontado para o projeto fictício `kyvor-e2e` (só existe nos testes, via page.route). */
const E2E_PORT = 4174
const chromeChannel = process.env.PW_CHROME_CHANNEL // ex.: "chrome" para usar o Chrome instalado
const channel = chromeChannel ? { channel: chromeChannel } : {}
const APP_SPECS = /app-.*\.spec\.ts/

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    trace: 'on-first-retry',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  projects: [
    // Sem backend configurado: telas públicas, guards e aviso de configuração.
    { name: 'desktop', testIgnore: APP_SPECS, use: { ...devices['Desktop Chrome'], ...channel, baseURL: `http://localhost:${PORT}` } },
    { name: 'mobile', testIgnore: APP_SPECS, use: { ...devices['Pixel 7'], ...channel, baseURL: `http://localhost:${PORT}` } },
    // Fluxos do app autenticado com backend simulado (tests/e2e/support).
    { name: 'app-desktop', testMatch: APP_SPECS, use: { ...devices['Desktop Chrome'], ...channel, baseURL: `http://localhost:${E2E_PORT}`, serviceWorkers: 'block' } },
    { name: 'app-mobile', testMatch: APP_SPECS, use: { ...devices['Pixel 7'], ...channel, baseURL: `http://localhost:${E2E_PORT}`, serviceWorkers: 'block' } },
  ],
  webServer: [
    {
      command: `npm run build && npx vite preview --port ${PORT} --strictPort --bypass-lock`,
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${E2E_PORT} --strictPort --bypass-lock`,
      port: E2E_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        VITE_SUPABASE_URL: 'https://kyvor-e2e.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'e2e-anon-key-only-for-playwright',
        VITE_APP_URL: `http://localhost:${E2E_PORT}`,
      },
    },
  ],
})
