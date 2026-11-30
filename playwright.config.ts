import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const chromeChannel = process.env.PW_CHROME_CHANNEL // ex.: "chrome" para usar o Chrome instalado

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...(chromeChannel ? { channel: chromeChannel } : {}) } },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...(chromeChannel ? { channel: chromeChannel } : {}) } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
