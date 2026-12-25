import { describe, expect, it } from 'vitest'
import { academiasDeExemplo, treinosDeExemplo } from '../src/dados/exemplo'
import { buscarExercicio, catalogo, existeExercicio } from '../src/dominio/catalogo'
import {
  comoAnotarCarga,
  preencher,
  proximoItem,
  sugerirCarga,
  volume,
} from '../src/dominio/progressao'
import {
  dataLocal,
  feitosNaSemana,
  inicioDaSemana,
  momentoDoTreino,
  quandoFez,
  treinoSugerido,
} from '../src/dominio/semana'
import type { Academia, ItemTreino, Sessao, Treino } from '../src/dominio/tipos'
import {
  cargaPortatil,
  opcoesDeTroca,
  resolverTreino,
  trocarExercicio,
} from '../src/dominio/trocas'

const [principal, praia] = academiasDeExemplo() as [Academia, Academia]
const treinos = treinosDeExemplo()
const treino = (id: string) => treinos.find((t) => t.id === id) as Treino
const serie = (ordem: number, carga: number, reps: number) => ({ ordem, carga, reps })
const item: ItemTreino = {
  id: 'x',
  exercicioId: 'supino-barra',
  series: 3,
  min: 10,
  max: 12,
  descanso: 90,
}

describe('catálogo', () => {
  it('só aponta para exercícios que existem e não repete ids', () => {
    expect(new Set(catalogo.map((e) => e.id)).size).toBe(catalogo.length)
    for (const exercicio of catalogo) {
      const citados = [...exercicio.substitutos, exercicio.lombar?.comApoio ?? exercicio.id]
      expect(citados.filter((id) => !existeExercicio(id))).toEqual([])
      expect(exercicio.substitutos).not.toContain(exercicio.id)
      expect(exercicio.video).toMatch(/^[\w-]{11}$/)
      expect(exercicio.passos.length).toBeGreaterThan(2)
    }
  })

  it('tem todos os exercícios do plano de exemplo', () => {
    for (const t of treinos) {
      for (const i of t.itens) expect(existeExercicio(i.exercicioId)).toBe(true)
    }
  })
})

describe('troca por academia', () => {
  it('não muda nada quando a academia tem tudo', () => {
    const motivos = treinos.flatMap((t) => resolverTreino(t, principal, []).map((r) => r.motivo))
    expect(new Set(motivos)).toEqual(new Set(['plano']))
  })

  it('na praia, troca só os dois exercícios sem aparelho', () => {
    const trocados = treinos
      .flatMap((t) => resolverTreino(t, praia, []))
      .filter((r) => r.motivo !== 'plano')
      .map((r) => [r.original.id, r.exercicio.id])
    expect(trocados).toEqual([
      ['desenvolvimento-maquina', 'desenvolvimento-halteres'],
      ['crucifixo-inverso-maquina', 'crucifixo-inverso-halteres'],
    ])
  })

  it('nunca repete um exercício no mesmo treino, mesmo só com halteres', () => {
    const soHalteres: Academia = { ...praia, equipamentos: ['halteres', 'banco'] }
    for (const t of treinos) {
      const feitos = resolverTreino(t, soHalteres, [])
        .filter((r) => r.motivo !== 'indisponivel')
        .map((r) => r.exercicio.id)
      expect(new Set(feitos).size).toBe(feitos.length)
    }
  })

  it('avisa quando não há substituto', () => {
    const vazia: Academia = { ...praia, equipamentos: [] }
    const resolvido = resolverTreino(treino('ombros'), vazia, [])
    expect(resolvido.find((r) => r.original.id === 'rosca-alternada')?.motivo).toBe('indisponivel')
  })

  it('respeita a escolha manual só na academia em que ela foi feita', () => {
    const troca = { academiaId: 'praia', itemId: 'om-1', exercicioId: 'elevacao-lateral' }
    expect(resolverTreino(treino('ombros'), praia, [troca])[0]?.motivo).toBe('escolhida')
    expect(resolverTreino(treino('ombros'), principal, [troca])[0]?.motivo).toBe('plano')
  })

  it('oferece substitutos disponíveis, começando pelos melhores', () => {
    const opcoes = opcoesDeTroca(buscarExercicio('desenvolvimento-maquina'), praia)
    expect(opcoes[0]?.id).toBe('desenvolvimento-halteres')
    expect(opcoes.some((o) => o.id === 'crucifixo-inverso-maquina')).toBe(false)
  })

  it('marca "por lado" conforme o exercício que entra', () => {
    const deadBug = treino('superior-2').itens.at(-1) as ItemTreino
    const pallof = trocarExercicio(deadBug, buscarExercicio('pallof'))
    expect(pallof).toMatchObject({ exercicioId: 'pallof', series: 3, porLado: true })
    expect(trocarExercicio(pallof, buscarExercicio('prancha'))).not.toHaveProperty('porLado')

    // Sem mudar de exercício, vale o que a pessoa marcou.
    const desmarcado = { ...pallof, porLado: false }
    expect(trocarExercicio(desmarcado, buscarExercicio('pallof')).porLado).toBe(false)
  })

  it('tira "por lado" quando a academia pede um substituto com os dois lados', () => {
    const semBanco: Academia = { ...principal, equipamentos: ['polia'] }
    const [remada] = resolverTreino(treino('superior-2'), semBanco, [])
    expect(remada?.exercicio.id).toBe('remada-baixa')
    expect(remada?.item.porLado).toBeUndefined()
    expect(remada?.item.exercicioId).toBe('remada-unilateral')
  })

  it('o plano de exemplo concorda com o catálogo sobre "por lado"', () => {
    for (const { exercicioId, porLado } of treinos.flatMap((t) => t.itens)) {
      expect(porLado, exercicioId).toBe(buscarExercicio(exercicioId).umLadoPorVez)
    }
  })

  it('separa carga de aparelho e carga de peso livre', () => {
    expect(cargaPortatil(buscarExercicio('rosca-martelo'))).toBe(true)
    expect(cargaPortatil(buscarExercicio('puxada-frontal'))).toBe(false)
  })
})

