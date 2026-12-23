import { lerBackup, restaurarBackup } from './backup'
import { banco, novoId } from './banco'

/** Tabelas que vão para a nuvem. Os ajustes vão por último e fecham o conjunto. */
const TABELAS = ['academias', 'treinos', 'trocas', 'sessoes', 'series', 'corpo', 'ajustes'] as const
type Tabela = (typeof TABELAS)[number]

export interface Chave {
  tabela: Tabela
  id: string
}

export interface Registro extends Chave {
  dados: object
}

export interface Situacao {
  aparelho: string | null
  registros: number
  treinos: number
  ultimoTreino: string | null
}

/** O que o app precisa da nuvem. Nos testes, um Postgres local faz esse papel. */
export interface Nuvem {
  situacao(): Promise<Situacao>
  ligar(aparelho: string, recomecar: boolean): Promise<void>
  /** Devolve falso quando outro aparelho assumiu o backup. */
  enviar(aparelho: string, registros: Registro[], apagados: Chave[]): Promise<boolean>
  baixar(): Promise<Registro[]>
}

const LOTE = 400

const chaveDe = ({ tabela, id }: Chave) => `${tabela}/${id}`

function lerChave(chave: string): Chave {
  const corte = chave.indexOf('/')
  return { tabela: chave.slice(0, corte) as Tabela, id: chave.slice(corte + 1) }
}

function idDe(tabela: Tabela, dados: object): string {
  const campos = dados as Record<string, string>
  return tabela === 'trocas' ? `${campos.academiaId}|${campos.itemId}` : (campos.id ?? '')
}

/** Resumo curto do conteúdo (cyrb53), só para saber se algo mudou. */
function resumir(dados: object): string {
  const texto = JSON.stringify(dados)
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < texto.length; i++) {
    const letra = texto.charCodeAt(i)
    a = Math.imul(a ^ letra, 2654435761)
    b = Math.imul(b ^ letra, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

async function lerTudo(db: typeof banco): Promise<Registro[]> {
  return db.transaction(
    'r',
    TABELAS.map((tabela) => db.table(tabela)),
    async () => {
      const linhas = await Promise.all(TABELAS.map((tabela) => db.table(tabela).toArray()))
      return TABELAS.flatMap((tabela, indice) =>
        (linhas[indice] ?? []).map((dados: object) => ({ tabela, id: idDe(tabela, dados), dados })),
      )
    },
  )
}

const marcarEnviados = (db: typeof banco, registros: Registro[]) =>
  db.enviados.bulkPut(registros.map((r) => ({ chave: chaveDe(r), resumo: resumir(r.dados) })))

export type Resultado = 'desligado' | 'pausado' | 'em-dia' | 'enviado'

/**
 * Compara os dados com o que a nuvem já recebeu e envia só a diferença. Como a
 * comparação parte dos próprios dados, nenhuma mudança escapa, e um envio que
 * falhou no meio continua de onde parou.
 */
export async function sincronizar(nuvem: Nuvem, db = banco): Promise<Resultado> {
  const ligacao = await db.ligacao.get('ligacao')
  if (!ligacao) return 'desligado'
  if (ligacao.pausada) return 'pausado'

  const [registros, enviados] = await Promise.all([lerTudo(db), db.enviados.toArray()])
  const antes = new Map(enviados.map(({ chave, resumo }) => [chave, resumo]))
  const mudaram = registros.filter((r) => antes.get(chaveDe(r)) !== resumir(r.dados))
  const atuais = new Set(registros.map(chaveDe))
  const apagados = enviados.map(({ chave }) => chave).filter((chave) => !atuais.has(chave))
  if (mudaram.length === 0 && apagados.length === 0) return 'em-dia'

  for (let i = 0; i < Math.max(mudaram.length, apagados.length); i += LOTE) {
    const lote = mudaram.slice(i, i + LOTE)
    const semUso = apagados.slice(i, i + LOTE)
    if (!(await nuvem.enviar(ligacao.aparelho, lote, semUso.map(lerChave)))) {
      await db.ligacao.update('ligacao', { pausada: true })
      return 'pausado'
    }
    await db.transaction('rw', db.enviados, async () => {
      await marcarEnviados(db, lote)
      await db.enviados.bulkDelete(semUso)
    })
  }
  await db.ligacao.update('ligacao', { ultimoEnvio: Date.now() })
  return 'enviado'
}

async function registrarLigacao(db: typeof banco, aparelho: string, enviados: Registro[]) {
  await db.transaction('rw', db.ligacao, db.enviados, async () => {
    await db.enviados.clear()
    await marcarEnviados(db, enviados)
    await db.ligacao.put({
      id: 'ligacao',
      aparelho,
      ultimoEnvio: enviados.length > 0 ? Date.now() : null,
      pausada: false,
    })
  })
}

/** Passa a guardar na nuvem os dados deste aparelho, no lugar do que houver lá. */
export async function ligarComEsteAparelho(nuvem: Nuvem, db = banco): Promise<void> {
  const aparelho = novoUuid()
  await nuvem.ligar(aparelho, true)
  await registrarLigacao(db, aparelho, [])
  await sincronizar(nuvem, db)
}

/** Troca os dados deste aparelho pelos da nuvem e continua o backup daqui. */
export async function ligarRestaurando(nuvem: Nuvem, db = banco): Promise<void> {
  const registros = await nuvem.baixar()
  const de = (tabela: Tabela) => registros.filter((r) => r.tabela === tabela).map((r) => r.dados)
  const conteudo = {
    formato: 'repete',
    versao: 2,
    academias: de('academias'),
    treinos: de('treinos'),
    trocas: de('trocas'),
    sessoes: de('sessoes'),
    series: de('series'),
    corpo: de('corpo'),
    ajustes: de('ajustes')[0],
  }
  // Passa pela mesma conferência do arquivo antes de tocar nos dados atuais.
  const backup = lerBackup(JSON.stringify(conteudo))
  const aparelho = novoUuid()
  await nuvem.ligar(aparelho, false)
  await db.ligacao.clear()
  await restaurarBackup(backup, db)
  await registrarLigacao(db, aparelho, await lerTudo(db))
}

export async function desligarBackup(db = banco): Promise<void> {
  await db.transaction('rw', db.ligacao, db.enviados, async () => {
    await db.ligacao.clear()
    await db.enviados.clear()
  })
}

/** O identificador do aparelho precisa do formato com traços que o Postgres lê. */
function novoUuid(): string {
  const id = novoId().replaceAll('-', '')
  return [8, 12, 16, 20].reduceRight(
    (texto, corte) => `${texto.slice(0, corte)}-${texto.slice(corte)}`,
    id,
  )
}
