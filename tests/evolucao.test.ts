import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { gerarBackup, lerBackup } from '../src/dados/backup'
import { Banco, comecarCom } from '../src/dados/banco'
import { salvarCorpo } from '../src/dados/corpo'
import { academiasDeExemplo, treinosDeExemplo } from '../src/dados/exemplo'
import { buscarExercicio } from '../src/dominio/catalogo'
import {
  horaDeMedir,
  marcasDoEixo,
  pontosDoCorpo,
  pontosDoExercicio,
  resumirExercicios,
  treinosPorSemana,
} from '../src/dominio/evolucao'
import { formatarData, formatarSeries } from '../src/dominio/formato'
import type { Serie, Sessao } from '../src/dominio/tipos'

const sessao = (id: string, data: string, extra: Partial<Sessao> = {}): Sessao => ({
  id,
  treinoId: 'ombros',
  nome: 'Ombros',
  cor: 'azul',
  academiaId: 'praia',
  academiaNome: 'Praia',
  data,
  inicio: new Date(`${data}T07:30:00`).getTime(),
  fim: new Date(`${data}T08:15:00`).getTime(),
  aberta: 0,
  itens: [],
  atual: 0,
  descansoAte: null,
  ...extra,
})
let numero = 0
const serie = (sessaoId: string, exercicioId: string, carga: number, reps: number): Serie => ({
  id: `s${numero++}`,
  sessaoId,
  itemId: 'i',
  exercicioId,
  academiaId: 'praia',
  ordem: numero,
  carga,
  reps,
  feitaEm: numero,
})

describe('evolução dos exercícios', () => {
  const sessoes = [
    sessao('b', '2026-12-15'),
    sessao('a', '2026-12-08'),
    sessao('c', '2026-12-22', { academiaId: 'principal' }),
    sessao('aberta', '2026-12-23', { fim: null, aberta: 1 }),
  ]

  it('mostra a maior carga de cada treino, em ordem de data', () => {
    const series = [
      serie('a', 'rosca-alternada', 10, 12),
      serie('a', 'rosca-alternada', 12, 8),
      serie('b', 'rosca-alternada', 12, 10),
      serie('c', 'rosca-alternada', 14, 10),
      serie('aberta', 'rosca-alternada', 40, 1),
    ]
    const pontos = pontosDoExercicio(buscarExercicio('rosca-alternada'), sessoes, series, 'praia')
    expect(pontos.map((p) => [p.data, p.valor])).toEqual([
      ['2026-12-08', 12],
      ['2026-12-15', 12],
      ['2026-12-22', 14],
    ])
  })

  it('não mistura máquinas de academias diferentes', () => {
    const series = [serie('a', 'triceps-corda', 20, 12), serie('c', 'triceps-corda', 45, 12)]
    const polia = buscarExercicio('triceps-corda')
    expect(pontosDoExercicio(polia, sessoes, series, 'praia').map((p) => p.valor)).toEqual([20])
    const [resumo] = resumirExercicios(sessoes, series)
    expect(resumo?.academiaId).toBe('principal')
    expect(resumo?.pontos.map((p) => p.valor)).toEqual([45])
  })

  it('usa segundos na prancha e ignora itens sem contagem', () => {
    const series = [
      serie('a', 'prancha', 0, 25),
      serie('a', 'prancha', 0, 30),
      serie('a', 'bicicleta', 0, 1),
    ]
    const resumo = resumirExercicios(sessoes, series)
    expect(resumo.map((r) => [r.exercicio.id, r.pontos[0]?.valor])).toEqual([['prancha', 30]])
  })
})

describe('treinos por semana', () => {
  it('inclui semanas vazias e deixa a rotina diária de fora', () => {
    const semanas = treinosPorSemana(
      [
        sessao('a', '2026-12-07'),
        sessao('b', '2026-12-13'),
        sessao('c', '2026-12-22'),
        sessao('d', '2026-12-22', { treinoId: 'noite' }),
      ],
      treinosDeExemplo(),
      new Date(2026, 11, 23),
      3,
    )
    expect(semanas.map((s) => [s.inicio, s.sessoes.length])).toEqual([
      ['2026-12-07', 2],
      ['2026-12-14', 0],
      ['2026-12-21', 1],
    ])
  })

  it('começa na semana do primeiro treino', () => {
    const semanas = (sessoes: Sessao[]) =>
      treinosPorSemana(sessoes, treinosDeExemplo(), new Date(2026, 11, 23), 12).map((s) => s.inicio)
    expect(semanas([sessao('a', '2026-12-23')])).toEqual(['2026-12-21'])
    expect(semanas([sessao('a', '2026-12-10')])).toEqual(['2026-12-07', '2026-12-14', '2026-12-21'])
    expect(semanas([sessao('a', '2026-01-05')])).toHaveLength(12)
    expect(semanas([])).toEqual(['2026-12-21'])
  })
})

