import { expect, test } from '@playwright/test'

test.describe('Fase 1 · fundação', () => {
  test('landing page carrega com CTA funcional', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/KYVOR CLUB/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('assistente pessoal')
    await page.getByRole('link', { name: 'Ver planos' }).click()
    await expect(page).toHaveURL(/\/pricing$/)
  })

  test('manifest PWA válido e ícones acessíveis', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest')
    expect(res.ok()).toBeTruthy()
    const manifest = await res.json()
    expect(manifest.name).toBe('KYVOR CLUB')
    expect(manifest.display).toBe('standalone')
    for (const icon of manifest.icons as { src: string }[]) {
      expect((await request.get(icon.src)).ok(), icon.src).toBeTruthy()
    }
  })

  test('service worker é gerado no build', async ({ request }) => {
    expect((await request.get('/sw.js')).ok()).toBeTruthy()
  })

  test('rota protegida não abre sem backend configurado/sessão', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.getByText('Visão geral')).toHaveCount(0)
    await expect(page.getByText(/Configuração pendente|Entrar/).first()).toBeVisible()
  })

  test('página 404', async ({ page }) => {
    await page.goto('/nao-existe')
    await expect(page.getByText('Página não encontrada')).toBeVisible()
  })

  test('sem rolagem horizontal na landing', async ({ page }) => {
    await page.goto('/')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
