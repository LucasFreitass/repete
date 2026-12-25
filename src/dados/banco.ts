import Dexie, { type EntityTable, type Table } from 'dexie'
import type {
  Academia,
  Ajustes,
  Foto,
  RegistroCorporal,
  Serie,
  Sessao,
  Treino,
  Troca,
} from '../dominio/tipos'
import { ajustesDeExemplo } from './exemplo'
import { emDemonstracao } from './modo'

/** O que a nuvem já recebeu, para enviar só as diferenças. */
export interface Enviado {
  chave: string
  resumo: string
}

/** Ligação deste aparelho com o backup. Existe só enquanto ele está ligado. */
export interface Ligacao {
  id: 'ligacao'
  aparelho: string
  ultimoEnvio: number | null
  /** Outro aparelho assumiu o backup, então este parou de enviar. */
  pausada: boolean
}

export class Banco extends Dexie {
  academias!: EntityTable<Academia, 'id'>
  treinos!: EntityTable<Treino, 'id'>
  trocas!: Table<Troca, [string, string]>
  sessoes!: EntityTable<Sessao, 'id'>
  series!: EntityTable<Serie, 'id'>
  ajustes!: EntityTable<Ajustes, 'id'>
  corpo!: EntityTable<RegistroCorporal, 'id'>
  fotos!: EntityTable<Foto, 'id'>
  enviados!: EntityTable<Enviado, 'chave'>
  ligacao!: EntityTable<Ligacao, 'id'>

  constructor(nome = 'repete') {
    super(nome)
    this.version(1).stores({
      academias: 'id',
      treinos: 'id, ordem',
      trocas: '[academiaId+itemId], academiaId',
      sessoes: 'id, data, aberta, treinoId',
      series: 'id, sessaoId, exercicioId',
      ajustes: 'id',
    })
    this.version(2).stores({
      corpo: 'id',
      fotos: 'id, data',
      enviados: 'chave',
      ligacao: 'id',
    })
  }
}

export const banco = new Banco(emDemonstracao ? 'repete-demo' : 'repete')

/** randomUUID só existe em páginas seguras, o que exclui testes na rede local. */
export function novoId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Prepara o app no primeiro acesso. A primeira academia fica como a atual. */
export async function comecarCom(
  academias: [Academia, ...Academia[]],
  treinos: Treino[],
  db = banco,
): Promise<void> {
  await db.transaction('rw', db.academias, db.treinos, db.ajustes, async () => {
    await db.academias.bulkPut(academias)
    await db.treinos.bulkPut(treinos)
    await db.ajustes.put({ ...ajustesDeExemplo(), academiaAtual: academias[0].id })
  })
}