describe('progressão', () => {
  const supino = buscarExercicio('supino-barra')

  it('sugere subir quando todas as séries chegam ao máximo', () => {
    const feitas = [serie(0, 40, 12), serie(1, 40, 12), serie(2, 40, 13)]
    expect(sugerirCarga(feitas, item, supino)).toEqual({ de: 40, para: 42 })
  })

  it('não sugere se faltou repetição, série ou se a carga variou', () => {
    expect(
      sugerirCarga([serie(0, 40, 12), serie(1, 40, 12), serie(2, 40, 11)], item, supino),
    ).toBeNull()
    expect(sugerirCarga([serie(0, 40, 12), serie(1, 40, 12)], item, supino)).toBeNull()
    expect(
      sugerirCarga([serie(0, 40, 12), serie(1, 38, 12), serie(2, 40, 12)], item, supino),
    ).toBeNull()
    expect(sugerirCarga([], item, supino)).toBeNull()
  })

  it('repete o último treino, série por série', () => {
    const antes = [serie(0, 40, 12), serie(1, 40, 11), serie(2, 38, 10)]
    expect(preencher(0, antes, [], item)).toEqual({ carga: 40, reps: 12 })
    expect(preencher(2, antes, [serie(0, 40, 12), serie(1, 40, 11)], item)).toEqual({
      carga: 38,
      reps: 10,
    })
  })

  it('segue a mudança de carga feita hoje', () => {
    const antes = [serie(0, 40, 12), serie(1, 40, 12)]
    expect(preencher(1, antes, [serie(0, 42, 10)], item)).toEqual({ carga: 42, reps: 10 })
  })

  it('na primeira vez, usa o mínimo do plano e depois a série anterior', () => {
    expect(preencher(0, [], [], item)).toEqual({ carga: 0, reps: 10 })
    expect(preencher(1, [], [serie(0, 30, 11)], item)).toEqual({ carga: 30, reps: 11 })
  })

  it('avança para o próximo item incompleto e volta aos que ficaram para trás', () => {
    const itens = ['a', 'b', 'c'].map((id) => ({ ...item, id, series: 2 }))
    expect(proximoItem(itens, new Map([['a', 1]]), 0)).toBe(0)
    expect(proximoItem(itens, new Map([['a', 2]]), 0)).toBe(1)
    expect(
      proximoItem(
        itens,
        new Map([
          ['b', 2],
          ['c', 2],
        ]),
        2,
      ),
    ).toBe(0)
    expect(
      proximoItem(
        itens,
        new Map([
          ['a', 2],
          ['b', 2],
          ['c', 2],
        ]),
        2,
      ),
    ).toBeNull()
  })

  it('conta os dois lados no volume', () => {
    const itens = [item, { ...item, id: 'y', porLado: true }]
    expect(
      volume(
        [
          { itemId: 'x', exercicioId: 'leg-press', carga: 10, reps: 10 },
          { itemId: 'y', exercicioId: 'remada-unilateral', carga: 10, reps: 10 },
        ],
        itens,
      ),
    ).toBe(300)
  })

  it('conta os dois halteres no volume, mesmo anotando um só', () => {
    const dois = { itemId: 'x', exercicioId: 'supino-reto-halteres', carga: 14, reps: 10 }
    const um = { itemId: 'x', exercicioId: 'agachamento-goblet', carga: 14, reps: 10 }
    expect(volume([dois], [item])).toBe(280)
    expect(volume([um], [item])).toBe(140)
    expect(volume([dois], [{ ...item, porLado: true }])).toBe(560)
  })

  it('explica como anotar a carga só quando há dúvida', () => {
    const explicacao = (id: string) => comoAnotarCarga(buscarExercicio(id))
    expect(explicacao('desenvolvimento-maquina')).toBe('Se usar anilhas, some os dois lados.')
    expect(explicacao('leg-press')).toBe('Some as anilhas dos dois lados.')
    expect(explicacao('supino-barra')).toBe('Some as anilhas dos dois lados e a barra.')
    expect(explicacao('rosca-martelo')).toBe('Anote o peso de um halter só.')
    expect(explicacao('crucifixo-polia')).toBe('Anote o peso de uma polia só.')
    expect(explicacao('agachamento-goblet')).toBeNull()
    expect(explicacao('puxada-frontal')).toBeNull()
  })

  it('só marca dois pesos em exercícios com halteres ou polia', () => {
    for (const { id, doisPesos, medida, equipamentos } of catalogo) {
      if (!doisPesos) continue
      expect(medida, id).toBe('carga')
      expect(equipamentos.includes('halteres') || equipamentos.includes('polia'), id).toBe(true)
    }
  })
})

