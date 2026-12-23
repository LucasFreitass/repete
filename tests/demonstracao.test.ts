import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Banco } from '../src/dados/banco'
import { dadosDeDemonstracao, prepararDemonstracao } from '../src/dados/demonstracao'
import { buscarExercicio } from '../src/dominio/catalogo'
import { horaDeMedir, resumirExercicios } from '../src/dominio/evolucao'
import { dataLocal, diaDaSemana, feitosNaSemana, treinoSugerido } from '../src/dominio/semana'

/** De segunda a domingo, em uma semana que atravessa a virada do ano. */
const DIAS = Array.from({ length: 7 }, (_, dia) => new Date(2026, 11, 28 + dia, 9))

describe('dados fictícios', () => {
  it.each(DIAS)('terminam na véspera e deixam um treino para fazer (%s)', (hoje) => {
    const { sessoes, series, treinos, corpo } = dadosDeDemonstracao(hoje)
    const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1)
    expect(sessoes.every((s) => s.aberta === 0 && s.data <= dataLocal(ontem))).toBe(true)
    expect(sessoes.every((s) => (s.fim ?? 0) > s.inicio)).toBe(true)
    expect(new Set(sessoes.map((s) => s.id)).size).toBe(sessoes.length)
    expect(new Set(series.map((s) => s.id)).size).toBe(series.length)

    const feitos = feitosNaSemana(sessoes, hoje)
    const sugerido = treinoSugerido(treinos, feitos, hoje)
    expect(sugerido && !feitos.has(sugerido.id)).toBe(true)
    expect(horaDeMedir(corpo, hoje)).toBe(false)
    expect(corpo.every(({ id }) => id < dataLocal(hoje))).toBe(true)
    expect(diaDaSemana(hoje) < 6 || sugerido?.id === 'superior-2').toBe(true)
  })

  it('têm cargas que só sobem e repetições possíveis', () => {
    const { sessoes, series } = dadosDeDemonstracao(DIAS[2] as Date)
    for (const { exercicio, pontos } of resumirExercicios(sessoes, series)) {
      const valores = pontos.map(({ valor }) => valor)
      if (exercicio.medida === 'carga') {
        expect(valores[0], exercicio.id).toBeGreaterThan(0)
        expect(valores, exercicio.id).toEqual([...valores].sort((a, b) => a - b))
      }
    }
    expect(series.every(({ reps }) => reps > 0)).toBe(true)
  })

  it('mostram uma semana em outra academia, com os exercícios trocados', () => {
    const { sessoes, academias } = dadosDeDemonstracao(DIAS[2] as Date)
    const fora = sessoes.filter((s) => s.academiaId === 'hotel')
    expect(fora).toHaveLength(5)
    const aparelhos = academias.find((a) => a.id === 'hotel')?.equipamentos ?? []
    const usados = fora.flatMap((s) => s.itens.map((i) => buscarExercicio(i.exercicioId)))
    for (const { id, equipamentos } of usados) {
      expect(aparelhos, id).toEqual(expect.arrayContaining(equipamentos))
    }
  })
})

describe('preparo', () => {
  let db: Banco
  const guardado = new Map<string, string>()

  beforeEach(() => {
    guardado.clear()
    vi.stubGlobal('localStorage', {
      getItem: (chave: string) => guardado.get(chave) ?? null,
      setItem: (chave: string, valor: string) => guardado.set(chave, valor),
    })
    db = new Banco('teste-demonstracao')
  })
  afterEach(async () => {
    vi.unstubAllGlobals()
    await db.delete()
  })

  it('mantém o que a pessoa testou no mesmo dia e recomeça no dia seguinte', async () => {
    const [segunda, terca] = DIAS as [Date, Date]
    await prepararDemonstracao(db, segunda)
    const total = await db.sessoes.count()
    await db.sessoes.clear()

    await prepararDemonstracao(db, segunda)
    expect(await db.sessoes.count()).toBe(0)

    await prepararDemonstracao(db, terca)
    expect(await db.sessoes.count()).toBe(total + 1)
  })
})
