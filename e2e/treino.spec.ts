import { expect, type Page, test } from '@playwright/test'

const TERCA = new Date('2026-12-22T07:30:00-03:00')
const QUARTA = new Date('2026-12-23T07:30:00-03:00')
const QUINTA = new Date('2026-12-24T07:30:00-03:00')
const TERCA_SEGUINTE = new Date('2026-12-29T07:30:00-03:00')

const botao = (pagina: Page, nome: string | RegExp) => pagina.getByRole('button', { name: nome })

async function abrir(pagina: Page, data = TERCA) {
  await pagina.clock.install({ time: data })
  await pagina.goto('/')
}

/** Conclui a série e pula o descanso, esperando a proteção contra toque duplo. */
async function concluir(pagina: Page, serie: number) {
  await botao(pagina, `Concluir série ${serie}`).click()
  await pagina.clock.runFor(600)
  await botao(pagina, /^Descanso/).click()
  await pagina.clock.runFor(600)
}

async function preencherCarga(pagina: Page, carga: string) {
  await pagina.getByLabel('kg', { exact: true }).fill(carga)
  await pagina.getByLabel('kg', { exact: true }).press('Enter')
}

test('registra o treino sem internet e guarda tudo ao fechar', async ({ page, context }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ombros, braços e core')

  await botao(page, 'Começar treino').click()
  const figura = page.getByRole('img', { name: /Demonstração/ })
  await expect
    .poll(() => figura.evaluate((imagem: HTMLImageElement) => imagem.naturalWidth))
    .toBeGreaterThan(0)
  await preencherCarga(page, '27,5')
  await concluir(page, 1)
  await concluir(page, 2)
  await page.close()

  const reaberta = await context.newPage()
  await abrir(reaberta)
  await botao(reaberta, 'Continuar treino').click()
  await expect(botao(reaberta, 'Série 2: 27,5 kg × 10. Editar')).toBeVisible()
  await concluir(reaberta, 3)
  await expect(reaberta.getByRole('heading', { level: 1 })).toHaveText(
    'Elevação lateral com halteres',
  )

  await botao(reaberta, '2 de 7').click()
  await botao(reaberta, 'Finalizar agora').click()
  await expect(reaberta.getByRole('heading', { level: 1 })).toHaveText('Treino feito')
  await reaberta.getByRole('link', { name: 'Voltar ao início' }).click()
  await reaberta.getByRole('link', { name: 'Evolução' }).click()
  await reaberta.getByRole('link', { name: /Ombros/ }).click()
  await expect(botao(reaberta, /27,5 kg × 10/)).toHaveCount(3)
  await reaberta.close()

  // Na semana seguinte, a carga já vem preenchida.
  const depois = await context.newPage()
  await abrir(depois, TERCA_SEGUINTE)
  await botao(depois, 'Começar treino').click()
  await expect(depois.getByLabel('kg', { exact: true })).toHaveValue('27,5')
})

test('troca de academia muda só o necessário e volta ao plano', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await expect(botao(page, /^Desenvolvimento na máquina/)).toBeVisible()

  await botao(page, 'Academia principal').click()
  await botao(page, 'Praia').click()
  await expect(botao(page, /^Desenvolvimento com halteres/)).toBeVisible()
  await expect(botao(page, /^Rosca alternada/)).toBeVisible()
  await page.getByRole('link', { name: 'Revisar' }).click()
  await expect(page.getByText('Sugestão do app')).toHaveCount(2)

  await page.getByRole('link', { name: 'Hoje' }).click()
  await botao(page, 'Praia').click()
  await botao(page, 'Academia principal').click()
  await expect(botao(page, /^Desenvolvimento na máquina/)).toBeVisible()
})

test('leva os dados para outro aparelho por arquivo', async ({ page, browser }) => {
  // Sem a folha de compartilhar, o app baixa o arquivo.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined })
  })
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Começar treino').click()
  await preencherCarga(page, '30')
  await concluir(page, 1)
  await botao(page, '1 de 7').click()
  await botao(page, 'Finalizar agora').click()
  await page.getByRole('link', { name: 'Voltar ao início' }).click()
  await page.getByRole('link', { name: 'Ajustes' }).click()
  const espera = page.waitForEvent('download')
  await botao(page, 'Exportar').click()
  const arquivo = await (await espera).path()

  const outro = await (await browser.newContext()).newPage()
  await outro.goto('http://localhost:4180/')
  await outro.getByTestId('importar').setInputFiles(arquivo)
  await outro.getByRole('link', { name: 'Evolução' }).click()
  await outro.getByRole('link', { name: /Ombros/ }).click()
  await expect(botao(outro, /30 kg × 10/)).toBeVisible()
})