describe('semana', () => {
  const terca = new Date(2026, 11, 22, 22, 30)
  const sabado = new Date(2026, 11, 26, 9)
  const sessao = (treinoId: string, data: string, fim: number | null = 1) =>
    ({ treinoId, data, fim }) as Sessao

  it('usa a data do aparelho, mesmo tarde da noite', () => {
    expect(dataLocal(terca)).toBe('2026-12-22')
  })

  it('começa na segunda, inclusive quando hoje é domingo ou muda o ano', () => {
    expect(inicioDaSemana(terca)).toBe('2026-12-21')
    expect(inicioDaSemana(new Date(2026, 11, 27))).toBe('2026-12-21')
    expect(inicioDaSemana(new Date(2027, 0, 1))).toBe('2026-12-28')
  })

  it('conta só treinos finalizados nesta semana', () => {
    const sessoes = [
      sessao('superior-1', '2026-12-21'),
      sessao('pernas', '2026-12-16'),
      sessao('ombros', '2026-12-22', null),
    ]
    expect(feitosNaSemana(sessoes, terca)).toEqual(new Set(['superior-1']))
  })

  it('sugere o treino do dia, mesmo depois de feito', () => {
    expect(treinoSugerido(treinos, new Set(), terca)?.id).toBe('ombros')
    expect(treinoSugerido(treinos, new Set(['ombros']), terca)?.id).toBe('ombros')
  })

  it('no sábado, repõe pernas antes dos outros', () => {
    const feitos = new Set(['ombros', 'leve'])
    expect(treinoSugerido(treinos, feitos, sabado)?.id).toBe('pernas')
    expect(treinoSugerido(treinos, new Set([...feitos, 'pernas']), sabado)?.id).toBe('superior-1')
    expect(treinoSugerido(treinos, new Set(treinos.map((t) => t.id)), sabado)).toBeNull()
  })

  it('fazer em outro dia não muda o plano', () => {
    const quarta = new Date(2026, 11, 23, 8)
    const quinta = new Date(2026, 11, 24, 8)
    expect(momentoDoTreino(treino('ombros'), new Set(), quarta)).toBe('repor')
    expect(momentoDoTreino(treino('pernas'), new Set(), quarta)).toBe('hoje')
    expect(momentoDoTreino(treino('superior-2'), new Set(), quarta)).toBe('adiantar')

    // Na quarta fez o de terça. Na quinta, o app mostra o de quinta.
    const feitos = feitosNaSemana([sessao('ombros', '2026-12-23')], quinta)
    expect(treinoSugerido(treinos, feitos, quinta)?.id).toBe('superior-2')
    expect(momentoDoTreino(treino('superior-2'), feitos, quinta)).toBe('hoje')
  })

  it('diz em que dia o treino foi feito', () => {
    const quinta = new Date(2026, 11, 24, 8)
    const sessoes = [
      sessao('superior-2', '2026-12-23'),
      sessao('ombros', '2026-12-24'),
      sessao('pernas', '2026-12-16'),
    ]
    expect(quandoFez('superior-2', sessoes, quinta)).toBe('na quarta')
    expect(quandoFez('ombros', sessoes, quinta)).toBe('hoje')
    expect(quandoFez('pernas', sessoes, quinta)).toBeNull()
  })
})
