import { type Browser, expect, type Page, test } from '@playwright/test'

const TERCA = new Date('2026-12-22T07:30:00-03:00')
const TERCA_SEGUINTE = new Date('2026-12-29T07:30:00-03:00')
const SENHA = 'senha-de-teste'

const botao = (pagina: Page, nome: string | RegExp) => pagina.getByRole('button', { name: nome })
const aba = (pagina: Page, nome: string) => pagina.getByRole('link', { name: nome, exact: true })

async function novoAparelho(browser: Browser, data = TERCA): Promise<Page> {
  const pagina = await (await browser.newContext()).newPage()
  await pagina.clock.install({ time: data })
  await pagina.goto('http://localhost:4180/')
  return pagina
}

async function treinar(pagina: Page, carga: string) {
  await aba(pagina, 'Hoje').click()
  await botao(pagina, 'Começar treino').click()
  await pagina.getByLabel('kg', { exact: true }).fill(carga)
  await pagina.getByLabel('kg', { exact: true }).press('Enter')
  await botao(pagina, 'Concluir série 1').click()
  await botao(pagina, '1 de 7').click()
  await botao(pagina, 'Finalizar agora').click()
  await pagina.getByRole('link', { name: 'Voltar ao início' }).click()
}

async function registrarPeso(pagina: Page, peso: string) {
  await aba(pagina, 'Evolução').click()
  await botao(pagina, 'Registrar peso e medidas').click()
  await pagina.getByLabel('Peso, em kg').fill(peso)
  await botao(pagina, 'Salvar').click()
  await expect(botao(pagina, 'Salvar')).toBeHidden()
}

async function entrar(pagina: Page, email: string, senha = SENHA) {
  await pagina.getByLabel('E-mail').fill(email)
  await pagina.getByLabel('Senha').fill(senha)
  await botao(pagina, 'Entrar').click()
}

test('o backup envia sozinho e devolve tudo em outro aparelho', async ({ browser }, info) => {
  const email = `backup-${info.project.name}-${info.retry}@exemplo.com`
  const antigo = await novoAparelho(browser)
  await botao(antigo, 'Começar com o treino pronto').click()
  await treinar(antigo, '30')

  await aba(antigo, 'Ajustes').click()
  await botao(antigo, 'Ligar backup').click()
  await entrar(antigo, email, 'errada')
  await expect(antigo.getByRole('alert')).toHaveText('E-mail ou senha não conferem.')
  await entrar(antigo, email)
  await expect(antigo.getByText('Em dia. Último envio')).toBeVisible()

  // O peso registrado depois segue sem nenhum toque a mais.
  const envio = antigo.waitForResponse('**/rpc/enviar')
  await registrarPeso(antigo, '82,4')
  await antigo.clock.runFor(5_000)
  expect((await envio).ok()).toBe(true)

  const novo = await novoAparelho(browser)
  await botao(novo, 'Trazer do backup').click()
  await entrar(novo, email)
  await aba(novo, 'Evolução').click()
  await expect(novo.getByRole('link', { name: /Peso.*82,4 kg/ })).toBeVisible()
  await expect(novo.getByRole('link', { name: /Desenvolvimento na máquina.*30 kg/ })).toBeVisible()

  // O aparelho antigo percebe a troca e para de enviar.
  await registrarPeso(antigo, '90')
  await antigo.clock.runFor(5_000)
  await aba(antigo, 'Ajustes').click()
  await expect(antigo.getByText('Outro aparelho assumiu o backup')).toBeVisible()
})

