import type { Exercicio, ItemTreino, Serie } from './tipos'

const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export function formatarNumero(valor: number): string {
  return numero.format(valor)
}

export function formatarAlvo(item: ItemTreino, exercicio: Exercicio): string {
  if (exercicio.medida === 'livre') return item.alvo ?? ''
  const faixa = item.min === item.max ? `${item.max}` : `${item.min}-${item.max}`
  const unidade = exercicio.medida === 'tempo' ? ' s' : ''
  return `${item.series} × ${faixa}${unidade}${item.porLado ? ' por lado' : ''}`
}

export function formatarSerie(serie: Pick<Serie, 'carga' | 'reps'>, exercicio: Exercicio): string {
  if (exercicio.medida === 'livre') return 'feito'
  if (exercicio.medida === 'tempo') return `${serie.reps} s`
  if (serie.carga === 0) return `${serie.reps} reps`
  return `${formatarNumero(serie.carga)} kg × ${serie.reps}`
}

/** Junta as séries de mesma carga: "12 kg × 10, 10, 12". */
export function formatarSeries(series: Pick<Serie, 'carga' | 'reps'>[], exercicio: Exercicio) {
  return series
    .map((serie, indice) => {
      const repete = exercicio.medida === 'carga' && serie.carga === series[indice - 1]?.carga
      return repete && serie.carga > 0 ? `${serie.reps}` : formatarSerie(serie, exercicio)
    })
    .join(', ')
}

export function formatarRelogio(segundos: number): string {
  const total = Math.max(0, Math.round(segundos))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Como "ter, 22 de dez". O ano só aparece quando não é o atual. */
export function formatarData(data: string, comDiaDaSemana = true): string {
  const [ano, mes, dia] = data.split('-').map(Number)
  const deOutroAno = ano !== new Date().getFullYear()
  return new Date(ano ?? 0, (mes ?? 1) - 1, dia ?? 1)
    .toLocaleDateString('pt-BR', {
      weekday: comDiaDaSemana && !deOutroAno ? 'short' : undefined,
      day: 'numeric',
      month: 'short',
      year: deOutroAno ? 'numeric' : undefined,
    })
    .replaceAll('.', '')
}
