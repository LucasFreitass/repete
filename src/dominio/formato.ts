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

export function formatarRelogio(segundos: number): string {
  const total = Math.max(0, Math.round(segundos))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function formatarData(data: string): string {
  const [ano, mes, dia] = data.split('-').map(Number)
  return new Date(ano ?? 0, (mes ?? 1) - 1, dia ?? 1).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}
