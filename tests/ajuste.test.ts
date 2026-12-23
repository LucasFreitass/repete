import { describe, expect, it } from 'vitest'
import { academiasDeExemplo, treinosDeExemplo } from '../src/dados/exemplo'
import {
  aplicarProposta,
  compararItens,
  estimarMinutos,
  type ItemProposto,
  itensAtuais,
  lerProposta,
  treinoAjustado,
} from '../src/dominio/ajuste'
import type { Academia, Treino } from '../src/dominio/tipos'
import { resolverTreino } from '../src/dominio/trocas'

const [principal, praia] = academiasDeExemplo() as [Academia, Academia]
const ombros = treinosDeExemplo().find((t) => t.id === 'ombros') as Treino
const novo = (exercicioId: string, mais: Partial<ItemProposto> = {}): ItemProposto => ({
  exercicioId,
  series: 3,
  min: 10,
  max: 12,
  descanso: 60,
  ...mais,
})
let contador = 0
const novoId = () => `novo-${contador++}`

describe('leitura da proposta', () => {
  it('descarta o que não existe ou se repete e corrige números impossíveis', () => {
    const lida = lerProposta({
      resumo: ' Pronto. ',
      itens: [
        { exercicioId: 'inventado', series: 3, min: 10, max: 12, descanso: 60 },
        { ...novo('leg-press'), series: 99, min: 12, max: 5, descanso: -10, alvo: '' },
        novo('leg-press'),
        { ...novo('bicicleta'), alvo: '' },
      ],
    })
    expect(lida).toEqual({
      resumo: 'Pronto.',
      itens: [
        { exercicioId: 'leg-press', series: 8, min: 12, max: 12, descanso: 0 },
        { exercicioId: 'bicicleta', series: 1, min: 1, max: 1, descanso: 0, alvo: '10 min' },
      ],
    })
  })

  it('recusa uma resposta sem resumo', () => {
    expect(lerProposta({ itens: [] })).toBeNull()
    expect(lerProposta('texto')).toBeNull()
  })
})

describe('proposta aceita', () => {
  const naPraia = resolverTreino(ombros, praia, [])
  const itens = [
    novo('desenvolvimento-halteres', { series: 2 }),
    novo('triceps-frances'),
    novo('prancha', { min: 20, max: 30, descanso: 45 }),
  ]

  it('vale só hoje com os exercícios que a pessoa viu', () => {
    const hoje = aplicarProposta(naPraia, itens, 'hoje', novoId)
    expect(hoje.map((i) => i.exercicioId)).toEqual(itens.map((i) => i.exercicioId))
    expect(hoje[0]).toMatchObject({ id: 'om-1', series: 2 })
  })

  it('no plano, mantém o exercício original de quem só estava trocado na academia', () => {
    const itensDoPlano = aplicarProposta(naPraia, itens, 'plano', novoId)
    expect(itensDoPlano[0]).toMatchObject({ id: 'om-1', exercicioId: 'desenvolvimento-maquina' })
    expect(itensDoPlano[1]?.id).toMatch(/^novo-/)

    const ajustado = treinoAjustado(ombros, itensDoPlano)
    const emCasa = resolverTreino(ajustado, principal, []).map((r) => r.exercicio.id)
    expect(emCasa).toEqual(['desenvolvimento-maquina', 'triceps-frances', 'prancha'])
    expect(ajustado.minutos % 5).toBe(0)
  })

  it('mostra o que entra, sai, muda e continua', () => {
    const mudancas = compararItens(itensAtuais(naPraia), itens)
    const tipos = Object.fromEntries(mudancas.map((m) => [m.exercicio.id, m.tipo]))
    expect(tipos).toMatchObject({
      'desenvolvimento-halteres': 'muda',
      'triceps-frances': 'entra',
      prancha: 'igual',
      'rosca-martelo': 'sai',
    })
    expect(mudancas[0]?.antes).toEqual(['antes 3 × 10-12', 'descanso de 60 s, antes 90 s'])
  })
})

it('estima a duração contando os dois lados e os itens em minutos', () => {
  expect(estimarMinutos([])).toBe(5)
  expect(estimarMinutos([novo('leg-press', { series: 4, descanso: 75 })])).toBe(13)
  expect(estimarMinutos([novo('pallof', { series: 4, descanso: 60, porLado: true })])).toBe(15)
  expect(estimarMinutos([novo('bicicleta', { alvo: '10 a 15 min' })])).toBe(20)
})
