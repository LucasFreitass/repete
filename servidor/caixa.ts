/** Só o que o controle de gasto usa do SQLite do Durable Object. */
export interface Sql {
  exec(consulta: string, ...valores: (string | number | null)[]): { toArray(): object[] }
}

/** Valores em milionésimos de dólar, para somar sem erro de arredondamento. */
export const DOLAR = 1_000_000

export type Situacao = 'novo' | 'sem-saldo' | 'respondido' | 'interrompido'

const GUARDAR_RESPOSTA = 60 * 60 * 1000

const mesDe = (instante: number) => new Date(instante).toISOString().slice(0, 7)

/**
 * Controla o gasto do mês. Cada pedido reserva o pior caso antes de chamar a IA
 * e acerta para o valor real depois. Se algo cair no meio, a reserva fica, então
 * o total anotado nunca é menor que o gasto de verdade.
 */
export class Caixa {
  private readonly sql: Sql
  private readonly limite: number

  constructor(sql: Sql, limite: number) {
    this.sql = sql
    this.limite = limite
    sql.exec(`create table if not exists pedidos (
      id text primary key,
      mes text not null,
      custo integer not null,
      criado integer not null,
      resposta text
    )`)
  }

  gasto(agora = Date.now()): number {
    const [linha] = this.sql
      .exec('select coalesce(sum(custo), 0) total from pedidos where mes = ?', mesDe(agora))
      .toArray() as { total: number }[]
    return linha?.total ?? 0
  }

  reservar(id: string, custo: number, agora = Date.now()): Situacao {
    const [repetido] = this.sql.exec('select resposta from pedidos where id = ?', id).toArray() as {
      resposta: string | null
    }[]
    if (repetido) return repetido.resposta === null ? 'interrompido' : 'respondido'
    if (this.gasto(agora) + custo > this.limite) return 'sem-saldo'
    this.sql.exec(
      'insert into pedidos (id, mes, custo, criado) values (?, ?, ?, ?)',
      id,
      mesDe(agora),
      custo,
      agora,
    )
    return 'novo'
  }

  /** Sem o custo, a reserva continua valendo como gasto. */
  concluir(id: string, resposta: string, custo?: number): void {
    this.sql.exec(
      'update pedidos set resposta = ?, custo = coalesce(?, custo) where id = ?',
      resposta,
      custo ?? null,
      id,
    )
  }

  resposta(id: string): string | null {
    const [linha] = this.sql.exec('select resposta from pedidos where id = ?', id).toArray() as {
      resposta: string | null
    }[]
    return linha?.resposta ?? null
  }

  /** As respostas só servem para repetir um pedido que caiu. O gasto fica. */
  esquecerRespostas(agora = Date.now()): void {
    this.sql.exec(
      `update pedidos set resposta = '' where resposta <> '' and criado <= ?`,
      agora - GUARDAR_RESPOSTA,
    )
  }
}
