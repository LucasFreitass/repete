import { buscarExercicio } from '../dominio/catalogo'
import { dataLocal, diaDaSemana, treinosFixos } from '../dominio/semana'
import type {
  Academia,
  Ajustes,
  Exercicio,
  ItemTreino,
  RegistroCorporal,
  Serie,
  Sessao,
  Treino,
} from '../dominio/tipos'
import { cargaPortatil, resolverTreino } from '../dominio/trocas'
import { type Banco, banco } from './banco'
import { academiasDeExemplo, ajustesDeExemplo, treinosDeExemplo } from './exemplo'

const SEMANAS = 10
const SEMANA_NO_HOTEL = 3
const MINUTO = 60_000

/** Treinos que faltaram, por semanas atrás. Um histórico perfeito não convence. */
const FALTAS: Record<number, string[]> = {
  9: ['superior-2', 'leve'],
  7: ['ombros'],
  5: ['leve'],
  4: ['pernas', 'leve'],
  1: ['leve'],
}

/** Carga inicial em kg e quantos treinos leva até a próxima subida. */
const CARGAS: Record<string, [carga: number, ritmo: number]> = {
  'supino-maquina': [25, 3],
  'supino-reto-halteres': [12, 4],
  'supino-inclinado-halteres': [10, 4],
  voador: [20, 4],
  'crucifixo-polia': [10, 4],
  'puxada-frontal': [30, 3],
  'puxada-triangulo': [30, 4],
  'remada-baixa': [30, 3],
  'remada-unilateral': [14, 3],
  pallof: [6, 4],
  'desenvolvimento-maquina': [25, 4],
  'desenvolvimento-halteres': [9, 4],
  'elevacao-lateral': [5, 3],
  'crucifixo-inverso-maquina': [20, 5],
  'crucifixo-inverso-halteres': [4, 4],
  'rosca-alternada': [8, 3],
  'rosca-martelo': [8, 4],
  'triceps-corda': [14, 3],
  'leg-press': [80, 2],
  'agachamento-banco': [12, 3],
  'agachamento-goblet': [14, 3],
  afundo: [8, 3],
  extensora: [25, 3],
  flexora: [25, 4],
  'terra-romeno': [12, 3],
  'panturrilha-leg': [60, 3],
  'panturrilha-em-pe': [14, 3],
  'face-pull': [12, 3],
  'elevacao-pelvica': [10, 3],
  'elevacao-pelvica-halter': [14, 3],
  'abducao-maquina': [30, 3],
  'abducao-polia': [5, 3],
  'rotacao-externa': [4, 4],
}

/** Semanas atrás, peso e, de quatro em quatro semanas, as outras medidas. */
const CORPO: [semanas: number, valores: RegistroCorporal['valores']][] = [
  [10, { peso: 72.4, cintura: 86, braco: 31, coxa: 54 }],
  [9, { peso: 72.1 }],
  [8, { peso: 72.2 }],
  [7, { peso: 71.6 }],
  [6, { peso: 71.3, cintura: 84.5, braco: 31.5, coxa: 54.5 }],
  [5, { peso: 71.4 }],
  [4, { peso: 70.9 }],
  [3, { peso: 71 }],
  [2, { peso: 70.5, cintura: 83, braco: 32, coxa: 55 }],
  [1, { peso: 70.2 }],
]

export interface DadosFicticios {
  academias: Academia[]
  treinos: Treino[]
  ajustes: Ajustes
  sessoes: Sessao[]
  series: Serie[]
  corpo: RegistroCorporal[]
}

function academiasFicticias(): Academia[] {
  const [principal] = academiasDeExemplo() as [Academia]
  return [
    principal,
    {
      id: 'hotel',
      nome: 'Hotel',
      equipamentos: ['halteres', 'banco', 'polia', 'bicicleta'],
      jogos: [],
    },
  ]
}

/**
 * Valores de cada série na enésima vez que o exercício é feito. As últimas
 * séries começam mais curtas e, quando todas chegam ao máximo, a carga sobe.
 */
function valoresDaVez(vez: number, item: ItemTreino, exercicio: Exercicio) {
  if (exercicio.medida === 'livre') return [{ carga: 0, reps: 1 }]
  const [inicial, ritmo] = CARGAS[exercicio.id] ?? [0, 3]
  const falta = ritmo - 1 - (vez % ritmo)
  const carga = inicial + Math.floor(vez / ritmo) * exercicio.incremento
  const passo = exercicio.medida === 'tempo' ? 5 : 1
  return Array.from({ length: item.series }, (_, ordem) => ({
    carga,
    reps: item.max - Math.max(0, falta - (item.series - 1 - ordem)) * passo,
  }))
}