test('edita o plano e avisa quando o exercício exige da lombar', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByRole('checkbox', { name: /Cuidar da lombar/ }).check()

  await page.getByRole('link', { name: 'Semana' }).click()
  await page.getByRole('link', { name: /Pernas/ }).click()
  await botao(page, 'Editar treino').click()
  for (let i = 0; i < 4; i++)
    await botao(page, 'Subir Levantamento terra romeno com halteres').click()
  await botao(page, 'Salvar treino').click()
  await expect(page.getByRole('listitem').first()).toContainText('Levantamento terra romeno')

  await botao(page, 'Começar este treino').click()
  await botao(page, /^Fazer /).click()
  await expect(page.getByRole('heading', { level: 1 })).not.toContainText('terra romeno')
})

test('troca o exercício no plano e escolhe se conta por lado', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await page.getByRole('link', { name: 'Semana' }).click()
  await page.getByRole('link', { name: /Costas e peito/ }).click()
  const pallof = page.getByRole('listitem').filter({ hasText: 'Pallof press' })

  await botao(page, 'Editar treino').click()
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Dead bug' })
    .getByRole('button', { name: 'Trocar' })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Pallof press/ })
    .click()
  await expect(pallof.getByRole('checkbox', { name: /Por lado/ })).toBeChecked()
  await botao(page, 'Salvar treino').click()
  await expect(pallof).toContainText('por lado')

  await botao(page, 'Editar treino').click()
  await pallof.getByRole('checkbox', { name: /Por lado/ }).uncheck()
  await botao(page, 'Salvar treino').click()
  await expect(pallof).toBeVisible()
  await expect(pallof).not.toContainText('por lado')
})

test('sugere subir a carga e respeita o que foi digitado', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Começar treino').click()
  for (const serie of [1, 2, 3]) {
    await page.getByLabel('kg', { exact: true }).fill('40')
    await page.getByLabel('reps', { exact: true }).fill('12')
    await concluir(page, serie)
  }
  await botao(page, '2 de 7').click()
  await botao(page, 'Finalizar agora').click()
  await expect(page.getByText('1.440')).toBeVisible()

  await page.clock.setSystemTime(TERCA_SEGUINTE)
  await page.goto('/')
  await page.reload()
  await botao(page, 'Começar treino').click()
  await botao(page, 'Usar 45 kg').click()
  await expect(page.getByLabel('kg', { exact: true })).toHaveValue('45')
  await expect(page.getByLabel('reps', { exact: true })).toHaveValue('10')
})

test('confirma um aparelho sem sair do treino', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Academia principal').click()
  await botao(page, 'Praia').click()
  await botao(page, 'Começar treino').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Desenvolvimento com halteres')

  await botao(page, 'Trocar').click()
  await botao(page, /Do seu plano. Precisa de máquina de ombro/).click()
  await expect(page.getByRole('heading', { name: 'Praia tem máquina de ombro?' })).toBeVisible()
  await botao(page, /^Tem$/).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Desenvolvimento na máquina')

  await botao(page, 'Sair').click()
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByRole('link', { name: /trocas/i }).click()
  await expect(page.getByText('Sugestão do app')).toHaveCount(1)
})

test('corrige no histórico o exercício que foi feito', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Academia principal').click()
  await botao(page, 'Praia').click()
  await botao(page, 'Começar treino').click()
  await preencherCarga(page, '40')
  await concluir(page, 1)
  await botao(page, '1 de 7').click()
  await botao(page, 'Finalizar agora').click()
  await page.getByRole('link', { name: 'Voltar ao início' }).click()
  await page.getByRole('link', { name: 'Evolução' }).click()
  await page.getByRole('link', { name: /Ombros/ }).click()

  await botao(page, 'Corrigir Desenvolvimento com halteres').click()
  await botao(page, /Do seu plano/).click()
  await botao(page, /^Tem$/).click()
  await expect(page.getByRole('heading', { name: 'Desenvolvimento na máquina' })).toBeVisible()
  await expect(botao(page, /40 kg × 10/)).toBeVisible()
})

