import 'fake-indexeddb/auto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { gerarBackup } from '../src/dados/backup'
import { Banco, comecarCom } from '../src/dados/banco'
import { academiasDeExemplo, treinosDeExemplo } from '../src/dados/exemplo'
import { apagarSessao, concluirSerie, finalizarSessao, iniciarSessao } from '../src/dados/sessao'
import {
  ligarComEsteAparelho,
  ligarRestaurando,
  type Nuvem,
  sincronizar,
} from '../src/dados/sincronizar'
import type { Academia, Treino } from '../src/dominio/tipos'
import { como, criarPessoa, criarPostgres, nuvemDe } from './postgres'

let pg: PGlite
let db: Banco
let novo: Banco
let nuvem: Nuvem
let pessoa: string
let contador = 0

beforeAll(async () => {
  pg = await criarPostgres()
})
afterAll(() => pg.close())
beforeEach(async () => {
  contador++
  pessoa = crypto.randomUUID()
  await criarPessoa(pg, pessoa)
  nuvem = nuvemDe(pg, pessoa)
  db = new Banco(`celular-${contador}`)
  novo = new Banco(`novo-${contador}`)
  await comecarCom(academiasDeExemplo(), treinosDeExemplo(), db)
})
afterEach(async () => {
  await db.delete()
  await novo.delete()
})

async function treinar(carga = 20, banco = db) {
  const treino = (await banco.treinos.get('ombros')) as Treino
  const praia = (await banco.academias.get('praia')) as Academia
  const id = await iniciarSessao(treino, praia, [], banco)
  await concluirSerie(id, 'om-1', { carga, reps: 10 }, banco)
  await finalizarSessao(id, banco)
  return id
}

const semHora = async (banco: Banco) => {
  const { geradoEm: _, ...dados } = await gerarBackup(banco)
  return dados
}

/** Conta os envios e permite derrubar a conexão em um deles. */
function vigiar(base: Nuvem, falharNo = Number.POSITIVE_INFINITY) {
  const envios: { registros: number; apagados: number }[] = []
  const vigiada: Nuvem = {
    ...base,
    enviar: async (aparelho, registros, apagados) => {
      if (envios.length + 1 === falharNo) {
        envios.push({ registros: 0, apagados: 0 })
        throw new TypeError('Failed to fetch')
      }
      envios.push({ registros: registros.length, apagados: apagados.length })
      return base.enviar(aparelho, registros, apagados)
    },
  }
  return { nuvem: vigiada, envios }
}

describe('backup na nuvem', () => {
  it('traz tudo de volta depois de apagar o app', async () => {
    await treinar()
    await db.corpo.put({ id: '2026-12-23', valores: { peso: 82.4, cintura: 90 } })
    await db.trocas.put({ academiaId: 'praia', itemId: 'om-1', exercicioId: 'elevacao-lateral' })
    await ligarComEsteAparelho(nuvem, db)

    await ligarRestaurando(nuvem, novo)
    expect(await semHora(novo)).toEqual(await semHora(db))
    // O aparelho restaurado já está em dia, sem reenviar nada.
    expect(await sincronizar(nuvem, novo)).toBe('em-dia')
  })

  it('envia só o que mudou, inclusive o que foi apagado', async () => {
    const id = await treinar()
    await ligarComEsteAparelho(nuvem, db)
    const { nuvem: vigiada, envios } = vigiar(nuvem)
    expect(await sincronizar(vigiada, db)).toBe('em-dia')

    await treinar(22)
    expect(await sincronizar(vigiada, db)).toBe('enviado')
    await apagarSessao(id, db)
    await sincronizar(vigiada, db)
    expect(envios).toEqual([
      { registros: 2, apagados: 0 },
      { registros: 0, apagados: 2 },
    ])
    expect((await nuvem.situacao()).treinos).toBe(1)
  })

  it('continua de onde parou quando a internet cai no meio', async () => {
    await db.series.bulkAdd(
      Array.from({ length: 900 }, (_, i) => ({
        id: `serie-${i}`,
        sessaoId: 's',
        itemId: 'om-1',
        exercicioId: 'elevacao-lateral',
        academiaId: 'praia',
        ordem: 0,
        carga: 8,
        reps: 12,
        feitaEm: i,
      })),
    )
    const queda = vigiar(nuvem, 2)
    await expect(ligarComEsteAparelho(queda.nuvem, db)).rejects.toThrow('Failed to fetch')
    expect((await nuvem.situacao()).registros).toBe(400)

    const volta = vigiar(nuvem)
    expect(await sincronizar(volta.nuvem, db)).toBe('enviado')
    expect(volta.envios.map((e) => e.registros)).toEqual([400, 109])
    await ligarRestaurando(nuvem, novo)
    expect(await novo.series.count()).toBe(900)
  })

  it('pausa o celular antigo quando outro assume', async () => {
    await treinar()
    await ligarComEsteAparelho(nuvem, db)
    await ligarRestaurando(nuvem, novo)
    await treinar(30, novo)
    await sincronizar(nuvem, novo)

    await db.sessoes.clear()
    expect(await sincronizar(nuvem, db)).toBe('pausado')
    expect((await nuvem.situacao()).treinos).toBe(2)
    expect((await db.ligacao.get('ligacao'))?.pausada).toBe(true)
  })

  it('não toca no aparelho se o backup estiver incompleto', async () => {
    await treinar()
    const antes = await semHora(db)
    await expect(ligarRestaurando(nuvem, db)).rejects.toThrow('incompleto')
    expect(await semHora(db)).toEqual(antes)
    expect(await db.ligacao.count()).toBe(0)
  })

  it('não envia nada enquanto estiver desligado', async () => {
    const { nuvem: vigiada, envios } = vigiar(nuvem)
    expect(await sincronizar(vigiada, db)).toBe('desligado')
    expect(envios).toHaveLength(0)
  })
})

describe('permissões no banco', () => {
  it('uma pessoa não lê nem altera os dados de outra', async () => {
    await treinar()
    await ligarComEsteAparelho(nuvem, db)
    const total = (await nuvem.situacao()).registros

    const intrusa = crypto.randomUUID()
    await criarPessoa(pg, intrusa)
    expect((await nuvemDe(pg, intrusa).situacao()).registros).toBe(0)
    expect(await nuvemDe(pg, intrusa).baixar()).toEqual([])
    expect(await como(pg, intrusa, 'select * from public.registros')).toEqual([])
    await como(pg, intrusa, 'delete from public.registros')
    await como(pg, intrusa, `update public.registros set dados = '{}'`)
    await expect(
      como(
        pg,
        intrusa,
        `insert into public.registros (dono, tabela, id, dados) values ($1, 'corpo', 'x', '{}')`,
        [pessoa],
      ),
    ).rejects.toThrow('row-level security')
    expect((await nuvem.situacao()).registros).toBe(total)
  })

  it('sem entrar na conta, nada responde', async () => {
    for (const sql of [
      'select * from public.registros',
      'select * from public.aparelhos',
      'select public.situacao()',
      'select public.baixar()',
      `select public.ligar('${crypto.randomUUID()}', true)`,
      `select public.enviar('${crypto.randomUUID()}', '[]', '[]')`,
    ]) {
      await expect(como(pg, null, sql)).rejects.toThrow('permission denied')
    }
  })
})
