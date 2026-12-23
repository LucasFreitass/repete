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

/** O que mostrar ao abrir o app: o treino do dia, uma reposição ou nada. */
export function treinoSugerido(
  treinos: Treino[],
  feitos: Set<string>,
  data = new Date(),
): Treino | null {
  const doDia = treinosFixos(treinos).filter((t) => t.diaSemana === diaDaSemana(data))
  return (
    doDia.find((t) => !feitos.has(t.id)) ?? doDia[0] ?? pendentes(treinos, feitos, data)[0] ?? null
  )
}

export type Momento = 'feito' | 'hoje' | 'repor' | 'adiantar'

/** Os dias do plano não mudam: fazer em outro dia é repor ou adiantar. */
export function momentoDoTreino(treino: Treino, feitos: Set<string>, data = new Date()): Momento {
  if (feitos.has(treino.id)) return 'feito'
  const distancia = (treino.diaSemana ?? 0) - diaDaSemana(data)
  if (distancia === 0) return 'hoje'
  return distancia < 0 ? 'repor' : 'adiantar'
}

/** Em que dia desta semana o treino foi feito, pronto para completar "Feito". */
export function quandoFez(treinoId: string, sessoes: Sessao[], data = new Date()): string | null {
  const inicio = inicioDaSemana(data)
  const hoje = dataLocal(data)
  const ultimo = sessoes
    .filter((s) => s.fim !== null && s.treinoId === treinoId)
    .map((s) => s.data)
    .filter((dia) => dia >= inicio && dia <= hoje)
    .sort()
    .at(-1)
  if (!ultimo) return null
  if (ultimo === hoje) return 'hoje'
  const dia = diaDaSemana(new Date(`${ultimo}T12:00`))
  return `${dia > 5 ? 'no' : 'na'} ${diasLongos[dia - 1]}`
}
