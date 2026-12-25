import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gerarBackup, lerBackup, restaurarBackup } from '../src/dados/backup'
import { Banco, comecarCom } from '../src/dados/banco'
import { academiasDeExemplo, treinosDeExemplo } from '../src/dados/exemplo'
import {
  apagarAcademia,
  escolherTroca,
  mudarAcademia,
  novoItem,
  salvarTreino,
} from '../src/dados/plano'
import * as sessoes from '../src/dados/sessao'
import type { Academia, Treino } from '../src/dominio/tipos'

let db: Banco
let contador = 0

beforeEach(async () => {
  db = new Banco(`teste-${contador++}`)
  await comecarCom(academiasDeExemplo(), treinosDeExemplo(), db)
})
afterEach(() => db.delete())

async function iniciar(treinoId = 'ombros', academiaId = 'praia') {
  const treino = (await db.treinos.get(treinoId)) as Treino
  const academia = (await db.academias.get(academiaId)) as Academia
  return sessoes.iniciarSessao(treino, academia, [], db)
}
const concluir = (id: string, itemId: string, carga = 14, reps = 11) =>
  sessoes.concluirSerie(id, itemId, { carga, reps }, db)

describe('sessão', () => {
  it('guarda os exercícios já trocados e não duplica um treino aberto', async () => {
    const id = await iniciar()
    expect((await db.sessoes.get(id))?.itens[0]?.exercicioId).toBe('desenvolvimento-halteres')
    expect(await iniciar('pernas')).toBe(id)
  })

  it('inicia o descanso e avança ao completar o exercício', async () => {
    const id = await iniciar()
    await concluir(id, 'om-1')
    const depois = await db.sessoes.get(id)
    expect(depois?.atual).toBe(0)
    expect(depois?.descansoAte).toBeGreaterThan(Date.now() + 80_000)
    await concluir(id, 'om-1')
    await concluir(id, 'om-1')
    expect((await db.sessoes.get(id))?.atual).toBe(1)
  })

  it('ignora toques além das séries planejadas', async () => {
    const id = await iniciar()
    await Promise.all(Array.from({ length: 6 }, () => concluir(id, 'om-1')))
    expect(await db.series.count()).toBe(3)
  })

  it('reaproveita a posição de uma série apagada', async () => {
    const id = await iniciar()
    await concluir(id, 'om-1', 10)
    await concluir(id, 'om-1', 12)
    const primeira = (await db.series.toArray()).find((s) => s.ordem === 0)
    await sessoes.apagarSerie(primeira?.id ?? '', db)
    await concluir(id, 'om-1', 14)
    const cargas = (await db.series.toArray()).sort((a, b) => a.ordem - b.ordem).map((s) => s.carga)
    expect(cargas).toEqual([14, 12])
  })

  it('mudar o plano não altera treinos antigos', async () => {
    const id = await iniciar()
    await concluir(id, 'om-1')
    await sessoes.finalizarSessao(id, db)
    await db.treinos.update('ombros', { nome: 'Outro', itens: [] })
    expect(await db.sessoes.get(id)).toMatchObject({ nome: 'Ombros, braços e core', aberta: 0 })
    expect((await db.sessoes.get(id))?.itens).toHaveLength(7)
  })
})

describe('última carga', () => {
  it('vale em qualquer academia para halteres, e só na mesma para polia', async () => {
    const id = await iniciar('ombros', 'praia')
    await concluir(id, 'om-4', 10)
    await concluir(id, 'om-5', 20)
    await sessoes.finalizarSessao(id, db)
    const cargas = async (exercicio: string, academia: string) =>
      (await sessoes.ultimasSeries(exercicio, academia, null, db)).map((s) => s.carga)
    expect(await cargas('rosca-alternada', 'principal')).toEqual([10])
    expect(await cargas('triceps-corda', 'principal')).toEqual([])
    expect(await cargas('triceps-corda', 'praia')).toEqual([20])
  })
})

describe('corrigir um treino feito', () => {
  it('muda o exercício e leva as cargas junto', async () => {
    const id = await iniciar()
    await concluir(id, 'om-1', 40, 12)
    await concluir(id, 'om-2', 8, 15)
    await sessoes.finalizarSessao(id, db)
    await sessoes.corrigirExercicio(id, 'om-1', 'desenvolvimento-maquina', db)

    const itens = (await db.sessoes.get(id))?.itens
    expect(itens?.[0]?.exercicioId).toBe('desenvolvimento-maquina')
    expect(itens?.[1]?.exercicioId).toBe('elevacao-lateral')
    const ultimas = (exercicio: string) => sessoes.ultimasSeries(exercicio, 'praia', null, db)
    expect(await ultimas('desenvolvimento-maquina')).toMatchObject([{ carga: 40, reps: 12 }])
    expect(await ultimas('desenvolvimento-halteres')).toEqual([])
    expect(await ultimas('elevacao-lateral')).toMatchObject([{ carga: 8, reps: 15 }])
  })
})

