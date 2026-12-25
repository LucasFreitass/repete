import { buscarExercicio, catalogo } from './catalogo'
import type { Academia, Equipamento, Exercicio, ItemTreino, Treino, Troca } from './tipos'

export type Motivo = 'plano' | 'automatica' | 'escolhida' | 'indisponivel'

export interface ItemResolvido {
  item: ItemTreino
  exercicio: Exercicio
  original: Exercicio
  motivo: Motivo
}

const PORTATEIS = new Set<Equipamento>(['halteres', 'barra', 'banco'])

/**
 * Um halter de 14 kg pesa o mesmo em qualquer lugar. Já o número de placas de
 * uma máquina ou polia só vale para aquele aparelho.
 */
export function cargaPortatil(exercicio: Exercicio): boolean {
  return exercicio.equipamentos.every((equipamento) => PORTATEIS.has(equipamento))
}

export function disponivel(exercicio: Exercicio, academia: Academia): boolean {
  return exercicio.equipamentos.every((equipamento) => academia.equipamentos.includes(equipamento))
}

/**
 * Ao trocar o exercício, "por lado" segue o novo. Quem continua no mesmo
 * exercício fica com o que a pessoa marcou.
 */
export function comLadoDe(item: ItemTreino, exercicio: Exercicio): ItemTreino {
  if (exercicio.id === item.exercicioId) return item
  const { porLado: _, ...resto } = item
  return exercicio.umLadoPorVez ? { ...resto, porLado: true } : resto
}

/** Troca o exercício do item e mantém as séries e as repetições. */
export function trocarExercicio(item: ItemTreino, exercicio: Exercicio): ItemTreino {
  return { ...comLadoDe(item, exercicio), exercicioId: exercicio.id }
}

/** Decide qual exercício fazer em cada item do treino, na academia informada. */
export function resolverTreino(
  treino: Treino,
  academia: Academia,
  trocas: Troca[],
): ItemResolvido[] {
  const escolhas = new Map(
    trocas
      .filter((troca) => troca.academiaId === academia.id)
      .map((troca) => [troca.itemId, troca.exercicioId]),
  )

  // Reserva primeiro o que já está certo, para nenhuma troca repetir exercício.
  const usados = new Set<string>()
  for (const item of treino.itens) {
    const escolhido = escolhas.get(item.id)
    if (escolhido) usados.add(escolhido)
    else if (disponivel(buscarExercicio(item.exercicioId), academia)) {
      usados.add(item.exercicioId)
    }
  }

  return treino.itens.map((item) => {
    const original = buscarExercicio(item.exercicioId)
    const escolhido = escolhas.get(item.id)
    if (escolhido) {
      const motivo = escolhido === item.exercicioId ? 'plano' : 'escolhida'
      const exercicio = buscarExercicio(escolhido)
      return { item: comLadoDe(item, exercicio), original, exercicio, motivo }
    }
    if (disponivel(original, academia)) {
      return { item, original, exercicio: original, motivo: 'plano' }
    }
    const substituto = original.substitutos
      .map(buscarExercicio)
      .find((opcao) => disponivel(opcao, academia) && !usados.has(opcao.id))
    if (!substituto) return { item, original, exercicio: original, motivo: 'indisponivel' }
    usados.add(substituto.id)
    return {
      item: comLadoDe(item, substituto),
      original,
      exercicio: substituto,
      motivo: 'automatica',
    }
  })
}

/** Opções para trocar um exercício: substitutos primeiro, depois o mesmo grupo. */
export function opcoesDeTroca(exercicio: Exercicio, academia: Academia): Exercicio[] {
  const preferidos = exercicio.substitutos.map(buscarExercicio)
  const outros = catalogo.filter(
    (opcao) =>
      opcao.grupo === exercicio.grupo &&
      opcao.id !== exercicio.id &&
      !exercicio.substitutos.includes(opcao.id),
  )
  return [...preferidos, ...outros].filter((opcao) => disponivel(opcao, academia))
}
