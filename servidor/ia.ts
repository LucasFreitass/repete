import Anthropic from '@anthropic-ai/sdk'
import { lerProposta, type PedidoDeAjuste, type Proposta } from '../src/dominio/ajuste.ts'
import { buscarExercicio, catalogo, nomeEquipamento, nomeGrupo } from '../src/dominio/catalogo.ts'
import type { Medida } from '../src/dominio/tipos.ts'

const MODELO = 'claude-opus-5-6'
/** Preço por token, em milionésimos de dólar. Muda junto com o modelo. */
const PRECO = { entrada: 4, saida: 20 }
/** Inclui o raciocínio, que também é cobrado. */
const MAXIMO_DE_SAIDA = 8000
const TEMPO_LIMITE = 150_000

const nomeMedida: Record<Medida, string> = {
  carga: 'repetições com carga',
  corpo: 'repetições sem carga',
  tempo: 'segundos',
  livre: 'texto livre',
}

const linhasDoCatalogo = catalogo.map(({ id, nome, grupo, medida, equipamentos, lombar }) =>
  [
    id,
    nome,
    nomeGrupo[grupo],
    nomeMedida[medida],
    equipamentos.length > 0 ? equipamentos.join(' + ') : 'sem aparelho',
    ...(lombar ? ['exige da lombar'] : []),
  ].join(' | '),
)

const INSTRUCOES = `Você ajusta treinos no Repete, um app de musculação. A pessoa conta o que mudou (falta de aparelho, pouco tempo, cansaço, incômodo, preferência) e você devolve o treino inteiro já ajustado. O app mostra a sua proposta ao lado do treino atual, e ela decide se aceita.

Como ajustar:
- Mude só o que o pedido exige. O que ainda serve continua igual e na mesma ordem.
- Ao trocar um exercício, prefira outro do mesmo grupo muscular e com movimento parecido.
- Use só exercícios do catálogo, sem repetir nenhum.
- Use os aparelhos da academia informada. Se o pedido disser o que há no lugar, vale o que o pedido diz.
- Para caber em um tempo, conte 5 minutos de aquecimento e, em cada série, 45 segundos (90 quando é por lado) mais o descanso. Corte primeiro os exercícios menos importantes para o objetivo do treino e mantenha os principais.
- Se a pessoa citar dor ou incômodo, tire ou alivie o que força a região e diga no resumo para procurar um profissional se a dor continuar. Não dê diagnóstico nem fale de doses de remédio.
- As orientações pessoais, quando houver, valem para qualquer proposta.

Como preencher:
- min e max são a faixa de repetições, ou de segundos nos exercícios medidos em segundos. descanso é em segundos.
- porLado é verdadeiro quando a série é feita de um lado por vez.
- Nos exercícios de texto livre, escreva em alvo quanto fazer, como "10 a 15 min", e use series, min e max iguais a 1 e descanso 0. Nos outros, deixe alvo vazio.
- resumo: uma ou duas frases curtas, em português simples, falando com "você", sobre o que mudou e por quê. Não cite os códigos dos exercícios.
- Se o pedido não for sobre este treino, ou se não der para atender com o catálogo, devolva itens vazio e explique no resumo.

Catálogo (código | nome | grupo | como se mede | aparelhos):
${linhasDoCatalogo.join('\n')}`

const FORMATO = {
  type: 'object',
  properties: {
    resumo: { type: 'string' },
    itens: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          exercicioId: { type: 'string', enum: catalogo.map(({ id }) => id) },
          series: { type: 'integer' },
          min: { type: 'integer' },
          max: { type: 'integer' },
          descanso: { type: 'integer' },
          porLado: { type: 'boolean' },
          alvo: { type: 'string' },
        },
        required: ['exercicioId', 'series', 'min', 'max', 'descanso', 'porLado', 'alvo'],
        additionalProperties: false,
      },
    },
  },
  required: ['resumo', 'itens'],
  additionalProperties: false,
}

