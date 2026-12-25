import { buscarExercicio, existeExercicio, nomeGrupo } from './catalogo'
import { formatarAlvo } from './formato'
import type { Equipamento, Exercicio, ItemTreino, Medida, Orientacao, Treino } from './tipos'
import type { ItemResolvido } from './trocas'

/** Um item como a IA vê: sem a identificação que só importa ao app. */
export type ItemProposto = Omit<ItemTreino, 'id'>

/** Tudo o que sai do aparelho. Peso, medidas, fotos e cargas ficam de fora. */
export interface PedidoDeAjuste {
  /** Repetir o mesmo pedido devolve a mesma resposta, sem gastar de novo. */
  id: string
  texto: string
  treino: { nome: string; itens: ItemProposto[] }
  academia: { nome: string; equipamentos: Equipamento[] }
  cuidarLombar: boolean
  orientacoes: Orientacao[]
}

export interface Proposta {
  resumo: string
  /** Vazio quando não há o que mudar. O resumo explica o motivo. */
  itens: ItemProposto[]
}

/** O servidor manda um sinal de vida por linha e termina com um dos outros. */
export type Aviso =
  | { tipo: 'andamento' }
  | { tipo: 'proposta'; proposta: Proposta }
  | { tipo: 'falha'; mensagem: string }

const nomeMedida: Record<Medida, string> = {
  carga: 'repetições com carga',
  corpo: 'repetições sem carga',
  tempo: 'segundos',
  livre: 'texto livre',
}

/** Uma linha por exercício, para a IA escolher pelo código. */
export const descreverCatalogo = (
  exercicios: Exercicio[],
  comAparelhos?: 'com aparelhos',
): string =>
  exercicios
    .map(({ id, nome, grupo, medida, equipamentos, lombar }) =>
      [
        id,
        nome,
        nomeGrupo[grupo],
        nomeMedida[medida],
        ...(comAparelhos ? [equipamentos.join(' + ') || 'sem aparelho'] : []),
        ...(lombar ? ['exige da lombar'] : []),
      ].join(' | '),
    )
    .join('\n')

export const LIMITE_DO_TEXTO = 500
const MAXIMO_DE_ITENS = 12

type Objeto = Record<string, unknown>
const objeto = (valor: unknown): valor is Objeto =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor)

const inteiro = (valor: unknown, minimo: number, maximo: number): number =>
  Math.min(maximo, Math.max(minimo, Math.round(Number(valor) || 0)))

function lerItem(valor: unknown): ItemProposto | null {
  if (!objeto(valor) || typeof valor.exercicioId !== 'string') return null
  const { exercicioId } = valor
  if (!existeExercicio(exercicioId)) return null
  const { medida } = buscarExercicio(exercicioId)
  if (medida === 'livre') {
    const alvo = typeof valor.alvo === 'string' ? valor.alvo.trim().slice(0, 60) : ''
    return { exercicioId, series: 1, min: 1, max: 1, descanso: 0, alvo: alvo || '10 min' }
  }
  const [menor, maior] = medida === 'tempo' ? [5, 300] : [1, 50]
  const min = inteiro(valor.min, menor, maior)
  return {
    exercicioId,
    series: inteiro(valor.series, 1, 8),
    min,
    max: Math.max(min, inteiro(valor.max, menor, maior)),
    descanso: inteiro(valor.descanso, 0, 300),
    ...(valor.porLado === true && { porLado: true }),
  }
}

/** Aceita só exercícios do catálogo, sem repetir, e com números possíveis. */
export function lerItens(valor: unknown): ItemProposto[] {
  const vistos = new Set<string>()
  return (Array.isArray(valor) ? valor : [])
    .map(lerItem)
    .filter((item) => item !== null)
    .filter(({ exercicioId }) => !vistos.has(exercicioId) && vistos.add(exercicioId))
    .slice(0, MAXIMO_DE_ITENS)
}

export function lerProposta(valor: unknown): Proposta | null {
  if (!objeto(valor) || typeof valor.resumo !== 'string' || !valor.resumo.trim()) return null
  return { resumo: valor.resumo.trim().slice(0, 600), itens: lerItens(valor.itens) }
}

