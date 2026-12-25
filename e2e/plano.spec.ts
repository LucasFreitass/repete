import { expect, type Page, test } from '@playwright/test'
import { botao, comecar } from './apoio'

const QUARTA = new Date('2026-12-23T07:30:00-03:00')

const titulo = (pagina: Page) => pagina.getByRole('heading', { level: 1 })
const linha = (pagina: Page, nome: string) => pagina.getByRole('listitem').filter({ hasText: nome })

/** Área de transferência só da página, para não mexer na do computador. */
async function abrir(pagina: Page, { podeCopiar = true } = {}) {
  await pagina.addInitScript((pode) => {
    let texto = ''
    const negar = () => Promise.reject(new DOMException('Negado', 'NotAllowedError'))
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (novo: string) => {
          if (!pode) return negar()
          texto = novo
        },
        readText: async () => (pode ? texto : negar()),
      },
    })
  }, podeCopiar)
  await pagina.clock.install({ time: QUARTA })
  await pagina.goto('/')
}

const copiado = (pagina: Page) => pagina.evaluate(() => navigator.clipboard.readText())

const exercicio = (codigo: string, series = 3) => ({
  codigo,
  series,
  min: 10,
  max: 12,
  descanso: 60,
})
const primeira = {
  resumo: 'Dois dias, com mais costas.',
  treinos: [
    {
      nome: 'Costas',
      dia: 1,
      exercicios: [exercicio('puxada-frontal'), exercicio('remada-baixa')],
    },
    {
      nome: 'Pernas',
      dia: 3,
      exercicios: [exercicio('leg-press'), exercicio('agachamento-livre')],
    },
  ],
}
const segunda = {
  resumo: 'Tirei o leg press.',
  treinos: [
    primeira.treinos[0],
    { nome: 'Pernas', dia: 3, exercicios: [exercicio('agachamento-goblet')] },
  ],
}
const responder = (dados: object) => `Pronto!\n\`\`\`json\n${JSON.stringify(dados)}\n\`\`\``

async function trazer(pagina: Page, dados: object) {
  await pagina.evaluate((texto) => navigator.clipboard.writeText(texto), responder(dados))
  await botao(pagina, 'Colar resposta').click()
}

test('começa com o ABC e troca os dias de lugar', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Continuar').click()
  await page.getByLabel('Dia de Pernas').selectOption('quarta')
  await expect(page.getByLabel('Dia de Costas e bíceps')).toHaveValue('5')
  await botao(page, 'Continuar').click()
  await botao(page, 'Ver meus treinos').click()
  await expect(titulo(page)).toContainText('Pernas')
  await page.reload()
  await expect(titulo(page)).toContainText('Pernas')
})

test('repete o ABC na semana e adapta para halteres e banco', async ({ page }) => {
  await abrir(page)
  await botao(page, 'Continuar').click()
  await page.getByRole('checkbox', { name: /^Repetir na semana/ }).check()
  await botao(page, 'Continuar').click()
  await expect(page.getByRole('status')).toBeHidden()
  await botao(page, 'Só halteres e banco').click()
  await expect(page.getByRole('status')).toContainText('de fora')
  await botao(page, 'Ver meus treinos').click()

  await page.getByRole('link', { name: 'Semana' }).click()
  await expect(page.getByRole('link', { name: /Pernas/ })).toHaveCount(2)
  await expect(linha(page, 'domingo')).toContainText('Descanso')
})

test('começa do zero e já abre o treino criado para escolher os exercícios', async ({ page }) => {
  await abrir(page)
  await page.getByText('Do zero', { exact: true }).click()
  await botao(page, 'Continuar').click()
  await botao(page, 'Continuar').click()
  await botao(page, 'Novo treino').click()
  await expect(botao(page, 'Adicionar exercício')).toBeVisible()
  // A tela não pode voltar sozinha para a lista.
  await page.clock.runFor(2_000)
  await expect(botao(page, 'Adicionar exercício')).toBeVisible()
})