/** Dez semanas de uso inventadas, sempre terminando na véspera do dia informado. */
export function dadosDeDemonstracao(hoje: Date): DadosFicticios {
  const academias = academiasFicticias()
  const treinos = treinosDeExemplo()
  const sessoes: Sessao[] = []
  const series: Serie[] = []
  const vezes = new Map<string, number>()

  const diaEm = (semanasAtras: number, diaSemana: number, hora = 0, minuto = 0) =>
    new Date(
      hoje.getFullYear(),
      hoje.getMonth(),
      hoje.getDate() - diaDaSemana(hoje) + diaSemana - 7 * semanasAtras,
      hora,
      minuto,
    )

  function treinar(treino: Treino, semanasAtras: number) {
    const academia = academias[semanasAtras === SEMANA_NO_HOTEL ? 1 : 0] as Academia
    const inicio = diaEm(semanasAtras, treino.diaSemana ?? 1, 18, 5 + ((semanasAtras * 7) % 25))
    const id = `demo-${dataLocal(inicio)}`
    const itens = resolverTreino(treino, academia, []).map(({ item, exercicio }) => ({
      ...item,
      exercicioId: exercicio.id,
    }))
    const folga = (semanasAtras * 3 + treino.ordem) % 6
    let relogio = inicio.getTime() + (5 + folga) * MINUTO
    for (const item of itens) {
      const exercicio = buscarExercicio(item.exercicioId)
      const chave = cargaPortatil(exercicio) ? exercicio.id : `${exercicio.id} ${academia.id}`
      const vez = vezes.get(chave) ?? 0
      vezes.set(chave, vez + 1)
      valoresDaVez(vez, item, exercicio).forEach((valores, ordem) => {
        relogio += (exercicio.medida === 'livre' ? 10 : 0.75) * MINUTO + item.descanso * 1000
        series.push({
          id: `${id}-${item.id}-${ordem}`,
          sessaoId: id,
          itemId: item.id,
          exercicioId: exercicio.id,
          academiaId: academia.id,
          ordem,
          ...valores,
          feitaEm: relogio,
        })
      })
    }
    sessoes.push({
      id,
      treinoId: treino.id,
      nome: treino.nome,
      cor: treino.cor,
      academiaId: academia.id,
      academiaNome: academia.nome,
      data: dataLocal(inicio),
      inicio: inicio.getTime(),
      fim: relogio + MINUTO,
      aberta: 0,
      itens,
      atual: itens.length - 1,
      descansoAte: null,
    })
  }

  const diaDeHoje = diaDaSemana(hoje)
  for (let semanasAtras = SEMANAS; semanasAtras >= 0; semanasAtras--) {
    // No fim de semana, falta um treino para o app ter o que sugerir.
    const faltas = semanasAtras > 0 ? FALTAS[semanasAtras] : diaDeHoje > 5 ? ['superior-2'] : []
    for (const treino of treinosFixos(treinos)) {
      const jaPassou = semanasAtras > 0 || (treino.diaSemana ?? 0) < diaDeHoje
      if (jaPassou && !faltas?.includes(treino.id)) treinar(treino, semanasAtras)
    }
  }

  return {
    academias,
    treinos,
    ajustes: { ...ajustesDeExemplo(), ultimaExportacao: hoje.getTime() },
    sessoes,
    series,
    corpo: CORPO.map(([semanas, valores]) => ({ id: dataLocal(diaEm(semanas, 1)), valores })),
  }
}

const DIA_GRAVADO = 'repete-demo-dia'

/**
 * Recria os dados quando o dia muda, para o histórico terminar sempre ontem. No
 * mesmo dia, o que a pessoa testou continua lá, inclusive ao recarregar.
 */
export async function prepararDemonstracao(db: Banco = banco, hoje = new Date()): Promise<void> {
  const dia = dataLocal(hoje)
  if (localStorage.getItem(DIA_GRAVADO) === dia && (await db.ajustes.count()) > 0) return
  const dados = dadosDeDemonstracao(hoje)
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((tabela) => tabela.clear()))
    await db.academias.bulkAdd(dados.academias)
    await db.treinos.bulkAdd(dados.treinos)
    await db.sessoes.bulkAdd(dados.sessoes)
    await db.series.bulkAdd(dados.series)
    await db.corpo.bulkAdd(dados.corpo)
    await db.ajustes.add(dados.ajustes)
  })
  localStorage.setItem(DIA_GRAVADO, dia)
}
