import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { responderComoIA } from '../e2e/ia-simulada'
import { Caixa, DOLAR, type Sql } from '../servidor/caixa'
import { custoDe, custoMaximo, escreverPedido, pedirProposta } from '../servidor/ia'
import type { PedidoDeAjuste } from '../src/dominio/ajuste'

const AGORA = Date.UTC(2026, 11, 23, 12)
const HORA = 60 * 60 * 1000

function sqlite(): Sql {
  const banco = new DatabaseSync(':memory:')
  return {
    exec: (consulta, ...valores) => {
      const linhas = banco.prepare(consulta).all(...valores)
      return { toArray: () => linhas as object[] }
    },
  }
}

describe('controle de gasto', () => {
  it('reserva o pior caso, acerta para o valor real e bloqueia no limite', () => {
    const caixa = new Caixa(sqlite(), 1 * DOLAR)
    expect(caixa.reservar('a', 0.6 * DOLAR, AGORA)).toBe('novo')
    expect(caixa.reservar('b', 0.6 * DOLAR, AGORA)).toBe('sem-saldo')
    caixa.concluir('a', 'pronta', 0.1 * DOLAR)
    expect(caixa.gasto(AGORA)).toBe(0.1 * DOLAR)
    expect(caixa.reservar('b', 0.6 * DOLAR, AGORA)).toBe('novo')
  })

  it('mantém a reserva quando não dá para saber quanto custou', () => {
    const caixa = new Caixa(sqlite(), 1 * DOLAR)
    caixa.reservar('a', 0.6 * DOLAR, AGORA)
    caixa.concluir('a', 'falha')
    expect(caixa.gasto(AGORA)).toBe(0.6 * DOLAR)
  })

  it('não cobra de novo o mesmo pedido e avisa quando ele foi interrompido', () => {
    const caixa = new Caixa(sqlite(), 1 * DOLAR)
    caixa.reservar('a', 100, AGORA)
    expect(caixa.reservar('a', 100, AGORA)).toBe('interrompido')
    caixa.concluir('a', 'pronta', 50)
    expect(caixa.reservar('a', 100, AGORA)).toBe('respondido')
    expect(caixa.resposta('a')).toBe('pronta')
    expect(caixa.gasto(AGORA)).toBe(50)
  })

  it('recomeça no mês seguinte e apaga as respostas depois de uma hora', () => {
    const caixa = new Caixa(sqlite(), 1 * DOLAR)
    caixa.reservar('a', DOLAR, AGORA)
    caixa.concluir('a', 'pronta', DOLAR)
    caixa.esquecerRespostas(AGORA + HORA / 2)
    expect(caixa.resposta('a')).toBe('pronta')
    caixa.esquecerRespostas(AGORA + HORA)
    expect(caixa.resposta('a')).toBe('')
    expect(caixa.gasto(AGORA)).toBe(DOLAR)
    expect(caixa.gasto(Date.UTC(2027, 0, 1))).toBe(0)
  })
})

const pedido = (texto: string): PedidoDeAjuste => ({
  id: 'pedido-de-teste-1',
  texto,
  treino: {
    nome: 'Pernas',
    itens: [{ exercicioId: 'leg-press', series: 3, min: 10, max: 12, descanso: 90 }],
  },
  academia: { nome: 'Hotel', equipamentos: ['halteres', 'banco'] },
  cuidarLombar: true,
  orientacoes: [{ titulo: 'Água', texto: 'Beber durante o treino.' }],
})

describe('pedido à IA', () => {
  let responder: (resposta: ServerResponse, corpo: string) => void
  let chamadas = 0
  let endereco = ''
  const servidor = createServer(async (entrada, resposta) => {
    let corpo = ''
    for await (const parte of entrada) corpo += parte
    chamadas++
    responder(resposta, corpo)
  })

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    chamadas = 0
    await new Promise<void>((pronto) => servidor.listen(0, pronto))
    endereco = `http://localhost:${(servidor.address() as AddressInfo).port}`
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    servidor.closeAllConnections()
    await new Promise((pronto) => servidor.close(pronto))
  })
  const pedir = (texto = 'Só tenho halteres hoje') =>
    pedirProposta(pedido(texto), { chave: 'teste', endereco })

  it('leva o treino, os aparelhos, os cuidados e o pedido', () => {
    const texto = escreverPedido(pedido('Só tenho halteres hoje'))
    expect(texto).toContain('leg-press (Leg press 45°): 3 x 10 a 12, descanso 90 s')
    expect(texto).toContain('halteres (Halteres)')
    expect(texto).toContain('cuida da lombar')
    expect(texto).toContain('Água: Beber durante o treino.')
    expect(texto.endsWith('Pedido: Só tenho halteres hoje')).toBe(true)
  })

  it('devolve a proposta com o custo real, abaixo da reserva', async () => {
    let enviado = { model: '', system: '', output_config: { format: { type: '' } } }
    responder = (resposta, corpo) => {
      enviado = JSON.parse(corpo)
      responderComoIA(JSON.parse(corpo), resposta)
    }
    const retorno = await pedir()
    expect(retorno).toMatchObject({ custo: 36_000 })
    expect('proposta' in retorno && retorno.proposta.itens).toHaveLength(5)
    expect(custoMaximo(pedido('x'))).toBeGreaterThan(36_000)
    expect(custoMaximo(pedido('x'))).toBeLessThan(0.25 * DOLAR)
    expect(enviado).toMatchObject({
      model: 'claude-opus-5-6',
      output_config: { format: { type: 'json_schema' } },
    })
    // O que é pessoal vai na mensagem, nunca nas instruções fixas.
    expect(enviado.system).not.toContain('Água')
  })

  it('não cobra quando a chave é recusada', async () => {
    responder = (resposta) => {
      resposta.writeHead(401, { 'Content-Type': 'application/json' })
      resposta.end('{"type":"error","error":{"type":"authentication_error","message":"x"}}')
    }
    expect(await pedir()).toEqual({ mensagem: expect.stringContaining('chave'), custo: 0 })
    expect(chamadas).toBe(1)
  })

  it('deixa o custo em aberto quando a resposta cai no meio', async () => {
    responder = (resposta) => {
      resposta.writeHead(200, { 'Content-Type': 'text/event-stream' })
      resposta.write('event: ping\ndata: {"type":"ping"}\n\n', () => resposta.destroy())
    }
    const retorno = await pedir()
    expect(retorno).toEqual({ mensagem: expect.stringContaining('não respondeu') })
  })

  it('cobra, mas não mostra, uma resposta que não terminou direito', async () => {
    responder = (resposta, corpo) => {
      const fim = resposta.write.bind(resposta)
      resposta.write = ((parte: string) =>
        fim(parte.replace('"end_turn"', '"schema_enforcement_failed"'))) as typeof resposta.write
      responderComoIA(JSON.parse(corpo), resposta)
    }
    expect(await pedir()).toEqual({
      mensagem: expect.stringContaining('não conseguiu'),
      custo: custoDe({ input_tokens: 4000, output_tokens: 1000 }),
    })
  })
})