describe('corpo', () => {
  it('lembra de medir após quatro semanas, sem contar o peso', () => {
    const registros = [
      { id: '2026-12-01', valores: { cintura: 90 } },
      { id: '2026-12-20', valores: { peso: 82 } },
    ]
    expect(horaDeMedir(registros, new Date(2026, 11, 28))).toBe(false)
    expect(horaDeMedir(registros, new Date(2026, 11, 29))).toBe(true)
    expect(horaDeMedir([{ id: '2026-01-01', valores: { peso: 82 } }], new Date())).toBe(false)
    expect(pontosDoCorpo(registros, 'peso')).toEqual([{ data: '2026-12-20', valor: 82 }])
  })

  it('apaga o dia que ficou sem valores', async () => {
    const db = new Banco('corpo')
    await salvarCorpo('2026-12-23', { peso: 82.4 }, db)
    await salvarCorpo('2026-12-23', { peso: undefined }, db)
    expect(await db.corpo.count()).toBe(0)
    await db.delete()
  })
})

describe('textos', () => {
  it('junta séries de mesma carga sem esconder quando ela muda', () => {
    const rosca = buscarExercicio('rosca-alternada')
    const feitas = [
      { carga: 12, reps: 10 },
      { carga: 12, reps: 9 },
      { carga: 14, reps: 8 },
    ]
    expect(formatarSeries(feitas, rosca)).toBe('12 kg × 10, 9, 14 kg × 8')
    expect(formatarSeries([{ carga: 0, reps: 30 }], buscarExercicio('prancha'))).toBe('30 s')
  })

  it('mostra o ano só quando a data não é deste ano', () => {
    const ano = new Date().getFullYear()
    expect(formatarData(`${ano}-03-05`)).toMatch(/, 5 de mar$/)
    expect(formatarData(`${ano - 1}-03-05`)).toBe(`5 de mar de ${ano - 1}`)
  })
})

describe('marcas do eixo', () => {
  it.each([[[14, 18]], [[82.4, 82.9]], [[20, 20]], [[0, 0]], [[60, 180]], [[7.5]]])(
    'cobre %j com poucas marcas',
    (valores) => {
      const marcas = marcasDoEixo(valores)
      expect(marcas[0]).toBeLessThanOrEqual(Math.min(...valores))
      expect(marcas.at(-1)).toBeGreaterThanOrEqual(Math.max(...valores))
      expect(marcas.length).toBeGreaterThanOrEqual(3)
      expect(marcas.length).toBeLessThanOrEqual(4)
    },
  )
})

describe('dados da versão anterior', () => {
  it('continuam lá depois de atualizar o app', async () => {
    const antigo = new Dexie('atualizacao')
    antigo.version(1).stores({
      academias: 'id',
      treinos: 'id, ordem',
      trocas: '[academiaId+itemId], academiaId',
      sessoes: 'id, data, aberta, treinoId',
      series: 'id, sessaoId, exercicioId',
      ajustes: 'id',
    })
    await antigo.table('sessoes').add(sessao('a', '2026-12-22', { fim: null, aberta: 1 }))
    await antigo.table('series').add(serie('a', 'rosca-alternada', 12, 10))
    antigo.close()

    const db = new Banco('atualizacao')
    expect(await db.sessoes.where('aberta').equals(1).count()).toBe(1)
    expect((await db.series.toArray())[0]?.carga).toBe(12)
    expect(await db.corpo.count()).toBe(0)
    await db.delete()
  })

  it('aceita o arquivo exportado antes de existir peso e medidas', async () => {
    const db = new Banco('arquivo-antigo')
    await comecarCom(academiasDeExemplo(), treinosDeExemplo(), db)
    const { corpo: _, ...antigo } = await gerarBackup(db)
    expect(lerBackup(JSON.stringify({ ...antigo, versao: 1 })).corpo).toEqual([])
    const errado = { ...antigo, corpo: [{ id: '2026-12-23', valores: { peso: 'x' } }] }
    expect(() => lerBackup(JSON.stringify(errado))).toThrow('danificado')
    await db.delete()
  })
})
