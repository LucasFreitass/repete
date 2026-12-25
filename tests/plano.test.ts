import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gerarBackup, lerBackup } from '../src/dados/backup'
import { Banco, comecarCom } from '../src/dados/banco'
import { academiasDeExemplo, treinosABC, treinosDeExemplo } from '../src/dados/exemplo'
import { trocarPlano, usarProposta, voltarAoPlanoAnterior } from '../src/dados/plano'
import { buscarExercicio } from '../src/dominio/catalogo'
import {
  compararPlanos,
  escreverPedidoDePlano,
  lerResposta,
  type PedidoDePlano,
  type PlanoProposto,
} from '../src/dominio/plano'
import type { Academia } from '../src/dominio/tipos'
import { resolverTreino } from '../src/dominio/trocas'

const [principal, praia] = academiasDeExemplo()

const pedido: PedidoDePlano = {
  respostas: {
    objetivo: 'musculo',
    dias: 3,
    minutos: 45,
    texto: 'Quero mais costas',
    cuidados: true,
  },
  academia: principal,
  cuidarLombar: false,
  orientacoes: [],
}

const resposta = {
  resumo: 'Três dias, com mais costas.',
  treinos: [
    {
      nome: 'Pernas',
      dia: 5,
      aquecimento: '5 min de bicicleta.',
      exercicios: [
        { codigo: 'leg-press', series: 3, min: 10, max: 12, descanso: 90 },
        { codigo: 'afundo', series: 3, min: 10, max: 10, descanso: 60 },
        { codigo: 'bicicleta', alvo: '10 min' },
      ],
    },
    {
      nome: 'Costas',
      dia: 1,
      exercicios: [{ codigo: 'puxada-frontal', series: 4, min: 8, max: 12, descanso: 90 }],
    },
  ],
}
const comoTexto = (dados: object) =>
  `Aqui está!\n\n\`\`\`json\n${JSON.stringify(dados, null, 2)}\n\`\`\`\n\nQuer mudar algo?`

describe('pedido do plano', () => {
  it('leva as respostas, os esportes e só os exercícios que a academia permite', () => {
    const texto = escreverPedidoDePlano({
      ...pedido,
      academia: { ...praia, jogos: [{ nome: 'Vôlei', diaSemana: 5 }] },
    })
    expect(texto).toContain('Objetivo: ganhar músculo')
    expect(texto).toContain('Dias de treino por semana: 3')
    expect(texto).toContain('Priorizar ou evitar: Quero mais costas')
    expect(texto).toContain('Outros esportes na semana: Vôlei (sexta)')
    expect(texto).toContain('leg-press | Leg press 45° | Pernas | repetições com carga')
    expect(texto).not.toContain('desenvolvimento-maquina |')
  })

  it('só leva os cuidados com a opção ligada', () => {
    const pessoal = {
      ...pedido,
      cuidarLombar: true,
      orientacoes: [{ titulo: 'Sono', texto: 'Dormir oito horas.' }],
    }
    expect(escreverPedidoDePlano(pessoal)).toContain('Cuido da lombar')
    expect(escreverPedidoDePlano(pessoal)).toContain('Sono: Dormir oito horas.')
    const sem = escreverPedidoDePlano({
      ...pessoal,
      respostas: { ...pessoal.respostas, cuidados: false },
    })
    expect(sem).not.toContain('Cuido da lombar')
    expect(sem).not.toContain('Dormir oito horas')
  })

  it('no ajuste, leva o plano atual em um formato que o app volta a ler', () => {
    const { plano } = lerResposta(JSON.stringify(resposta))
    const texto = escreverPedidoDePlano({
      ...pedido,
      ajuste: { plano, texto: 'Troca o leg press' },
    })
    expect(texto).toContain('O que eu quero mudar: Troca o leg press')
    const enviado = texto.match(/```json\n([\s\S]*?)\n```/)?.[1] ?? ''
    expect(lerResposta(enviado).plano).toEqual(plano)
  })
})