/** Itens como estão valendo na academia, que é o que a pessoa vê na tela. */
export const itensAtuais = (resolvidos: ItemResolvido[]): ItemProposto[] =>
  resolvidos.map(({ item: { id: _, ...item }, exercicio }) => ({
    ...item,
    exercicioId: exercicio.id,
  }))

/**
 * Junta a proposta ao treino. Quem continua mantém a identificação e, no plano,
 * também o exercício original: a troca desta academia não vira regra nas outras.
 */
export function aplicarProposta(
  resolvidos: ItemResolvido[],
  itens: ItemProposto[],
  destino: 'hoje' | 'plano',
  novoId: () => string,
): ItemTreino[] {
  const atuais = new Map(resolvidos.map(({ item, exercicio }) => [exercicio.id, item]))
  return itens.map((proposto) => {
    const atual = atuais.get(proposto.exercicioId)
    if (!atual) return { ...proposto, id: novoId() }
    const exercicioId = destino === 'plano' ? atual.exercicioId : proposto.exercicioId
    return { ...proposto, id: atual.id, exercicioId }
  })
}

export interface Mudanca {
  exercicio: Exercicio
  tipo: 'entra' | 'sai' | 'muda' | 'igual'
  /** Séries e repetições. Em quem sai, as que estavam no treino. */
  alvo: string
  /** O que mudou em quem continua no treino. */
  antes: string[]
}

/** Antes e depois, na ordem da proposta e com quem sai no fim. */
export function compararItens(antes: ItemProposto[], depois: ItemProposto[]): Mudanca[] {
  const eram = new Map(antes.map((item) => [item.exercicioId, item]))
  const ficam = new Set(depois.map((item) => item.exercicioId))
  const alvoDe = (item: ItemProposto) =>
    formatarAlvo({ ...item, id: '' }, buscarExercicio(item.exercicioId))

  const seguem = depois.map((item): Mudanca => {
    const exercicio = buscarExercicio(item.exercicioId)
    const era = eram.get(item.exercicioId)
    const alvo = alvoDe(item)
    if (!era) return { exercicio, tipo: 'entra', alvo, antes: [] }
    const mudou = [
      alvoDe(era) !== alvo && `antes ${alvoDe(era)}`,
      era.descanso !== item.descanso && `descanso de ${item.descanso} s, antes ${era.descanso} s`,
    ].filter((texto) => texto !== false)
    return { exercicio, tipo: mudou.length > 0 ? 'muda' : 'igual', alvo, antes: mudou }
  })
  const saem = antes
    .filter((item) => !ficam.has(item.exercicioId))
    .map((item): Mudanca => {
      const exercicio = buscarExercicio(item.exercicioId)
      return { exercicio, tipo: 'sai', alvo: alvoDe(item), antes: [] }
    })
  return [...seguem, ...saem]
}

const AQUECIMENTO = 5 * 60
const SEGUNDOS_POR_SERIE = 45

/** Duração aproximada, com aquecimento, na mesma conta que a IA usa. */
export function estimarMinutos(itens: ItemProposto[]): number {
  const segundos = itens.reduce((total, item) => {
    if (buscarExercicio(item.exercicioId).medida === 'livre') {
      const minutos = item.alvo?.match(/(\d+)\s*min/)?.[1]
      return total + (minutos ? Number(minutos) * 60 : 60)
    }
    const lados = item.porLado ? 2 : 1
    return total + item.series * (SEGUNDOS_POR_SERIE * lados + item.descanso)
  }, AQUECIMENTO)
  return Math.round(segundos / 60)
}

/** Duração para mostrar no plano, de cinco em cinco minutos. */
export const minutosDoTreino = (itens: ItemProposto[]): number =>
  Math.max(5, Math.round(estimarMinutos(itens) / 5) * 5)

/** Treino do plano com a proposta aceita e a duração refeita. */
export const treinoAjustado = (treino: Treino, itens: ItemTreino[]): Treino => ({
  ...treino,
  itens,
  minutos: minutosDoTreino(itens),
})
