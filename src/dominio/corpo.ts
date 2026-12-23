import { formatarNumero } from './formato'
import type { MedidaCorporal } from './tipos'

export const nomeMedida: Record<MedidaCorporal, string> = {
  peso: 'Peso',
  cintura: 'Cintura',
  quadril: 'Quadril',
  peito: 'Peito',
  braco: 'Braço',
  coxa: 'Coxa',
}

export const medidasCorporais = Object.keys(nomeMedida) as MedidaCorporal[]

export const unidadeDe = (medida: MedidaCorporal) => (medida === 'peso' ? 'kg' : 'cm')

export function formatarMedida(medida: MedidaCorporal, valor: number): string {
  return `${formatarNumero(valor)} ${unidadeDe(medida)}`
}

/** Diferença com sinal, como "+4 kg". Vazio quando não mudou. */
export function formatarDiferenca(diferenca: number, unidade: string): string {
  const valor = Math.round(diferenca * 100) / 100
  if (valor === 0) return ''
  return `${valor > 0 ? '+' : '−'}${formatarNumero(Math.abs(valor))} ${unidade}`
}
