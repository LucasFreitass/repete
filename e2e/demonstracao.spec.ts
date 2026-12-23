import { expect, type Page, test } from '@playwright/test'

const TERCA = new Date('2026-12-22T07:30:00-03:00')

const botao = (pagina: Page, nome: string | RegExp) => pagina.getByRole('button', { name: nome })
const link = (pagina: Page, nome: string | RegExp) => pagina.getByRole('link', { name: nome })
const titulo = (pagina: Page) => pagina.getByRole('heading', { level: 1 })

test('mostra dados fictícios, sem conta e sem backup', async ({ page }) => {
  const externos: string[] = []
  page.on('request', (pedido) => {
    if (new URL(pedido.url()).port === '4181') externos.push(pedido.url())
  })
  await page.clock.install({ time: TERCA })
  await page.goto('/')
  await link(page, 'Ver um exemplo').click()
  await expect(page.getByText('Demonstração com dados fictícios')).toBeVisible()
  await expect(titulo(page)).toHaveText('Ombros, braços e core')

  await link(page, 'Evolução').click()
  await expect(link(page, /Supino.*kg/).first()).toBeVisible()
  await expect(link(page, /Peso.*70,2 kg/)).toBeVisible()

  await link(page, 'Ajustes').click()
  await expect(page.getByRole('heading', { name: 'Seus dados' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Backup' })).toBeHidden()
  await expect(botao(page, 'Importar')).toBeHidden()
  await page.clock.runFor(10_000)
  expect(externos).toEqual([])
})

test('não encosta nos dados de quem já usa o app', async ({ page }) => {
  await page.clock.install({ time: TERCA })
  await page.goto('/')
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Começar treino').click()
  await page.getByLabel('kg', { exact: true }).fill('33')
  await page.getByLabel('kg', { exact: true }).press('Enter')
  await botao(page, 'Concluir série 1').click()
  await expect(botao(page, 'Série 1: 33 kg × 10. Editar')).toBeVisible()

  await page.goto('/?demo')
  await expect(botao(page, 'Continuar treino')).toBeHidden()
  await botao(page, 'Começar treino').click()
  await expect(page.getByText('Demonstração com dados fictícios')).toBeHidden()
  await botao(page, 'Concluir série 1').click()

  // Recarregar não perde o que a pessoa testou.
  await page.goto('/?demo')
  await page.reload()
  await expect(botao(page, 'Continuar treino')).toBeVisible()

  await link(page, 'Usar o app').click()
  await expect(page.getByText('Demonstração com dados fictícios')).toBeHidden()
  await botao(page, 'Continuar treino').click()
  await expect(botao(page, 'Série 1: 33 kg × 10. Editar')).toBeVisible()
  await page.goto('/#/historico')
  await expect(page.getByText('Peito e costas')).toBeHidden()
})

test('a demonstração abre sem internet', async ({ page, context }) => {
  await page.clock.install({ time: TERCA })
  await page.goto('/?demo')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(titulo(page)).toHaveText('Ombros, braços e core')
  await expect(page.getByText('Demonstração com dados fictícios')).toBeVisible()
})
