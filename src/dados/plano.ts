import { buscarExercicio } from '../dominio/catalogo'
import { montarTreinos, type PlanoProposto } from '../dominio/plano'
import type { Academia, Ajustes, Cor, ItemTreino, PlanoGuardado, Treino } from '../dominio/tipos'
import { disponivel } from '../dominio/trocas'
import { banco, novoId } from './banco'

const CORES: Cor[] = ['vermelha', 'azul', 'amarela', 'verde', 'branca']

/** Grava o treino e esquece as trocas dos itens que mudaram ou saíram. */
export async function salvarTreino(treino: Treino, db = banco): Promise<void> {
  await db.transaction('rw', db.treinos, db.trocas, async () => {
    const antes = await db.treinos.get(treino.id)
    const agora = new Map(treino.itens.map((item) => [item.id, item.exercicioId]))
    const mudaram = new Set(
      (antes?.itens ?? [])
        .filter((item) => agora.get(item.id) !== item.exercicioId)
        .map((item) => item.id),
    )
    await db.trocas.filter((troca) => mudaram.has(troca.itemId)).delete()
    await db.treinos.put(treino)
  })
}

/**
 * Troca o plano inteiro e guarda o que estava valendo. O histórico não muda,
 * porque cada treino feito tem a própria cópia dos exercícios.
 */
export async function trocarPlano(novo: PlanoGuardado, db = banco): Promise<void> {
  await db.transaction('rw', db.treinos, db.trocas, db.ajustes, async () => {
    const [treinos, trocas] = await Promise.all([db.treinos.toArray(), db.trocas.toArray()])
    await Promise.all([db.treinos.clear(), db.trocas.clear()])
    await db.treinos.bulkAdd(novo.treinos)
    await db.trocas.bulkAdd(novo.trocas)
    if (treinos.length > 0) {
      await db.ajustes.update('ajustes', { planoAnterior: { treinos, trocas } })
    }
  })
}

/** A IA só monta os dias da semana. O que é de todos os dias continua no plano. */
export async function usarProposta(proposta: PlanoProposto, db = banco): Promise<void> {
  const novos = montarTreinos(proposta, novoId)
  const diarios = await db.treinos.filter(({ diaSemana }) => diaSemana === null).toArray()
  const itens = new Set(diarios.flatMap((treino) => treino.itens.map(({ id }) => id)))
  await trocarPlano(
    {
      treinos: [
        ...novos,
        ...diarios.map((treino, indice) => ({ ...treino, ordem: novos.length + indice + 1 })),
      ],
      trocas: await db.trocas.filter(({ itemId }) => itens.has(itemId)).toArray(),
    },
    db,
  )
}

/** Os dois planos trocam de lugar, então dá para ir e voltar. */
export async function voltarAoPlanoAnterior(db = banco): Promise<void> {
  const ajustes = await db.ajustes.get('ajustes')
  if (ajustes?.planoAnterior) await trocarPlano(ajustes.planoAnterior, db)
}

/** Cria um treino vazio no primeiro dia livre da semana. */
export async function criarTreino(db = banco): Promise<string> {
  return db.transaction('rw', db.treinos, async () => {
    const treinos = await db.treinos.toArray()
    const dias = new Set(treinos.map((treino) => treino.diaSemana))
    const cores = new Set(treinos.map((treino) => treino.cor))
    const maior = (valores: number[]) => Math.max(0, ...valores)
    const treino: Treino = {
      id: novoId(),
      ordem: maior(treinos.map((t) => t.ordem)) + 1,
      nome: 'Novo treino',
      diaSemana: [1, 2, 3, 4, 5, 6, 7].find((dia) => !dias.has(dia)) ?? 1,
      cor: CORES.find((cor) => !cores.has(cor)) ?? 'azul',
      minutos: 45,
      aquecimento: '',
      prioridade: maior(treinos.map((t) => t.prioridade)) + 1,
      itens: [],
    }
    await db.treinos.add(treino)
    return treino.id
  })
}

export async function apagarTreino(treinoId: string, db = banco): Promise<void> {
  await db.transaction('rw', db.treinos, db.trocas, async () => {
    const itens = new Set((await db.treinos.get(treinoId))?.itens.map((item) => item.id))
    await db.trocas.filter((troca) => itens.has(troca.itemId)).delete()
    await db.treinos.delete(treinoId)
  })
}

export function novoItem(exercicioId: string): ItemTreino {
  const { medida, umLadoPorVez } = buscarExercicio(exercicioId)
  const base = { id: novoId(), exercicioId, ...(umLadoPorVez && { porLado: true }) }
  if (medida === 'livre') {
    return { ...base, series: 1, min: 1, max: 1, descanso: 0, alvo: '10 min' }
  }
  if (medida === 'tempo') return { ...base, series: 3, min: 20, max: 30, descanso: 45 }
  return { ...base, series: 3, min: 10, max: 12, descanso: 60 }
}

/** Guarda qual exercício fazer neste item sempre que treinar nesta academia. */
export async function escolherTroca(
  academia: Academia,
  item: ItemTreino,
  exercicioId: string,
  db = banco,
): Promise<void> {
  await db.transaction('rw', db.academias, db.trocas, async () => {
    // Os aparelhos podem ter acabado de mudar, então vale o que está gravado.
    const atual = (await db.academias.get(academia.id)) ?? academia
    const voltouAoPlano =
      exercicioId === item.exercicioId && disponivel(buscarExercicio(exercicioId), atual)
    if (voltouAoPlano) await db.trocas.delete([academia.id, item.id])
    else await db.trocas.put({ academiaId: academia.id, itemId: item.id, exercicioId })
  })
}

export async function mudarAjustes(
  mudancas: Partial<Omit<Ajustes, 'id'>>,
  db = banco,
): Promise<void> {
  await db.ajustes.update('ajustes', mudancas)
}

/** Parte sempre do que está gravado, para toques rápidos não se anularem. */
export async function mudarAcademia(
  academiaId: string,
  mudanca: (academia: Academia) => Partial<Academia>,
  db = banco,
): Promise<void> {
  await db.transaction('rw', db.academias, async () => {
    const academia = await db.academias.get(academiaId)
    if (academia) await db.academias.put({ ...academia, ...mudanca(academia) })
  })
}

/** A nova academia começa com os mesmos aparelhos da atual, prontos para ajustar. */
export async function criarAcademia(modelo: Academia, db = banco): Promise<string> {
  const id = novoId()
  await db.academias.add({
    id,
    nome: 'Nova academia',
    equipamentos: [...modelo.equipamentos],
    jogos: [],
  })
  return id
}

/** O histórico guarda o nome da academia, então continua legível depois. */
export async function apagarAcademia(academiaId: string, db = banco): Promise<void> {
  await db.transaction('rw', db.academias, db.trocas, db.ajustes, async () => {
    const outra = await db.academias.where('id').notEqual(academiaId).first()
    if (!outra) return
    await db.trocas.where('academiaId').equals(academiaId).delete()
    await db.academias.delete(academiaId)
    const ajustes = await db.ajustes.get('ajustes')
    if (ajustes?.academiaAtual === academiaId) {
      await db.ajustes.update('ajustes', { academiaAtual: outra.id })
    }
  })
}