describe('resposta da IA', () => {
  it('lê o plano no meio da conversa e marca o que é por lado', () => {
    const { plano, desconhecidos } = lerResposta(comoTexto(resposta))
    expect(desconhecidos).toEqual([])
    expect(plano.treinos.map(({ nome, diaSemana }) => [nome, diaSemana])).toEqual([
      ['Costas', 1],
      ['Pernas', 5],
    ])
    const [legPress, afundo, bicicleta] = plano.treinos[1]?.itens ?? []
    expect(legPress).toEqual({
      exercicioId: 'leg-press',
      series: 3,
      min: 10,
      max: 12,
      descanso: 90,
    })
    expect(afundo?.porLado).toBe(true)
    expect(bicicleta?.alvo).toBe('10 min')
  })

  it('aceita sem bloco de código, com aspas trocadas e vírgula sobrando', () => {
    const solto = `Claro: ${JSON.stringify(resposta).replace(/"/g, '”').replace(/\]\}$/, ',]}')} Bom treino!`
    expect(lerResposta(solto).plano.treinos).toHaveLength(2)
  })

  it('reconhece pelo nome, aceita o dia por extenso e avisa o que não existe', () => {
    const { plano, desconhecidos } = lerResposta(
      JSON.stringify({
        treinos: [
          {
            nome: 'A',
            dia: 'quarta-feira',
            exercicios: [
              { nome: 'Remada baixa sentada', series: 3, min: 10, max: 12, descanso: 60 },
              { codigo: 'agachamento-livre', series: 3, min: 10, max: 12, descanso: 60 },
            ],
          },
          { nome: 'B', exercicios: [{ codigo: 'prancha', series: 3, min: 20, max: 30 }] },
          { nome: 'Vazio', dia: 2, exercicios: [{ codigo: 'nada' }] },
        ],
      }),
    )
    expect(plano.treinos.map(({ nome, diaSemana }) => [nome, diaSemana])).toEqual([
      ['B', 1],
      ['A', 3],
    ])
    expect(plano.treinos[1]?.itens[0]?.exercicioId).toBe('remada-baixa')
    expect(desconhecidos).toEqual(['agachamento-livre', 'nada'])
  })

  it('explica o que houve quando não dá para ler', () => {
    expect(() => lerResposta(escreverPedidoDePlano(pedido))).toThrow('Este é o pedido')
    expect(() => lerResposta('Não posso ajudar com isso.')).toThrow('Não achei um plano')
    expect(() => lerResposta(JSON.stringify(resposta).slice(0, 200))).toThrow('cortada')
    expect(() => lerResposta('{"treinos": []}')).toThrow('sem treinos')
    expect(lerResposta('{"resumo": "Faltou o objetivo.", "treinos": []}').plano).toEqual({
      resumo: 'Faltou o objetivo.',
      treinos: [],
    })
  })
})

describe('comparar propostas', () => {
  const { plano } = lerResposta(JSON.stringify(resposta))
  const [costas, pernas] = plano.treinos as [
    PlanoProposto['treinos'][0],
    PlanoProposto['treinos'][0],
  ]

  it('mostra só o que mudou, mesmo com outro dia ou outro nome', () => {
    const depois: PlanoProposto = {
      resumo: '',
      treinos: [
        { ...costas, diaSemana: 2 },
        { ...pernas, itens: pernas.itens.slice(1) },
        { ...costas, nome: 'Braços', diaSemana: 6 },
      ],
    }
    const mudancas = compararPlanos(plano, depois)
    expect(mudancas.map(({ treino, tipo, antes }) => [treino.nome, tipo, antes])).toEqual([
      ['Costas', 'muda', ['antes: segunda']],
      ['Pernas', 'muda', []],
      ['Braços', 'novo', []],
    ])
    expect(mudancas[1]?.mudancas.find(({ tipo }) => tipo === 'sai')?.exercicio.id).toBe('leg-press')
    expect(compararPlanos(plano, { resumo: '', treinos: [pernas] }).at(-1)?.tipo).toBe('sai')
    expect(compararPlanos(plano, plano).every(({ tipo }) => tipo === 'igual')).toBe(true)
  })
})