test('um endereço de treino que não existe volta para a semana', async ({ page }) => {
  await abrir(page)
  await comecar(page)
  await page.goto('/#/semana/nao-existe')
  await page.clock.runFor(2_000)
  await expect(titulo(page)).toHaveText('Semana')
})

test('monta com IA, ajusta, usa e volta ao plano anterior', async ({ page }) => {
  await abrir(page)
  await comecar(page)
  await page.getByRole('link', { name: 'Semana' }).click()
  await page.getByRole('link', { name: 'Montar plano com IA' }).click()
  await page.getByLabel('Algo para priorizar ou evitar?').fill('Quero mais costas')
  await botao(page, 'Copiar pedido').click()
  await expect(page.getByText('Pedido copiado')).toBeVisible()
  expect(await copiado(page)).toContain('Priorizar ou evitar: Quero mais costas')

  // Colar o próprio pedido é o engano mais fácil de cometer.
  await botao(page, 'Colar resposta').click()
  await expect(page.getByRole('alert')).toContainText('Este é o pedido')

  // O iPhone pode fechar o app enquanto a pessoa está na conversa com a IA.
  await page.reload()
  await trazer(page, primeira)
  await expect(page.getByText('Dois dias, com mais costas.')).toBeVisible()
  await expect(page.getByText('Ficou de fora')).toContainText('agachamento-livre')

  await botao(page, 'Pedir um ajuste').click()
  await page.getByRole('textbox', { name: 'O que você quer mudar?' }).fill('Tira o leg press')
  await botao(page, 'Copiar pedido').click()
  expect(await copiado(page)).toContain('O que eu quero mudar: Tira o leg press')
  await trazer(page, segunda)
  await expect(linha(page, 'Leg press 45°')).toContainText('Sai')
  await expect(linha(page, 'Agachamento goblet').filter({ hasText: 'Entra' })).toBeVisible()
  await expect(page.getByText('Sem mudança: segunda.')).toBeVisible()

  await botao(page, 'Voltar à proposta anterior').click()
  await expect(page.getByText('Dois dias, com mais costas.')).toBeVisible()
  await botao(page, 'Usar este plano').click()
  await expect(titulo(page)).toHaveText('Semana')
  await expect(linha(page, 'quarta')).toContainText('Pernas')
  await expect(linha(page, 'quinta')).toContainText('Descanso')
  await expect(page.getByRole('link', { name: /^Mobilidade da noite/ })).toBeVisible()

  await botao(page, 'Voltar ao plano anterior').click()
  await botao(page, 'Usar este plano').click()
  await expect(linha(page, 'quinta')).toContainText('Costas e peito')

  // A conversa terminou: a próxima começa pelas perguntas.
  await page.getByRole('link', { name: 'Montar plano com IA' }).click()
  await expect(botao(page, 'Copiar pedido')).toBeVisible()
})

test('dá para copiar e colar à mão quando o celular não deixa', async ({ page }) => {
  await abrir(page, { podeCopiar: false })
  await page.getByText('Montar com IA', { exact: true }).click()
  await botao(page, 'Continuar').click()
  await botao(page, 'Continuar').click()
  await botao(page, 'Copiar pedido').click()
  await expect(page.getByLabel('Pedido')).toHaveValue(/leg-press \| Leg press 45°/)
  await botao(page, 'Colar resposta').click()
  await page.getByLabel('Resposta da IA').fill('Não entendi.')
  await botao(page, 'Ler resposta').click()
  await expect(page.getByRole('alert')).toContainText('Não achei um plano')
  await page.getByLabel('Resposta da IA').fill(responder(primeira))
  await botao(page, 'Ler resposta').click()
  await botao(page, 'Usar este plano').click()
  await expect(linha(page, 'segunda')).toContainText('Costas')
  await expect(botao(page, 'Voltar ao plano anterior')).toBeHidden()
})
