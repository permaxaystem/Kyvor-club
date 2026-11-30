import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mockBackend, signIn } from './support/mock-backend.ts'

/**
 * Fluxos do app autenticado contra um backend simulado (dados de teste).
 * Com E2E_SCREENSHOTS=1 salva capturas em docs/screenshots/<projeto>/.
 */
async function shot(page: Page, info: TestInfo, name: string) {
  if (!process.env.E2E_SCREENSHOTS) return
  await page.waitForTimeout(1600) // animações de entrada e dos gráficos
  await page.screenshot({ path: `docs/screenshots/${info.project.name.replace('app-', '')}/${name}.png`, fullPage: false })
}

async function noConsoleErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test.describe('app autenticado (backend simulado)', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('painel do dia mostra metas e registra água', async ({ page }, info) => {
    const errors = await noConsoleErrors(page)
    const be = await mockBackend(page)
    await page.goto('/dashboard')
    await expect(page.getByText(/Ana/).first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible()
    await shot(page, info, '01-painel')
    await page.getByRole('button', { name: /\+250 ml/i }).first().click()
    await expect.poll(() => be.writes.some((w) => w.table === 'hydration_logs' && w.method === 'POST')).toBe(true)
    expect(errors).toEqual([])
  })

  test('cardápio semanal com refeições do plano ativo', async ({ page }, info) => {
    await mockBackend(page)
    await page.goto('/nutrition/weekly')
    await expect(page.getByRole('heading', { name: 'Cardápio semanal' })).toBeVisible()
    await page.getByRole('button', { name: /^Almoço Almoço/ }).click()
    await expect(page.getByText('Peito de frango grelhado').first()).toBeVisible()
    await shot(page, info, '02-cardapio')
  })

  test('alimentação do dia e registro alimentar', async ({ page }, info) => {
    await mockBackend(page)
    await page.goto('/nutrition')
    await expect(page.getByText('Almoço').first()).toBeVisible()
    await shot(page, info, '03-alimentacao')
    await page.goto('/nutrition/food-log')
    await expect(page.getByRole('heading', { name: 'Registro alimentar' })).toBeVisible()
    await shot(page, info, '04-registro-alimentar')
  })

  test('treino com exercícios e vídeos', async ({ page }, info) => {
    await mockBackend(page)
    await page.goto('/workouts')
    await expect(page.getByText(/Treino A/).first()).toBeVisible()
    await shot(page, info, '05-treinos')
  })

  test('hidratação mostra progresso da meta', async ({ page }, info) => {
    await mockBackend(page)
    await page.goto('/hydration')
    await expect(page.getByRole('heading', { name: 'Hidratação' })).toBeVisible()
    await expect(page.getByText('1,35 L de 2,85 L')).toBeVisible() // 300+250+500+300 ml
    await shot(page, info, '06-hidratacao')
  })

  test('rotina marca tarefa como feita', async ({ page }, info) => {
    const be = await mockBackend(page)
    await page.goto('/routine')
    await expect(page.getByText('Caminhar 20 minutos')).toBeVisible()
    await shot(page, info, '07-rotina')
    await page.getByText('Caminhar 20 minutos').click()
    await expect.poll(() => be.writes.some((w) => w.table === 'daily_task_logs')).toBe(true)
  })

  test('evolução com gráfico de peso', async ({ page }, info) => {
    await mockBackend(page)
    await page.goto('/evolution')
    await expect(page.getByText(/81,4/).first()).toBeVisible()
    await shot(page, info, '08-evolucao')
  })

  test('assistente responde pela Edge Function', async ({ page }, info) => {
    const be = await mockBackend(page, {
      functions: {
        'claude-assistant': () => ({
          conversation_id: '00000000-0000-4000-8000-00000000c0a1',
          message: { id: 'm-e2e', conversation_id: '00000000-0000-4000-8000-00000000c0a1', role: 'assistant', content: 'Boa pergunta! Para hoje, sua meta é 2.850 ml de água. Você já bebeu 1.350 ml.', proposed_action: null, action_status: null, created_at: new Date().toISOString()},
        }),
      },
    })
    await page.goto('/assistant')
    await expect(page.getByRole('heading', { name: 'Assistente KYVOR' })).toBeVisible()
    const box = page.getByRole('textbox').last()
    await box.fill('Quanto de água falta hoje?')
    await box.press('Enter')
    await expect(page.getByText(/Você já bebeu 1\.350 ml/)).toBeVisible()
    expect(be.calls.find((c) => c.fn === 'claude-assistant')?.body).toMatchObject({ action: 'send', message: 'Quanto de água falta hoje?' })
    await shot(page, info, '09-assistente')
  })

  test('assinatura ativa e histórico de pagamentos', async ({ page }, info) => {
    await mockBackend(page)
    await page.goto('/subscription')
    await expect(page.getByRole('heading', { name: 'Assinatura' })).toBeVisible()
    await expect(page.getByText('KYVOR Mensal').first()).toBeVisible()
    await shot(page, info, '10-assinatura')
  })

  test('administrador vê métricas do negócio', async ({ page }, info) => {
    await mockBackend(page, { role: 'admin' })
    await page.goto('/admin')
    await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible()
    await expect(page.getByText('1.284').first()).toBeVisible()
    await shot(page, info, '11-admin')
  })

  test('membro comum não acessa o painel admin', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/admin')
    await expect(page).not.toHaveURL(/\/admin$/)
  })
})

test('página de planos pública', async ({ page }, info) => {
  await mockBackend(page)
  await page.goto('/pricing')
  await expect(page.getByText('KYVOR Mensal').first()).toBeVisible()
  await shot(page, info, '00-planos')
})
