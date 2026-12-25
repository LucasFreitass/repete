import { existeExercicio } from '../dominio/catalogo'
import type {
  Academia,
  Ajustes,
  RegistroCorporal,
  Serie,
  Sessao,
  Treino,
  Troca,
} from '../dominio/tipos'
import { banco } from './banco'

const FORMATO = 'repete'
/** A versão 2 acrescentou peso e medidas. */
const VERSAO = 2

export interface Backup {
  formato: typeof FORMATO
  versao: number
  geradoEm: string
  academias: Academia[]
  treinos: Treino[]
  trocas: Troca[]
  sessoes: Sessao[]
  series: Serie[]
  corpo: RegistroCorporal[]
  ajustes: Ajustes
}

export async function gerarBackup(db = banco): Promise<Backup> {
  const [academias, treinos, trocas, sessoes, series, corpo, ajustes] = await Promise.all([
    db.academias.toArray(),
    db.treinos.toArray(),
    db.trocas.toArray(),
    db.sessoes.toArray(),
    db.series.toArray(),
    db.corpo.toArray(),
    db.ajustes.get('ajustes'),
  ])
  if (!ajustes) throw new Error('Ainda não há dados para exportar.')
  return {
    formato: FORMATO,
    versao: VERSAO,
    geradoEm: new Date().toISOString(),
    academias,
    treinos,
    trocas,
    sessoes,
    series,
    corpo,
    ajustes,
  }
}

type Objeto = Record<string, unknown>

const objeto = (valor: unknown): valor is Objeto =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const texto = (valor: unknown): valor is string => typeof valor === 'string' && valor !== ''
const numero = (valor: unknown): valor is number =>
  typeof valor === 'number' && Number.isFinite(valor) && valor >= 0
const exercicio = (valor: unknown) => texto(valor) && existeExercicio(valor)
const listaDe = (valor: unknown, teste: (item: Objeto) => boolean): boolean =>
  Array.isArray(valor) && valor.every((item) => objeto(item) && teste(item))

const item = (i: Objeto) =>
  texto(i.id) &&
  exercicio(i.exercicioId) &&
  numero(i.series) &&
  numero(i.min) &&
  numero(i.max) &&
  numero(i.descanso)

const treino = (t: Objeto) => texto(t.id) && texto(t.nome) && listaDe(t.itens, item)
const troca = (t: Objeto) => texto(t.academiaId) && texto(t.itemId) && exercicio(t.exercicioId)
const planoGuardado = (valor: unknown) =>
  valor === undefined ||
  (objeto(valor) && listaDe(valor.treinos, treino) && listaDe(valor.trocas, troca))

/** Lê o arquivo e confere tudo antes de tocar nos dados atuais. */
export function lerBackup(conteudo: string): Backup {
  let dados: unknown
  try {
    dados = JSON.parse(conteudo)
  } catch {
    throw new Error('Este arquivo não é um backup do Repete.')
  }
  if (!objeto(dados) || dados.formato !== FORMATO) {
    throw new Error('Este arquivo não é um backup do Repete.')
  }
  if (!numero(dados.versao) || dados.versao > VERSAO) {
    throw new Error('Este backup é de uma versão mais nova do app. Atualize e tente de novo.')
  }
  const { ajustes, academias, corpo = [] } = dados
  const valido =
    listaDe(
      academias,
      (a) =>
        texto(a.id) && texto(a.nome) && Array.isArray(a.equipamentos) && Array.isArray(a.jogos),
    ) &&
    listaDe(dados.treinos, treino) &&
    listaDe(dados.trocas, troca) &&
    listaDe(
      dados.sessoes,
      (s) => texto(s.id) && texto(s.data) && numero(s.inicio) && listaDe(s.itens, item),
    ) &&
    listaDe(
      dados.series,
      (s) =>
        texto(s.id) &&
        texto(s.sessaoId) &&
        exercicio(s.exercicioId) &&
        numero(s.carga) &&
        numero(s.reps) &&
        numero(s.ordem) &&
        numero(s.feitaEm),
    ) &&
    listaDe(
      corpo,
      (c) => texto(c.id) && objeto(c.valores) && Object.values(c.valores).every(numero),
    ) &&
    objeto(ajustes) &&
    ajustes.id === 'ajustes' &&
    Array.isArray(ajustes.orientacoes) &&
    planoGuardado(ajustes.planoAnterior) &&
    (academias as Academia[]).some((academia) => academia.id === ajustes.academiaAtual)
  if (!valido) throw new Error('O backup está incompleto ou danificado. Nada foi alterado.')
  return { ...dados, versao: VERSAO, corpo } as unknown as Backup
}

/** Substitui tudo, menos as fotos. Se algo falhar, os dados atuais permanecem. */
export async function restaurarBackup(backup: Backup, db = banco): Promise<void> {
  const tabelas = [db.academias, db.treinos, db.trocas, db.sessoes, db.series, db.corpo, db.ajustes]
  await db.transaction('rw', tabelas, async () => {
    await Promise.all(tabelas.map((tabela) => tabela.clear()))
    await db.academias.bulkAdd(backup.academias)
    await db.treinos.bulkAdd(backup.treinos)
    await db.trocas.bulkAdd(backup.trocas)
    await db.sessoes.bulkAdd(backup.sessoes)
    await db.series.bulkAdd(backup.series)
    await db.corpo.bulkAdd(backup.corpo)
    await db.ajustes.add(backup.ajustes)
  })
}
