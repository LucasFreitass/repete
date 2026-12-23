import { buscarExercicio } from './catalogo'
import { dataLocal, inicioDaSemana } from './semana'
import type { Exercicio, MedidaCorporal, RegistroCorporal, Serie, Sessao, Treino } from './tipos'
import { cargaPortatil } from './trocas'

export interface Ponto {
  /** Data local, no formato AAAA-MM-DD. */
  data: string
  valor: number
}

export interface PontoExercicio extends Ponto {
  sessao: Sessao
  series: Serie[]
}

/** O melhor do dia: a maior carga ou, sem carga, o maior número de repetições. */
export function melhorValor(series: Pick<Serie, 'carga' | 'reps'>[], exercicio: Exercicio): number {
  return Math.max(0, ...series.map((s) => (exercicio.medida === 'carga' ? s.carga : s.reps)))
}

/**
 * Um ponto por treino concluído, do mais antigo ao mais novo. Em máquinas e
 * polias, a academia é obrigatória, porque os números não se comparam.
 */
export function pontosDoExercicio(
  exercicio: Exercicio,
  sessoes: Sessao[],
  series: Serie[],
  academiaId: string,
): PontoExercicio[] {
  const portatil = cargaPortatil(exercicio)
  const porSessao = Map.groupBy(
    series.filter((serie) => serie.exercicioId === exercicio.id),
    (serie) => serie.sessaoId,
  )
  return sessoes
    .filter((s) => s.fim !== null && (portatil || s.academiaId === academiaId))
    .flatMap((sessao) => {
      const doDia = porSessao.get(sessao.id)
      if (!doDia) return []
      const ordenadas = [...doDia].sort((a, b) => a.ordem - b.ordem)
      const valor = melhorValor(ordenadas, exercicio)
      return [{ data: sessao.data, valor, sessao, series: ordenadas }]
    })
    .sort((a, b) => a.sessao.inicio - b.sessao.inicio)
}

export interface ResumoExercicio {
  exercicio: Exercicio
  /** Academia do último treino, que define os números das máquinas. */
  academiaId: string
  pontos: PontoExercicio[]
}

/** Exercícios já feitos, do mais recente ao mais antigo. */
export function resumirExercicios(sessoes: Sessao[], series: Serie[]): ResumoExercicio[] {
  const feitas = new Map(sessoes.filter((s) => s.fim !== null).map((s) => [s.id, s]))
  const ultima = new Map<string, Sessao>()
  for (const serie of series) {
    const sessao = feitas.get(serie.sessaoId)
    if (!sessao || buscarExercicio(serie.exercicioId).medida === 'livre') continue
    const atual = ultima.get(serie.exercicioId)
    if (!atual || sessao.inicio > atual.inicio) ultima.set(serie.exercicioId, sessao)
  }
  return [...ultima]
    .sort(([, a], [, b]) => b.inicio - a.inicio)
    .map(([id, { academiaId }]) => {
      const exercicio = buscarExercicio(id)
      const pontos = pontosDoExercicio(exercicio, sessoes, series, academiaId)
      return { exercicio, academiaId, pontos }
    })
}

export interface Semana {
  /** Segunda-feira da semana. */
  inicio: string
  sessoes: Sessao[]
}

/** Treinos por semana, desde a do primeiro treino. A rotina diária não conta. */
export function treinosPorSemana(
  sessoes: Sessao[],
  treinos: Treino[],
  hoje: Date,
  semanas: number,
): Semana[] {
  const diarios = new Set(treinos.filter((t) => t.diaSemana === null).map((t) => t.id))
  const porSemana = Map.groupBy(
    sessoes.filter((s) => s.fim !== null && !diarios.has(s.treinoId)),
    (s) => inicioDaSemana(lerData(s.data)),
  )
  const primeira = [...porSemana.keys()].sort()[0] ?? inicioDaSemana(hoje)
  return Array.from({ length: semanas }, (_, indice) => {
    const dia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
    dia.setDate(dia.getDate() - 7 * (semanas - 1 - indice))
    const inicio = inicioDaSemana(dia)
    const daSemana = porSemana.get(inicio) ?? []
    return { inicio, sessoes: daSemana.sort((a, b) => a.inicio - b.inicio) }
  }).filter(({ inicio }) => inicio >= primeira)
}

export function pontosDoCorpo(registros: RegistroCorporal[], medida: MedidaCorporal): Ponto[] {
  return registros
    .flatMap(({ id, valores }) => {
      const valor = valores[medida]
      return valor === undefined ? [] : [{ data: id, valor }]
    })
    .sort((a, b) => a.data.localeCompare(b.data))
}

const DIAS_ENTRE_MEDIDAS = 28

/** Só lembra quem já mediu alguma vez. O peso não conta, porque é mais frequente. */
export function horaDeMedir(registros: RegistroCorporal[], hoje: Date): boolean {
  const ultima = registros
    .filter(({ valores }) => Object.keys(valores).some((medida) => medida !== 'peso'))
    .map(({ id }) => id)
    .sort()
    .at(-1)
  if (!ultima) return false
  const limite = lerData(ultima)
  limite.setDate(limite.getDate() + DIAS_ENTRE_MEDIDAS)
  return dataLocal(hoje) >= dataLocal(limite)
}

export function lerData(data: string): Date {
  const [ano, mes, dia] = data.split('-').map(Number)
  return new Date(ano ?? 0, (mes ?? 1) - 1, dia ?? 1)
}

/** Marcas redondas que cobrem os valores, com folga para uma linha reta. */
export function marcasDoEixo(valores: number[], minimo = 1): number[] {
  const menor = Math.min(...valores)
  const maior = Math.max(...valores)
  const alcance = Math.max(maior - menor, minimo * 2)
  const bruto = alcance / 2
  const base = 10 ** Math.floor(Math.log10(bruto))
  const passo = [1, 2, 2.5, 5, 10].map((n) => n * base).find((n) => n >= bruto) ?? bruto
  const primeira = Math.floor(menor / passo) * passo
  const marcas = [primeira]
  while ((marcas.at(-1) ?? 0) < maior || marcas.length < 3) {
    marcas.push((marcas.at(-1) ?? 0) + passo)
  }
  return marcas.map((marca) => Math.round(marca * 100) / 100)
}