test('avisa na tela quando o descanso acaba', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Começar treino').click()
  await botao(page, 'Concluir série 1').click()
  await expect(botao(page, /^Descanso/)).toBeVisible()
  await expect(page.getByText('Descanso acabou')).toHaveCount(0)
  await page.clock.runFor(90_000)

  // Um toque fecha o aviso, sem concluir a série que está atrás dele.
  await botao(page, 'Descanso acabou').click()
  await expect(botao(page, 'Descanso acabou')).toHaveCount(0)
  await expect(botao(page, 'Concluir série 2')).toBeVisible()

  // Sem toque, ele some sozinho.
  await botao(page, 'Concluir série 2').click()
  await expect(botao(page, /^Descanso \d/)).toBeVisible()
  await page.clock.runFor(90_000)
  await expect(botao(page, 'Descanso acabou')).toBeVisible()
  await expect(botao(page, 'Descanso acabou')).toHaveCount(0)
  await expect(botao(page, 'Concluir série 3')).toBeVisible()
})

test('a anilha escolhe outro treino sem mudar os dias', async ({ page }) => {
  const titulo = page.getByRole('heading', { level: 1 })
  await abrir(page, QUARTA)
  await botao(page, 'Começar com o treino pronto').click()
  await expect(titulo).toHaveText('Pernas')

  // Tocar de novo na mesma anilha volta ao treino do dia.
  await botao(page, /^terça/).click()
  await expect(titulo).toHaveText('Ombros, braços e core')
  await expect(page.getByText('Ficou faltando terça.')).toBeVisible()
  await botao(page, /^terça/).click()
  await expect(titulo).toHaveText('Pernas')

  await botao(page, /^terça/).click()
  await botao(page, 'Repor treino').click()
  await preencherCarga(page, '30')
  await concluir(page, 1)
  await botao(page, '1 de 7').click()
  await botao(page, 'Finalizar agora').click()
  await page.getByRole('link', { name: 'Voltar ao início' }).click()
  await expect(titulo).toHaveText('Pernas')
  await expect(page.getByText('Hoje você já fez ombros, braços e core.')).toBeVisible()
  await expect(botao(page, /^terça.*concluído/)).toBeVisible()

  // Uma escolha esquecida na tela não passa para o dia seguinte.
  await botao(page, /^sexta/).click()
  await expect(botao(page, 'Adiantar treino')).toBeVisible()
  await page.clock.setSystemTime(QUINTA)
  await page.clock.runFor(61_000)
  await expect(titulo).toHaveText('Costas e peito')
  await expect(botao(page, 'Começar treino')).toBeVisible()
})

test('mostra em que dia o treino foi adiantado', async ({ page }) => {
  await abrir(page, QUARTA)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, /^quinta/).click()
  await botao(page, 'Adiantar treino').click()
  await preencherCarga(page, '30')
  await concluir(page, 1)
  await botao(page, /^1 de/).click()
  await botao(page, 'Finalizar agora').click()
  await page.getByRole('link', { name: 'Voltar ao início' }).click()

  await page.clock.setSystemTime(QUINTA)
  await page.clock.runFor(61_000)
  await expect(page.getByText('Feito na quarta.')).toBeVisible()
  await expect(botao(page, 'Começar treino')).toHaveCount(0)
})

test('corrige o exercício pela tela dele', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Academia principal').click()
  await botao(page, 'Praia').click()
  await botao(page, 'Começar treino').click()
  await preencherCarga(page, '40')
  await concluir(page, 1)
  await botao(page, '1 de 7').click()
  await botao(page, 'Finalizar agora').click()
  await page.getByRole('link', { name: 'Voltar ao início' }).click()
  await page.getByRole('link', { name: 'Evolução' }).click()
  await expect(page.getByText('O gráfico aparece a partir da segunda semana.')).toBeVisible()

  await page.getByRole('link', { name: /Desenvolvimento com halteres/ }).click()
  await botao(page, /^Corrigir/).click()
  await botao(page, /Do seu plano/).click()
  await botao(page, /^Tem$/).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Desenvolvimento na máquina')
  await expect(page.getByRole('listitem').getByText('40 kg × 10')).toBeVisible()
})

test('explica como anotar a carga e conta os dois halteres no total', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Começar com o treino pronto').click()
  await botao(page, 'Começar treino').click()
  await expect(page.getByText('Se usar anilhas, some os dois lados.')).toBeVisible()

  await botao(page, '1 de 7').click()
  await botao(page, /Elevação lateral/).click()
  await expect(page.getByText('Anote o peso de um halter só.')).toBeVisible()
  await preencherCarga(page, '5')
  await botao(page, 'Concluir série 1').click()

  await botao(page, '2 de 7').click()
  await botao(page, 'Finalizar agora').click()
  // 5 kg em cada mão, 12 repetições.
  await expect(page.locator('.numeros')).toContainText('kg no total120')
})
