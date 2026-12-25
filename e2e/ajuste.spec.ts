import { expect, type Page, test } from '@playwright/test'

const QUARTA = new Date('2026-12-23T07:30:00-03:00')

const botao = (pagina: Page, nome: string | RegExp) => pagina.getByRole('button', { name: nome })
const titulo = (pagina: Page) => pagina.getByRole('heading', { level: 1 })
const linha = (pagina: Page, nome: string) => pagina.getByRole('listitem').filter({ hasText: nome })

async function entrarNaConta(pagina: Page, email: string) {
  await pagina.clock.install({ time: QUARTA })
  await pagina.goto('/')
  await botao(pagina, 'Começar com o treino pronto').click()
  await expect(botao(pagina, 'Pedir um ajuste')).toBeHidden()
  await pagina.getByRole('link', { name: 'Ajustes' }).click()
  await botao(pagina, 'Ligar backup').click()
  await pagina.getByLabel('E-mail').fill(email)
  await pagina.getByLabel('Senha').fill('senha-de-teste')
  await botao(pagina, 'Entrar').click()
  await expect(pagina.getByText('Em dia. Último envio')).toBeVisible()
  await pagina.getByRole('link', { name: 'Hoje' }).click()
}

async function pedir(pagina: Page, texto: string) {
  await botao(pagina, 'Pedir um ajuste').click()
  await pagina.getByLabel('O que mudou?').fill(texto)
  await botao(pagina, 'Ver proposta').click()
}

test('monta a perna só com halteres e não muda nada sem confirmar', async ({ page }, info) => {
  await entrarNaConta(page, `ajuste-${info.project.name}-${info.retry}@exemplo.com`)
  await pedir(page, 'Só tenho halteres hoje, monta a perna')
  await expect(page.getByText('Troquei as máquinas por exercícios com halteres')).toBeVisible()
  const folha = page.getByRole('dialog')
  await expect(linha(page, 'Agachamento goblet').filter({ hasText: 'Entra' })).toBeVisible()
  await expect(folha.getByRole('listitem').filter({ hasText: 'Leg press 45°' })).toContainText(
    'Sai',
  )

  // Recusar deixa tudo como estava.
  await botao(page, 'Fechar').click()
  await expect(botao(page, /^Leg press 45°/)).toBeVisible()
  await expect(botao(page, /^Agachamento goblet/)).toBeHidden()

  await pedir(page, 'Só tenho halteres hoje, monta a perna')
  await botao(page, 'Treinar assim só hoje').click()
  await expect(titulo(page)).toHaveText('Agachamento goblet')
  await expect(botao(page, '1 de 5')).toBeVisible()

  // Só hoje: o plano continua com as máquinas.
  await botao(page, 'Sair').click()
  await expect(botao(page, /^Leg press 45°/)).toBeVisible()
})

test('guarda a proposta no plano', async ({ page }, info) => {
  await entrarNaConta(page, `plano-${info.project.name}-${info.retry}@exemplo.com`)
  await pedir(page, 'Quero halteres sempre')
  await botao(page, 'Guardar no plano').click()
  await expect(botao(page, /^Agachamento goblet/)).toBeVisible()
  await expect(botao(page, /^Leg press 45°/)).toBeHidden()
  await page.reload()
  await expect(botao(page, /^Agachamento goblet/)).toBeVisible()
})

test('explica quando o pedido não é sobre o treino', async ({ page }, info) => {
  await entrarNaConta(page, `fora-${info.project.name}-${info.retry}@exemplo.com`)
  await pedir(page, 'Me passa uma receita de bolo')
  await expect(page.getByText('Só consigo ajustar o seu treino')).toBeVisible()
  await expect(botao(page, 'Guardar no plano')).toBeHidden()
  await botao(page, 'Pedir de outro jeito').click()
  await expect(page.getByLabel('O que mudou?')).toHaveValue('Me passa uma receita de bolo')
})

test('o servidor recusa quem não tem conta', async ({ request }) => {
  const semConta = await request.post('/api/ajuste', { data: {} })
  expect(semConta.status()).toBe(401)
  const inventado = `x.${Buffer.from('{"sub":"outra-pessoa"}').toString('base64url')}.x`
  const falso = await request.post('/api/ajuste', {
    data: {},
    headers: { Authorization: `Bearer ${inventado}` },
  })
  expect(falso.status()).toBe(401)
})

test('repetir o mesmo pedido devolve a mesma resposta, sem chamar a IA de novo', async ({
  request,
}, info) => {
  const conta = await request.post('http://localhost:4181/auth/v1/token?grant_type=password', {
    data: { email: `repetido-${info.project.name}@exemplo.com`, password: 'senha-de-teste' },
  })
  const { access_token } = await conta.json()
  const pedir = async (id: string) => {
    const resposta = await request.post('/api/ajuste', {
      headers: { Authorization: `Bearer ${access_token}` },
      data: {
        id,
        texto: 'conte',
        treino: { nome: 'Pernas', itens: [] },
        academia: { nome: 'Hotel', equipamentos: [] },
        cuidarLombar: false,
        orientacoes: [],
      },
    })
    return JSON.parse((await resposta.text()).trim().split('\n').at(-1) ?? '')
  }
  const id = `repetido-${info.project.name}-${Date.now()}`
  const [primeira, junto] = await Promise.all([pedir(id), pedir(id)])
  expect(primeira.tipo).toBe('proposta')
  expect(junto).toEqual(primeira)
  expect(await pedir(id)).toEqual(primeira)
  expect(await pedir(`${id}-outro`)).not.toEqual(primeira)
})

test.describe('sem a chave no servidor', () => {
  // No Safari, o que passa pelo service worker não chega à resposta simulada.
  test.use({ serviceWorkers: 'block' })

  test('esconde o botão enquanto a IA está desligada', async ({ page }, info) => {
    await page.route('**/api/ajuste', (rota) => rota.fulfill({ json: { ligada: false } }))
    const consulta = page.waitForResponse('**/api/ajuste')
    await entrarNaConta(page, `sem-ia-${info.project.name}-${info.retry}@exemplo.com`)
    await consulta
    await expect(titulo(page)).toHaveText('Pernas')
    await expect(botao(page, 'Pedir um ajuste')).toBeHidden()
  })
})
