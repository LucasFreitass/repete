import { minutosDoTreino } from '../dominio/ajuste'
import { equipamentos } from '../dominio/catalogo'
import type { Academia, Ajustes, Cor, ItemTreino, Treino } from '../dominio/tipos'

const AQUECIMENTO =
  '5 minutos de bicicleta ou elíptico leve e 1 série bem leve do primeiro exercício.'

type Linha = [
  exercicioId: string,
  series: number,
  min: number,
  max: number,
  descanso: number,
  extra?: Pick<ItemTreino, 'porLado' | 'alvo'>,
]

function itens(prefixo: string, linhas: Linha[]): ItemTreino[] {
  return linhas.map(([exercicioId, series, min, max, descanso, extra], indice) => ({
    id: `${prefixo}-${indice + 1}`,
    exercicioId,
    series,
    min,
    max,
    descanso,
    ...extra,
  }))
}

const porLado = { porLado: true }
const alvo = (texto: string) => ({ alvo: texto })

/** Plano inicial, com cinco treinos curtos e uma rotina de mobilidade. */
export function treinosDeExemplo(): Treino[] {
  return [
    {
      id: 'superior-1',
      ordem: 1,
      nome: 'Peito e costas',
      diaSemana: 1,
      cor: 'vermelha',
      minutos: 45,
      aquecimento: AQUECIMENTO,
      prioridade: 2,
      itens: itens('s1', [
        ['supino-maquina', 3, 10, 12, 90],
        ['puxada-frontal', 3, 10, 12, 90],
        ['supino-inclinado-halteres', 3, 10, 10, 90],
        ['remada-baixa', 3, 10, 12, 90],
        ['voador', 3, 12, 12, 60],
        ['pallof', 3, 10, 10, 45, porLado],
      ]),
    },
    {
      id: 'ombros',
      ordem: 2,
      nome: 'Ombros, braços e core',
      diaSemana: 2,
      cor: 'azul',
      minutos: 45,
      aquecimento: AQUECIMENTO,
      prioridade: 3,
      itens: itens('om', [
        ['desenvolvimento-maquina', 3, 10, 12, 90],
        ['elevacao-lateral', 3, 12, 15, 60],
        ['crucifixo-inverso-maquina', 3, 12, 15, 60],
        ['rosca-alternada', 3, 10, 12, 60],
        ['triceps-corda', 3, 12, 12, 60],
        ['rosca-martelo', 3, 12, 12, 60],
        ['prancha', 3, 20, 30, 45],
      ]),
    },
    {
      id: 'pernas',
      ordem: 3,
      nome: 'Pernas',
      diaSemana: 3,
      cor: 'amarela',
      minutos: 50,
      aquecimento: '5 a 8 minutos de bicicleta leve e 2 séries leves de leg press.',
      prioridade: 1,
      itens: itens('pe', [
        ['leg-press', 3, 10, 12, 90],
        ['agachamento-banco', 3, 10, 10, 90],
        ['extensora', 3, 12, 12, 60],
        ['flexora', 3, 12, 12, 60],
        ['terra-romeno', 3, 10, 10, 90],
        ['panturrilha-leg', 3, 15, 15, 45],
      ]),
    },
    {
      id: 'superior-2',
      ordem: 4,
      nome: 'Costas e peito',
      diaSemana: 4,
      cor: 'verde',
      minutos: 50,
      aquecimento: AQUECIMENTO,
      prioridade: 4,
      itens: itens('s2', [
        ['remada-unilateral', 4, 10, 10, 60, porLado],
        ['supino-reto-halteres', 4, 10, 10, 90],
        ['puxada-triangulo', 4, 10, 12, 90],
        ['flexao-inclinada', 3, 8, 12, 60],
        ['face-pull', 3, 15, 15, 60],
        ['dead-bug', 3, 8, 8, 45, porLado],
      ]),
    },
    {
      id: 'leve',
      ordem: 5,
      nome: 'Leve e prevenção',
      diaSemana: 5,
      cor: 'branca',
      minutos: 35,
      aquecimento: 'Nenhuma série vai perto da falha hoje. O objetivo é ativar e soltar o corpo.',
      prioridade: 5,
      itens: itens('le', [
        ['bicicleta', 1, 1, 1, 0, alvo('10 a 15 min')],
        ['elevacao-pelvica', 3, 12, 12, 60],
        ['abducao-maquina', 3, 15, 15, 45],
        ['rotacao-externa', 2, 15, 15, 45, porLado],
        ['prancha-lateral', 3, 20, 20, 30, porLado],
        ['perdigueiro', 3, 8, 8, 30, porLado],
      ]),
    },
    {
      id: 'noite',
      ordem: 6,
      nome: 'Mobilidade da noite',
      diaSemana: null,
      cor: 'presilha',
      minutos: 15,
      aquecimento: 'Faça devagar, respirando fundo. Se algum exercício causar dor, pule.',
      prioridade: 9,
      itens: itens('no', [
        ['gato-camelo', 1, 1, 1, 0, alvo('10 repetições')],
        ['joelho-peito', 1, 1, 1, 0, alvo('30 s cada perna e 30 s as duas')],
        ['bascula-pelvica', 1, 1, 1, 0, alvo('10 repetições')],
        ['alongamento-quatro', 1, 1, 1, 0, alvo('30 s cada lado')],
        ['flexor-quadril', 1, 1, 1, 0, alvo('30 s cada lado')],
        ['tornozelo', 1, 1, 1, 0, alvo('10 cada lado')],
        ['abrir-livro', 1, 1, 1, 0, alvo('8 cada lado')],
        ['postura-crianca', 1, 1, 1, 0, alvo('30 a 60 s')],
      ]),
    },
  ]
}