export function escreverPedido(pedido: PedidoDeAjuste): string {
  const { texto, treino, academia, cuidarLombar, orientacoes } = pedido
  const itens = treino.itens.map(({ exercicioId, series, min, max, descanso, porLado, alvo }) => {
    const { nome, medida } = buscarExercicio(exercicioId)
    if (medida === 'livre') return `- ${exercicioId} (${nome}): ${alvo}`
    const unidade = medida === 'tempo' ? ' s' : ''
    const lado = porLado ? ' por lado' : ''
    return `- ${exercicioId} (${nome}): ${series} x ${min} a ${max}${unidade}${lado}, descanso ${descanso} s`
  })
  const aparelhos = academia.equipamentos.map((e) => `${e} (${nomeEquipamento[e]})`)
  return [
    `Treino atual: ${treino.nome}\n${itens.join('\n')}`,
    `Academia: ${academia.nome}\nAparelhos: ${aparelhos.join(', ') || 'nenhum'}`,
    cuidarLombar &&
      'A pessoa cuida da lombar: evite os exercícios marcados como "exige da lombar", a não ser que já estejam no treino.',
    orientacoes.length > 0 &&
      `Orientações pessoais:\n${orientacoes.map((o) => `- ${o.titulo}: ${o.texto}`).join('\n')}`,
    `Pedido: ${texto}`,
  ]
    .filter((parte) => parte !== false)
    .join('\n\n')
}

/** Pior caso do pedido: dois caracteres por token e a saída inteira. */
export function custoMaximo(pedido: PedidoDeAjuste): number {
  const letras = INSTRUCOES.length + JSON.stringify(FORMATO).length + escreverPedido(pedido).length
  return Math.ceil(letras / 2) * PRECO.entrada + MAXIMO_DE_SAIDA * PRECO.saida
}

export function custoDe(uso: { input_tokens: number; output_tokens: number }): number {
  return uso.input_tokens * PRECO.entrada + uso.output_tokens * PRECO.saida
}

export type Retorno =
  | { proposta: Proposta; custo: number }
  /** Sem o custo, não dá para saber quanto foi cobrado. */
  | { mensagem: string; custo?: number }

const SEM_PROPOSTA = 'A IA não conseguiu montar uma proposta. Tente escrever de outro jeito.'

function explicarErro(erro: unknown): Retorno {
  // Só um erro com status chegou antes de a IA começar, então nada foi cobrado.
  const semCobranca = erro instanceof Anthropic.APIError && erro.status ? { custo: 0 } : {}
  if (
    erro instanceof Anthropic.AuthenticationError ||
    erro instanceof Anthropic.PermissionDeniedError
  ) {
    return { mensagem: 'A chave da IA não foi aceita. Confira a chave no Console.', custo: 0 }
  }
  if (erro instanceof Anthropic.RateLimitError) {
    return { mensagem: 'A IA está no limite de uso agora. Tente mais tarde.', custo: 0 }
  }
  if (erro instanceof Anthropic.BadRequestError) {
    return { mensagem: 'A IA recusou o pedido. Confira se ainda há crédito no Console.', custo: 0 }
  }
  return { mensagem: 'A IA não respondeu. Tente de novo em alguns minutos.', ...semCobranca }
}

export async function pedirProposta(
  pedido: PedidoDeAjuste,
  acesso: { chave: string; endereco?: string },
): Promise<Retorno> {
  // Repetir sozinho poderia cobrar duas vezes e anotar uma só.
  const cliente = new Anthropic({ apiKey: acesso.chave, baseURL: acesso.endereco, maxRetries: 0 })
  let mensagem: Anthropic.Message
  try {
    mensagem = await cliente.messages
      .stream(
        {
          model: MODELO,
          max_tokens: MAXIMO_DE_SAIDA,
          system: INSTRUCOES,
          messages: [{ role: 'user', content: escreverPedido(pedido) }],
          output_config: { effort: 'medium', format: { type: 'json_schema', schema: FORMATO } },
        },
        { signal: AbortSignal.timeout(TEMPO_LIMITE) },
      )
      .finalMessage()
  } catch (erro) {
    // O texto do pedido pode ter dados de saúde, então só o tipo vai para o registro.
    console.error('Falha na IA:', erro instanceof Error ? erro.name : typeof erro)
    return explicarErro(erro)
  }

  const custo = custoDe(mensagem.usage)
  if (mensagem.stop_reason !== 'end_turn') {
    console.error('Resposta sem proposta:', mensagem.stop_reason)
    return { mensagem: SEM_PROPOSTA, custo }
  }
  const texto = mensagem.content.findLast((bloco) => bloco.type === 'text')?.text ?? ''
  try {
    const proposta = lerProposta(JSON.parse(texto))
    return proposta ? { proposta, custo } : { mensagem: SEM_PROPOSTA, custo }
  } catch {
    return { mensagem: SEM_PROPOSTA, custo }
  }
}
