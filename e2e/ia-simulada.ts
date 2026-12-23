import type { ServerResponse } from 'node:http'

/** Propostas prontas, escolhidas pelo que a pessoa escreveu. */
const RESPOSTAS: Record<string, object> = {
  halteres: {
    resumo: 'Troquei as máquinas por exercícios com halteres e mantive o foco nas pernas.',
    itens: [
      ['agachamento-goblet', 4, 10, 12, 90],
      ['agachamento-banco', 3, 10, 10, 60],
      ['afundo', 3, 10, 10, 60, true],
      ['terra-romeno', 3, 10, 10, 90],
      ['panturrilha-em-pe', 3, 15, 15, 45],
    ].map(([exercicioId, series, min, max, descanso, porLado = false]) => ({
      exercicioId,
      series,
      min,
      max,
      descanso,
      porLado,
      alvo: '',
    })),
  },
  receita: { resumo: 'Só consigo ajustar o seu treino. Conte o que mudou nele.', itens: [] },
}

interface Corpo {
  messages: { content: string }[]
}

let chamadas = 0

/** Responde em partes, no formato de eventos da API do Claude. */
export function responderComoIA({ messages }: Corpo, resposta: ServerResponse): void {
  const pedido = messages[0]?.content.split('Pedido: ').at(-1) ?? ''
  const chave = Object.keys(RESPOSTAS).find((palavra) => pedido.includes(palavra)) ?? 'receita'
  chamadas++
  const texto = JSON.stringify(
    pedido === 'conte' ? { resumo: `Chamada ${chamadas}`, itens: [] } : RESPOSTAS[chave],
  )
  const uso = { input_tokens: 4000, output_tokens: 1 }
  const eventos = [
    {
      type: 'message_start',
      message: {
        id: 'msg_teste',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-6',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: uso,
      },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: texto } },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { output_tokens: 1000 },
    },
    { type: 'message_stop' },
  ]
  resposta.writeHead(200, { 'Content-Type': 'text/event-stream' })
  for (const evento of eventos) {
    resposta.write(`event: ${evento.type}\ndata: ${JSON.stringify(evento)}\n\n`)
  }
  resposta.end()
}