/** Plano ABC. Repetido, cada treino aparece duas vezes, de segunda a sábado. */
export function treinosABC(repetir = false): Treino[] {
  const base: [string, string, Cor, number, Linha[]][] = [
    [
      'a',
      'Peito, ombros e tríceps',
      'vermelha',
      2,
      [
        ['supino-maquina', 3, 10, 12, 90],
        ['supino-inclinado-halteres', 3, 10, 12, 90],
        ['voador', 3, 12, 12, 60],
        ['desenvolvimento-maquina', 3, 10, 12, 90],
        ['elevacao-lateral', 3, 12, 15, 60],
        ['triceps-corda', 3, 12, 12, 60],
      ],
    ],
    [
      'b',
      'Costas e bíceps',
      'azul',
      3,
      [
        ['puxada-frontal', 3, 10, 12, 90],
        ['remada-baixa', 3, 10, 12, 90],
        ['remada-unilateral', 3, 10, 10, 60, porLado],
        ['face-pull', 3, 15, 15, 60],
        ['rosca-alternada', 3, 10, 12, 60],
        ['rosca-martelo', 3, 12, 12, 60],
      ],
    ],
    [
      'c',
      'Pernas e core',
      'amarela',
      1,
      [
        ['leg-press', 3, 10, 12, 90],
        ['agachamento-goblet', 3, 10, 10, 90],
        ['extensora', 3, 12, 12, 60],
        ['flexora', 3, 12, 12, 60],
        ['elevacao-pelvica', 3, 12, 12, 60],
        ['panturrilha-leg', 3, 15, 15, 45],
        ['pallof', 3, 10, 10, 45, porLado],
      ],
    ],
  ]
  const dias = repetir ? [1, 2, 3, 4, 5, 6] : [1, 3, 5]
  return dias.map((diaSemana, indice) => {
    const [letra, nome, cor, prioridade, linhas] = base[indice % 3] as (typeof base)[number]
    const id = indice < 3 ? letra : `${letra}2`
    const doTreino = itens(id, linhas)
    return {
      id: `abc-${id}`,
      ordem: indice + 1,
      nome,
      diaSemana,
      cor,
      minutos: minutosDoTreino(doTreino),
      aquecimento: AQUECIMENTO,
      prioridade,
      itens: doTreino,
    }
  })
}

export function academiasDeExemplo(): [Academia, Academia] {
  return [
    { id: 'principal', nome: 'Academia principal', equipamentos: [...equipamentos], jogos: [] },
    {
      id: 'praia',
      nome: 'Praia',
      equipamentos: equipamentos.filter(
        (item) => item !== 'maquina-ombro' && item !== 'voador-inverso',
      ),
      jogos: [],
    },
  ]
}

export function ajustesDeExemplo(): Ajustes {
  return {
    id: 'ajustes',
    academiaAtual: 'principal',
    cuidarLombar: false,
    orientacoes: [],
    ultimaExportacao: null,
  }
}
