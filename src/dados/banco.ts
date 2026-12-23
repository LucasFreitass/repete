import Dexie, { type EntityTable, type Table } from 'dexie'
import type { Academia, Ajustes, Serie, Sessao, Treino, Troca } from '../dominio/tipos'
import { academiasDeExemplo, ajustesDeExemplo, treinosDeExemplo } from './exemplo'

export class Banco extends Dexie {
  academias!: EntityTable<Academia, 'id'>
  treinos!: EntityTable<Treino, 'id'>
  trocas!: Table<Troca, [string, string]>
  sessoes!: EntityTable<Sessao, 'id'>
  series!: EntityTable<Serie, 'id'>
  ajustes!: EntityTable<Ajustes, 'id'>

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
  }
}

export const banco = new Banco()

/** randomUUID só existe em páginas seguras, o que exclui testes na rede local. */
export function novoId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function comecarComExemplo(db = banco): Promise<void> {
  await db.transaction('rw', db.academias, db.treinos, db.ajustes, async () => {
    await db.academias.bulkPut(academiasDeExemplo())
    await db.treinos.bulkPut(treinosDeExemplo())
    await db.ajustes.put(ajustesDeExemplo())
  })
}
