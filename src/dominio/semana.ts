import type { Sessao, Treino } from './tipos'

export const diasCurtos = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']
export const diasLongos = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']

/** Data no fuso do aparelho. O formato ISO usaria UTC e viraria o dia às 21h. */
export function dataLocal(data = new Date()): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${data.getFullYear()}-${mes}-${dia}`
}

/** 1 é segunda e 7 é domingo. */
export function diaDaSemana(data = new Date()): number {
  return data.getDay() === 0 ? 7 : data.getDay()
}

export function inicioDaSemana(data = new Date()): string {
  const segunda = new Date(data.getFullYear(), data.getMonth(), data.getDate())
  segunda.setDate(segunda.getDate() - (diaDaSemana(data) - 1))
  return dataLocal(segunda)
}

export function treinosFixos(treinos: Treino[]): Treino[] {
  return treinos
    .filter((treino) => treino.diaSemana !== null)
    .sort((a, b) => (a.diaSemana ?? 0) - (b.diaSemana ?? 0) || a.ordem - b.ordem)
}

export function feitosNaSemana(sessoes: Sessao[], data = new Date()): Set<string> {
  const inicio = inicioDaSemana(data)
  const hoje = dataLocal(data)
  return new Set(
    sessoes
      .filter((s) => s.fim !== null && s.data >= inicio && s.data <= hoje)
      .map((s) => s.treinoId),
  )
}

/** Treinos de dias que já passaram nesta semana, do mais importante ao menos. */
export function pendentes(treinos: Treino[], feitos: Set<string>, data = new Date()): Treino[] {
  const hoje = diaDaSemana(data)
  return treinosFixos(treinos)
    .filter((treino) => (treino.diaSemana ?? 0) < hoje && !feitos.has(treino.id))
    .sort((a, b) => a.prioridade - b.prioridade)
}

export interface Sugestao {
  treino: Treino | null
  tipo: 'hoje' | 'reposicao' | 'feito' | 'descanso'
}

/** O que mostrar ao abrir o app: o treino do dia, uma reposição ou descanso. */
export function treinoSugerido(
  treinos: Treino[],
  feitos: Set<string>,
  data = new Date(),
): Sugestao {
  const doDia = treinosFixos(treinos).filter((t) => t.diaSemana === diaDaSemana(data))
  const falta = doDia.find((t) => !feitos.has(t.id))
  if (falta) return { treino: falta, tipo: 'hoje' }
  if (doDia[0]) return { treino: doDia[0], tipo: 'feito' }
  const reposicao = pendentes(treinos, feitos, data)[0]
  return reposicao ? { treino: reposicao, tipo: 'reposicao' } : { treino: null, tipo: 'descanso' }
}
