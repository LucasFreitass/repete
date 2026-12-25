import { buscarExercicio } from '../dominio/catalogo'
import { proximoItem } from '../dominio/progressao'
import { dataLocal } from '../dominio/semana'
import type { Academia, ItemTreino, Serie, Sessao, Treino, Troca } from '../dominio/tipos'
import { cargaPortatil, resolverTreino, trocarExercicio } from '../dominio/trocas'
import { banco, novoId } from './banco'

export function sessaoAberta(db = banco): Promise<Sessao | undefined> {
  return db.sessoes.where('aberta').equals(1).first()
}

/** Começa o treino, ou volta para o que já estava aberto. */
export function iniciarSessao(
  treino: Treino,
  academia: Academia,
  trocas: Troca[],
  db = banco,
): Promise<string> {
  const itens = resolverTreino(treino, academia, trocas).map(({ item, exercicio }) => ({
    ...item,
    exercicioId: exercicio.id,
  }))
  return iniciarCom(itens, treino, academia, db)
}

/** Começa o treino do dia com outros exercícios, sem mexer no plano. */
export async function iniciarCom(
  itens: ItemTreino[],
  treino: Treino,
  academia: Academia,
  db = banco,
): Promise<string> {
  return db.transaction('rw', db.sessoes, async () => {
    const aberta = await sessaoAberta(db)
    if (aberta) return aberta.id
    const sessao: Sessao = {
      id: novoId(),
      treinoId: treino.id,
      nome: treino.nome,
      cor: treino.cor,
      academiaId: academia.id,
      academiaNome: academia.nome,
      data: dataLocal(),
      inicio: Date.now(),
      fim: null,
      aberta: 1,
      itens,
      atual: 0,
      descansoAte: null,
    }
    await db.sessoes.add(sessao)
    return sessao.id
  })
}

function contarPorItem(series: Serie[]): Map<string, number> {
  const contagem = new Map<string, number>()
  for (const serie of series) contagem.set(serie.itemId, (contagem.get(serie.itemId) ?? 0) + 1)
  return contagem
}

/** Grava a série, inicia o descanso e avança quando o exercício termina. */
export async function concluirSerie(
  sessaoId: string,
  itemId: string,
  valores: { carga: number; reps: number },
  db = banco,
): Promise<void> {
  await db.transaction('rw', db.sessoes, db.series, async () => {
    const sessao = await db.sessoes.get(sessaoId)
    const indice = sessao?.itens.findIndex((item) => item.id === itemId) ?? -1
    const item = sessao?.itens[indice]
    if (!sessao || !item) return

    const series = await db.series.where('sessaoId').equals(sessaoId).toArray()
    const ordens = new Set(series.filter((s) => s.itemId === itemId).map((s) => s.ordem))
    let ordem = 0
    while (ordens.has(ordem)) ordem++
    // Um toque duplo não pode criar uma série além do planejado.
    if (ordem >= item.series) return

    const serie: Serie = {
      id: novoId(),
      sessaoId,
      itemId,
      exercicioId: item.exercicioId,
      academiaId: sessao.academiaId,
      ordem,
      ...valores,
      feitaEm: Date.now(),
    }
    await db.series.add(serie)

    const proximo = proximoItem(sessao.itens, contarPorItem([...series, serie]), indice)
    await db.sessoes.update(sessaoId, {
      atual: proximo ?? indice,
      descansoAte:
        proximo === null || item.descanso === 0 ? null : Date.now() + item.descanso * 1000,
    })
  })
}

export async function editarSerie(
  serieId: string,
  valores: { carga: number; reps: number },
  db = banco,
): Promise<void> {
  await db.series.update(serieId, valores)
}

export async function apagarSerie(serieId: string, db = banco): Promise<void> {
  await db.series.delete(serieId)
}

export async function irPara(sessaoId: string, atual: number, db = banco): Promise<void> {
  await db.sessoes.update(sessaoId, { atual })
}

export async function encerrarDescanso(sessaoId: string, db = banco): Promise<void> {
  await db.sessoes.update(sessaoId, { descansoAte: null })
}

/** Troca só neste treino. As séries já feitas do item são descartadas. */
export async function trocarNaSessao(
  sessaoId: string,
  itemId: string,
  exercicioId: string,
  db = banco,
): Promise<void> {
  await db.transaction('rw', db.sessoes, db.series, async () => {
    const sessao = await db.sessoes.get(sessaoId)
    if (!sessao) return
    const novo = buscarExercicio(exercicioId)
    const itens = sessao.itens.map((item) =>
      item.id === itemId ? trocarExercicio(item, novo) : item,
    )
    await db.sessoes.update(sessaoId, { itens })
    await db.series
      .where('sessaoId')
      .equals(sessaoId)
      .and((serie) => serie.itemId === itemId)
      .delete()
  })
}

/** Corrige qual exercício foi feito em um treino, sem perder as séries. */
export async function corrigirExercicio(
  sessaoId: string,
  itemId: string,
  exercicioId: string,
  db = banco,
): Promise<void> {
  await db.transaction('rw', db.sessoes, db.series, async () => {
    const sessao = await db.sessoes.get(sessaoId)
    if (!sessao) return
    const novo = buscarExercicio(exercicioId)
    const itens = sessao.itens.map((item) =>
      item.id === itemId ? trocarExercicio(item, novo) : item,
    )
    await db.sessoes.update(sessaoId, { itens })
    await db.series
      .where('sessaoId')
      .equals(sessaoId)
      .and((serie) => serie.itemId === itemId)
      .modify({ exercicioId })
  })
}

const FOLGA_NO_FIM = 10 * 60 * 1000

/**
 * Encerra o treino. Se ele ficou aberto e esquecido, a duração vai só até pouco
 * depois da última série. Um treino sem nenhuma série é descartado.
 */
export async function finalizarSessao(sessaoId: string, db = banco): Promise<void> {
  await db.transaction('rw', db.sessoes, db.series, async () => {
    const series = await db.series.where('sessaoId').equals(sessaoId).toArray()
    if (series.length === 0) {
      await db.sessoes.delete(sessaoId)
      return
    }
    const ultima = Math.max(...series.map((serie) => serie.feitaEm))
    await db.sessoes.update(sessaoId, {
      fim: Math.min(Date.now(), ultima + FOLGA_NO_FIM),
      aberta: 0,
      descansoAte: null,
    })
  })
}

export async function apagarSessao(sessaoId: string, db = banco): Promise<void> {
  await db.transaction('rw', db.sessoes, db.series, async () => {
    await db.series.where('sessaoId').equals(sessaoId).delete()
    await db.sessoes.delete(sessaoId)
  })
}

/**
 * Séries do último treino em que o exercício apareceu. Em máquinas e polias,
 * só considera a mesma academia.
 */
export async function ultimasSeries(
  exercicioId: string,
  academiaId: string,
  ignorarSessao: string | null,
  db = banco,
): Promise<Serie[]> {
  const portatil = cargaPortatil(buscarExercicio(exercicioId))
  const series = await db.series.where('exercicioId').equals(exercicioId).toArray()
  const validas = series
    .filter((serie) => serie.sessaoId !== ignorarSessao)
    .filter((serie) => portatil || serie.academiaId === academiaId)
    .sort((a, b) => b.feitaEm - a.feitaEm)
  const recente = validas[0]?.sessaoId
  return validas.filter((serie) => serie.sessaoId === recente).sort((a, b) => a.ordem - b.ordem)
}
