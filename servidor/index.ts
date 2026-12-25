import { DurableObject } from 'cloudflare:workers'
import {
  type Aviso,
  LIMITE_DO_TEXTO,
  lerItens,
  type PedidoDeAjuste,
} from '../src/dominio/ajuste.ts'
import { equipamentos } from '../src/dominio/catalogo.ts'
import { Caixa, DOLAR } from './caixa.ts'
import { custoMaximo, pedirProposta } from './ia.ts'

export interface Env {
  ASSISTENTE: DurableObjectNamespace<Assistente>
  SUPABASE_URL: string
  SUPABASE_KEY: string
  LIMITE_MENSAL_USD: string
  /** Segredo cadastrado no painel. Sem ele, a IA fica desligada. */
  ANTHROPIC_API_KEY?: string
  /** Só nos testes, para falar com uma IA simulada. */
  ANTHROPIC_BASE_URL?: string
}

const TAMANHO_MAXIMO = 30_000
const SINAL_DE_VIDA = 5_000
const UMA_HORA = 60 * 60 * 1000

const falha = (status: number, mensagem: string) =>
  Response.json({ mensagem }, { status, headers: { 'Cache-Control': 'no-store' } })

/**
 * Existe um só no mundo todo, então o gasto é contado em um lugar e dois
 * pedidos ao mesmo tempo não passam juntos do limite.
 */
export class Assistente extends DurableObject<Env> {
  private readonly caixa: Caixa
  private readonly andamento = new Map<string, Promise<Aviso>>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.caixa = new Caixa(ctx.storage.sql, Number(env.LIMITE_MENSAL_USD) * DOLAR)
  }

  override async fetch(entrada: Request): Promise<Response> {
    const pedido = await entrada.json<PedidoDeAjuste>()
    const resposta = this.andamento.get(pedido.id) ?? this.comecar(pedido)

    // Sem nada chegando, o celular desiste da conexão antes de a IA terminar.
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
    const escritor = writable.getWriter()
    const enviar = (aviso: Aviso) =>
      escritor.write(new TextEncoder().encode(`${JSON.stringify(aviso)}\n`)).catch(() => {})
    void enviar({ tipo: 'andamento' })
    const sinal = setInterval(() => void enviar({ tipo: 'andamento' }), SINAL_DE_VIDA)
    // O pedido termina e é anotado mesmo que o celular perca a conexão.
    this.ctx.waitUntil(
      resposta.then(async (aviso) => {
        clearInterval(sinal)
        await enviar(aviso)
        await escritor.close().catch(() => {})
      }),
    )
    return new Response(readable, {
      headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' },
    })
  }

  private comecar(pedido: PedidoDeAjuste): Promise<Aviso> {
    const resposta = this.responder(pedido).finally(() => this.andamento.delete(pedido.id))
    this.andamento.set(pedido.id, resposta)
    return resposta
  }

  private async responder(pedido: PedidoDeAjuste): Promise<Aviso> {
    const situacao = this.caixa.reservar(pedido.id, custoMaximo(pedido))
    if (situacao === 'sem-saldo') {
      return { tipo: 'falha', mensagem: 'O limite de gasto com IA deste mês acabou.' }
    }
    if (situacao !== 'novo') {
      const guardada = this.caixa.resposta(pedido.id)
      if (guardada) return JSON.parse(guardada)
      return { tipo: 'falha', mensagem: 'O pedido foi interrompido. Peça de novo.' }
    }
    const retorno = await pedirProposta(pedido, {
      chave: this.env.ANTHROPIC_API_KEY ?? '',
      endereco: this.env.ANTHROPIC_BASE_URL,
    })
    const aviso: Aviso =
      'proposta' in retorno
        ? { tipo: 'proposta', proposta: retorno.proposta }
        : { tipo: 'falha', mensagem: retorno.mensagem }
    this.caixa.concluir(pedido.id, JSON.stringify(aviso), retorno.custo)
    await this.ctx.storage.setAlarm(Date.now() + UMA_HORA)
    return aviso
  }

  override alarm(): void {
    this.caixa.esquecerRespostas()
  }
}

/** O cadastro do backup é fechado, então quem tem conta é quem pode usar a IA. */
async function temConta(entrada: Request, env: Env): Promise<boolean> {
  const acesso = entrada.headers.get('Authorization')
  if (!acesso?.startsWith('Bearer ')) return false
  const resposta = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: acesso, apikey: env.SUPABASE_KEY },
  })
  return resposta.ok
}

function lerPedido(texto: string): PedidoDeAjuste | null {
  try {
    const dados = JSON.parse(texto) as PedidoDeAjuste
    const pedido: PedidoDeAjuste = {
      id: String(dados.id),
      texto: String(dados.texto).trim().slice(0, LIMITE_DO_TEXTO),
      treino: { nome: String(dados.treino.nome), itens: lerItens(dados.treino.itens) },
      academia: {
        nome: String(dados.academia.nome),
        equipamentos: equipamentos.filter((e) => dados.academia.equipamentos.includes(e)),
      },
      cuidarLombar: dados.cuidarLombar === true,
      orientacoes: dados.orientacoes.map((o) => ({
        titulo: String(o.titulo),
        texto: String(o.texto),
      })),
    }
    return /^[\w-]{16,64}$/.test(pedido.id) && pedido.texto ? pedido : null
  } catch {
    return null
  }
}

export default {
  async fetch(entrada, env) {
    if (new URL(entrada.url).pathname !== '/api/ajuste') return falha(404, 'Não encontrado.')
    // O app pergunta antes, para só mostrar o botão quando houver IA.
    if (entrada.method === 'GET') {
      const ligada = Boolean(env.ANTHROPIC_API_KEY)
      return Response.json({ ligada }, { headers: { 'Cache-Control': 'no-store' } })
    }
    if (entrada.method !== 'POST') return falha(405, 'Use GET ou POST.')
    if (!env.ANTHROPIC_API_KEY) return falha(503, 'A IA ainda não foi ligada neste app.')
    if (!(await temConta(entrada, env))) {
      return falha(401, 'Entre de novo na conta do backup, em Ajustes, para usar a IA.')
    }
    const texto = await entrada.text()
    const pedido = texto.length <= TAMANHO_MAXIMO ? lerPedido(texto) : null
    if (!pedido) return falha(400, 'Não deu para entender o pedido.')
    const unico = env.ASSISTENTE.get(env.ASSISTENTE.idFromName('unico'))
    return unico.fetch('https://assistente/', { method: 'POST', body: JSON.stringify(pedido) })
  },
} satisfies ExportedHandler<Env>