describe('plano ABC', () => {
  it('cabe na semana, repetido ou não, e concorda com o catálogo', () => {
    expect(treinosABC().map(({ diaSemana }) => diaSemana)).toEqual([1, 3, 5])
    const seis = treinosABC(true)
    expect(seis.map(({ diaSemana }) => diaSemana)).toEqual([1, 2, 3, 4, 5, 6])
    const ids = seis.flatMap((treino) => [treino.id, ...treino.itens.map(({ id }) => id)])
    expect(new Set(ids).size).toBe(ids.length)
    for (const { exercicioId, porLado } of seis.flatMap(({ itens }) => itens)) {
      expect(porLado, exercicioId).toBe(buscarExercicio(exercicioId).umLadoPorVez)
    }
  })

  it('funciona quase inteiro só com halteres e banco', () => {
    const casa: Academia = { ...principal, equipamentos: ['halteres', 'banco'] }
    const fora = treinosABC()
      .flatMap((treino) => resolverTreino(treino, casa, []))
      .filter(({ motivo }) => motivo === 'indisponivel')
    expect(fora.map(({ original }) => original.id)).toEqual(['extensora'])
  })
})

describe('trocar de plano', () => {
  let db: Banco
  let numero = 0
  beforeEach(async () => {
    db = new Banco(`plano-${numero++}`)
    await comecarCom(academiasDeExemplo(), treinosDeExemplo(), db)
  })
  afterEach(() => db.delete())
  const nomes = async () => (await db.treinos.orderBy('ordem').toArray()).map(({ nome }) => nome)

  it('guarda o anterior com as trocas e deixa ir e voltar', async () => {
    const antes = await nomes()
    const troca = { academiaId: 'praia', itemId: 'om-1', exercicioId: 'desenvolvimento-halteres' }
    const diario = (await db.treinos.toArray()).find(({ diaSemana }) => diaSemana === null)
    const trocaDiaria = { ...troca, itemId: diario?.itens[0]?.id ?? '' }
    await db.trocas.bulkAdd([troca, trocaDiaria])
    const { plano } = lerResposta(JSON.stringify(resposta))
    await usarProposta(plano, db)
    // O treino de todos os dias não é da IA, então continua.
    expect(await nomes()).toEqual(['Costas', 'Pernas', 'Mobilidade da noite'])
    expect(await db.trocas.toArray()).toEqual([trocaDiaria])

    await voltarAoPlanoAnterior(db)
    expect(await nomes()).toEqual(antes)
    expect(await db.trocas.count()).toBe(2)
    await voltarAoPlanoAnterior(db)
    expect(await nomes()).toEqual(['Costas', 'Pernas', 'Mobilidade da noite'])
  })

  it('leva o plano anterior no backup e recusa se ele estiver danificado', async () => {
    await trocarPlano({ treinos: treinosABC(), trocas: [] }, db)
    const backup = await gerarBackup(db)
    const lido = lerBackup(JSON.stringify(backup))
    expect(lido.ajustes.planoAnterior?.treinos).toHaveLength(6)
    const ruim = { ...backup, ajustes: { ...backup.ajustes, planoAnterior: { treinos: [{}] } } }
    expect(() => lerBackup(JSON.stringify(ruim))).toThrow('danificado')
  })

  it('não guarda um plano vazio', async () => {
    await db.treinos.clear()
    await trocarPlano({ treinos: treinosABC(), trocas: [] }, db)
    expect((await db.ajustes.get('ajustes'))?.planoAnterior).toBeUndefined()
  })
})