describe('backup', () => {
  it('restaura tudo em outro aparelho', async () => {
    const id = await iniciar()
    await concluir(id, 'om-1')
    const arquivo = JSON.stringify(await gerarBackup(db))
    const outro = new Banco('outro-aparelho')
    await restaurarBackup(lerBackup(arquivo), outro)
    const { geradoEm: _a, ...copia } = await gerarBackup(outro)
    const { geradoEm: _b, ...original } = await gerarBackup(db)
    expect(copia).toEqual(original)
    await outro.delete()
  })

  it('recusa arquivos errados, danificados ou de versão futura', async () => {
    const bom = await gerarBackup(db)
    expect(() => lerBackup('oi')).toThrow('não é um backup')
    expect(() => lerBackup('{"a":1}')).toThrow('não é um backup')
    expect(() => lerBackup(JSON.stringify({ ...bom, versao: 99 }))).toThrow('versão mais nova')
    expect(() => lerBackup(JSON.stringify({ ...bom, series: [{ id: 'x' }] }))).toThrow('danificado')
    const ajustes = { ...bom.ajustes, academiaAtual: 'sumiu' }
    expect(() => lerBackup(JSON.stringify({ ...bom, ajustes }))).toThrow('danificado')
  })

  it('mantém os dados atuais se a restauração falhar no meio', async () => {
    const backup = await gerarBackup(db)
    const repetido = backup.treinos[0] as Treino
    const quebrado = { ...backup, treinos: [repetido, repetido] }
    await expect(restaurarBackup(quebrado, db)).rejects.toThrow()
    expect(await db.treinos.count()).toBe(6)
    expect(await db.academias.count()).toBe(2)
  })
})

describe('plano e academias', () => {
  it('não perde mudanças feitas em sequência na academia', async () => {
    await Promise.all([
      mudarAcademia(
        'praia',
        (a) => ({ equipamentos: a.equipamentos.filter((e) => e !== 'polia') }),
        db,
      ),
      mudarAcademia(
        'praia',
        (a) => ({ equipamentos: a.equipamentos.filter((e) => e !== 'barra') }),
        db,
      ),
    ])
    const praia = await db.academias.get('praia')
    expect(praia?.equipamentos).not.toContain('polia')
    expect(praia?.equipamentos).not.toContain('barra')
  })

  it('esquece a troca quando o exercício do plano muda', async () => {
    const treino = await db.treinos.get('superior-1')
    const praia = await db.academias.get('praia')
    const [item, outro] = treino?.itens ?? []
    if (!treino || !praia || !item || !outro) throw new Error('exemplo incompleto')
    await escolherTroca(praia, item, 'flexao', db)
    await escolherTroca(praia, outro, 'puxada-triangulo', db)

    const itens = treino.itens.map((i) =>
      i.id === item.id ? { ...i, exercicioId: 'supino-barra' } : i,
    )
    await salvarTreino({ ...treino, itens }, db)
    expect((await db.trocas.toArray()).map((troca) => troca.itemId)).toEqual([outro.id])
  })

  it('volta ao plano quando o aparelho acabou de ser confirmado', async () => {
    const antes = (await db.academias.get('praia')) as Academia
    const item = (await db.treinos.get('ombros'))?.itens[0]
    if (!item) throw new Error('O treino de exemplo mudou')
    await escolherTroca(antes, item, 'elevacao-lateral', db)
    await mudarAcademia(
      'praia',
      ({ equipamentos }) => ({ equipamentos: [...equipamentos, 'maquina-ombro'] }),
      db,
    )
    await escolherTroca(antes, item, item.exercicioId, db)
    expect(await db.trocas.count()).toBe(0)
  })

  it('já inclui "por lado" nos exercícios feitos de um lado por vez', () => {
    expect(novoItem('pallof').porLado).toBe(true)
    expect(novoItem('leg-press')).not.toHaveProperty('porLado')
  })

  it('nunca apaga a última academia', async () => {
    await apagarAcademia('principal', db)
    expect((await db.ajustes.get('ajustes'))?.academiaAtual).toBe('praia')
    await apagarAcademia('praia', db)
    expect(await db.academias.count()).toBe(1)
  })
})

describe('encerrar treino', () => {
  it('descarta um treino sem nenhuma série', async () => {
    const id = await iniciar()
    await sessoes.finalizarSessao(id, db)
    expect(await db.sessoes.count()).toBe(0)
  })

  it('não conta as horas de um treino esquecido aberto', async () => {
    const id = await iniciar()
    await concluir(id, 'om-1')
    const cincoHorasAtras = Date.now() - 5 * 60 * 60 * 1000
    await db.series.toCollection().modify({ feitaEm: cincoHorasAtras })
    await sessoes.finalizarSessao(id, db)
    const fim = (await db.sessoes.get(id))?.fim ?? 0
    expect(fim).toBeLessThan(Date.now() - 4 * 60 * 60 * 1000)
  })
})
