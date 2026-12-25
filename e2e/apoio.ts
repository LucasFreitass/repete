import type { Page } from '@playwright/test'

export const botao = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome })

/** Passa pelo primeiro acesso com o plano de cinco dias e a academia completa. */
export async function comecar(pagina: Page) {
  await pagina.getByText('5 dias', { exact: true }).click()
  await botao(pagina, 'Continuar').click()
  await botao(pagina, 'Continuar').click()
  await botao(pagina, 'Ver meus treinos').click()
}

/** Cria uma segunda academia, sem a máquina de ombro e o voador inverso. */
export async function criarPraia(pagina: Page) {
  await pagina.getByRole('link', { name: 'Ajustes' }).click()
  await botao(pagina, 'Nova academia').click()
  await pagina.getByLabel('Nome', { exact: true }).fill('Praia')
  await pagina.getByLabel('Nome', { exact: true }).press('Tab')
  await pagina.getByRole('checkbox', { name: 'Máquina de ombro' }).uncheck()
  await pagina.getByRole('checkbox', { name: 'Voador inverso' }).uncheck()
  await pagina.getByRole('link', { name: 'Hoje' }).click()
}