test('pergunta qual histórico usar quando os dois lados têm treinos', async ({ browser }, info) => {
  const email = `conflito-${info.project.name}-${info.retry}@exemplo.com`
  const primeiro = await novoAparelho(browser)
  await botao(primeiro, 'Começar com o treino pronto').click()
  await treinar(primeiro, '30')
  await aba(primeiro, 'Ajustes').click()
  await botao(primeiro, 'Ligar backup').click()
  await entrar(primeiro, email)
  await expect(primeiro.getByText('Em dia. Último envio')).toBeVisible()

  const segundo = await novoAparelho(browser)
  await botao(segundo, 'Começar com o treino pronto').click()
  await aba(segundo, 'Ajustes').click()
  await botao(segundo, 'Ligar backup').click()
  await entrar(segundo, email)
  await expect(segundo.getByText('Qual histórico usar?')).toBeVisible()
  await botao(segundo, 'Trazer o do backup').click()
  await expect(segundo.getByText('Em dia. Último envio')).toBeVisible()
  await aba(segundo, 'Evolução').click()
  await expect(
    segundo.getByRole('link', { name: /Desenvolvimento na máquina.*30 kg/ }),
  ).toBeVisible()
})

test('mostra a carga subindo de uma semana para a outra', async ({ page }) => {
  await page.clock.install({ time: TERCA })
  await page.goto('/')
  await botao(page, 'Começar com o treino pronto').click()
  await treinar(page, '30')
  await page.clock.setSystemTime(TERCA_SEGUINTE)
  await page.reload()
  await treinar(page, '35')

  await aba(page, 'Evolução').click()
  await page.getByRole('link', { name: /Desenvolvimento na máquina.*35 kg.*\+5 kg/ }).click()
  const grafico = page.getByRole('slider', { name: 'Maior carga por treino' })
  await expect(grafico).toHaveAttribute('aria-valuetext', /^35 kg/)
  await grafico.press('ArrowLeft')
  await expect(grafico).toHaveAttribute('aria-valuetext', /^30 kg/)
  await expect(botao(page, /30 kg × 10/).first()).toBeVisible()
})

test('corrige um registro de peso e apaga o dia vazio', async ({ page }) => {
  await page.clock.install({ time: TERCA })
  await page.goto('/')
  await botao(page, 'Começar com o treino pronto').click()
  await aba(page, 'Evolução').click()
  await botao(page, 'Registrar peso e medidas').click()
  await page.getByLabel('Peso, em kg').fill('824')
  await expect(page.getByRole('alert')).toHaveText('Confira peso.')
  await expect(botao(page, 'Salvar')).toBeDisabled()
  await page.getByLabel('Peso, em kg').fill('82,4')
  await botao(page, 'Salvar').click()

  await page.getByRole('link', { name: /Peso.*82,4 kg/ }).click()
  await botao(page, /22 de dez/).click()
  await page.getByLabel('Peso, em kg').fill('')
  await botao(page, 'Apagar este dia').click()
  await expect(page.getByText('Registre seu peso e suas medidas')).toBeVisible()
})

test('compara duas fotos sem enviar nada', async ({ page }) => {
  await page.clock.install({ time: TERCA })
  await page.goto('/')
  await botao(page, 'Começar com o treino pronto').click()
  const externos: string[] = []
  page.on('request', (pedido) => {
    if (!/^(http:\/\/localhost:4180|blob:|data:)/.test(pedido.url())) externos.push(pedido.url())
  })
  await page.goto('/#/evolucao/fotos')
  for (const arquivo of ['public/icone-512.png', 'public/icone-192.png']) {
    await page.getByTestId('foto').setInputFiles(arquivo)
    await expect(botao(page, 'Adicionar foto')).toBeEnabled()
  }
  const antes = page.getByRole('combobox', { name: 'Antes' })
  await expect(antes).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Depois' })).toBeVisible()
  const imagem = page.getByRole('img', { name: /Foto de/ }).first()
  await expect
    .poll(() => imagem.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)

  await botao(page, /Foto de/)
    .first()
    .click()
  await botao(page, 'Apagar foto').click()
  await botao(page, 'Apagar sem volta').click()
  await expect(antes).toBeHidden()
  expect(externos).toEqual([])
})
