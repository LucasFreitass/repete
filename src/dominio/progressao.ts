import type { Exercicio, ItemTreino, Serie } from './tipos'

type Feita = Pick<Serie, 'carga' | 'reps' | 'ordem'>

/**
 * Sugere subir a carga quando todas as séries do último treino chegaram ao
 * máximo de repetições com o mesmo peso.
 */
export function sugerirCarga(
  anteriores: Feita[],
  item: ItemTreino,
  exercicio: Exercicio,
): { de: number; para: number } | null {
  if (exercicio.medida !== 'carga' || exercicio.incremento <= 0) return null
  if (anteriores.length < item.series) return null
  const carga = anteriores[0]?.carga ?? 0
  if (carga <= 0) return null
  const completo = anteriores.every((serie) => serie.carga === carga && serie.reps >= item.max)
  return completo ? { de: carga, para: carga + exercicio.incremento } : null
}

/**
 * Valores que aparecem prontos na próxima série. Repete o último treino, mas
 * respeita uma mudança de carga feita hoje na série anterior.
 */
export function preencher(
  ordem: number,
  anteriores: Feita[],
  hoje: Feita[],
  item: ItemTreino,
): { carga: number; reps: number } {
  const parDe = (n: number) => anteriores.find((serie) => serie.ordem === n) ?? anteriores.at(-1)
  const ultimaHoje = hoje.filter((serie) => serie.ordem < ordem).at(-1)
  if (ultimaHoje && ultimaHoje.carga !== parDe(ultimaHoje.ordem)?.carga) {
    return { carga: ultimaHoje.carga, reps: ultimaHoje.reps }
  }
  const anterior = parDe(ordem)
  return { carga: anterior?.carga ?? 0, reps: anterior?.reps ?? item.min }
}

/** Próximo item com séries a fazer, ou nulo quando o treino terminou. */
export function proximoItem(
  itens: ItemTreino[],
  feitas: Map<string, number>,
  atual: number,
): number | null {
  const falta = (item: ItemTreino) => (feitas.get(item.id) ?? 0) < item.series
  const adiante = itens.findIndex((item, indice) => indice >= atual && falta(item))
  if (adiante >= 0) return adiante
  const antes = itens.findIndex(falta)
  return antes >= 0 ? antes : null
}

export function volume(series: Pick<Serie, 'carga' | 'reps' | 'itemId'>[], itens: ItemTreino[]) {
  const porLado = new Set(itens.filter((item) => item.porLado).map((item) => item.id))
  return series.reduce(
    (total, serie) => total + serie.carga * serie.reps * (porLado.has(serie.itemId) ? 2 : 1),
    0,
  )
}
