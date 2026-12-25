import {
  compararItens,
  descreverCatalogo,
  type ItemProposto,
  lerItens,
  type Mudanca,
  minutosDoTreino,
} from './ajuste'
import { buscarExercicio, catalogo, existeExercicio } from './catalogo'
import { diasLongos } from './semana'
import type { Academia, Cor, Orientacao, Treino } from './tipos'
import { disponivel } from './trocas'

export const nomeObjetivo = {
  musculo: 'Ganhar músculo',
  emagrecer: 'Emagrecer',
  forca: 'Ganhar força',
  voltar: 'Voltar a treinar',
}
export type Objetivo = keyof typeof nomeObjetivo

export interface RespostasDoPlano {
  objetivo: Objetivo
  dias: number
  minutos: number
  texto: string
  /** Levar também a lombar e as orientações pessoais, que podem citar saúde. */
  cuidados: boolean
}

export interface TreinoProposto {
  nome: string
  /** 1 é segunda e 7 é domingo. */
  diaSemana: number
  aquecimento: string
  itens: ItemProposto[]
}

export interface PlanoProposto {
  resumo: string
  /** Vazio quando a IA não conseguiu atender. O resumo explica o motivo. */
  treinos: TreinoProposto[]
}

export interface PedidoDePlano {
  respostas: RespostasDoPlano
  academia: Academia
  cuidarLombar: boolean
  orientacoes: Orientacao[]
  /** Presente quando a pessoa quer mudar uma proposta que já recebeu. */
  ajuste?: { plano: PlanoProposto; texto: string }
}

export const LIMITE_DO_PEDIDO = 600
const MAXIMO_DE_TREINOS = 7
const CORES: Cor[] = ['vermelha', 'azul', 'amarela', 'verde', 'branca', 'presilha']

/* Escrever o pedido */

const ABERTURA = 'Monte um plano de musculação para eu usar no Repete, um app de treino.'

const MODELO = `{
  "resumo": "Duas frases sobre o plano.",
  "treinos": [
    {
      "nome": "Peito e tríceps",
      "dia": 1,
      "aquecimento": "5 minutos de bicicleta leve.",
      "exercicios": [
        { "codigo": "supino-maquina", "series": 3, "min": 10, "max": 12, "descanso": 90 },
        { "codigo": "bicicleta", "alvo": "10 min" }
      ]
    }
  ]
}`

const bloco = (texto: string) => `\`\`\`json\n${texto}\n\`\`\``

/** O plano como a IA escreve, para ela partir do que a pessoa já viu. */
function escreverPlano({ resumo, treinos }: PlanoProposto): string {
  return JSON.stringify({
    resumo,
    treinos: treinos.map(({ nome, diaSemana, aquecimento, itens }) => ({
      nome,
      dia: diaSemana,
      aquecimento,
      exercicios: itens.map(({ exercicioId: codigo, series, min, max, descanso, alvo }) =>
        alvo ? { codigo, alvo } : { codigo, series, min, max, descanso },
      ),
    })),
  })
}

/**
 * Texto que a pessoa copia e cola na IA que já usa. Leva tudo a cada vez, para
 * funcionar na mesma conversa ou em uma nova.
 */
export function escreverPedidoDePlano(pedido: PedidoDePlano): string {
  const { respostas, academia, cuidarLombar, orientacoes, ajuste } = pedido
  const jogos = academia.jogos.map(
    ({ nome, diaSemana }) => `${nome} (${diasLongos[diaSemana - 1]})`,
  )
  const quero = [
    `Objetivo: ${nomeObjetivo[respostas.objetivo].toLowerCase()}`,
    `Dias de treino por semana: ${respostas.dias}`,
    `Tempo por treino: uns ${respostas.minutos} minutos`,
    respostas.texto.trim() && `Priorizar ou evitar: ${respostas.texto.trim()}`,
    jogos.length > 0 && `Outros esportes na semana: ${jogos.join(', ')}`,
    respostas.cuidados &&
      cuidarLombar &&
      'Cuido da lombar: evite os exercícios marcados como "exige da lombar"',
    ...(respostas.cuidados ? orientacoes.map(({ titulo, texto }) => `${titulo}: ${texto}`) : []),
  ].filter((linha) => typeof linha === 'string' && linha !== '')

  return [
    `${ABERTURA} Vou colar a sua resposta no app, então siga o formato do final.`,
    `O que eu quero:\n${quero.map((linha) => `- ${linha}`).join('\n')}`,
    ajuste &&
      `Este é o plano que você já montou:\n${bloco(escreverPlano(ajuste.plano))}\nO que eu quero mudar: ${ajuste.texto.trim()}\nDevolva o plano inteiro, mudando só o que esse pedido exige.`,
    `Regras:
- Use só os exercícios da lista, pelo código, sem repetir nenhum no mesmo treino. Se eu pedir um que não está nela, escolha o mais parecido e conte no resumo.
- Para o tempo do treino, conte 5 minutos de aquecimento e, em cada série, 45 segundos (90 quando é um lado por vez) mais o descanso.
- Deixe descanso entre os dias que trabalham os mesmos músculos.
- Se eu citar dor ou problema de saúde, evite o que força a região e diga no resumo para eu falar com um profissional. Não dê diagnóstico nem fale de remédios.`,
    `Exercícios (código | nome | grupo | como se mede):\n${descreverCatalogo(
      catalogo.filter((exercicio) => disponivel(exercicio, academia)),
    )}`,
    `Formato: responda só com um bloco de código JSON, assim:\n${bloco(MODELO)}
- dia: 1 é segunda e 7 é domingo.
- min e max são a faixa de repetições, ou de segundos nos exercícios medidos em segundos. descanso é em segundos.
- Nos exercícios de texto livre, mande só o código e o alvo.
- resumo: em português simples, falando comigo, sem citar os códigos.`,
  ]
    .filter((parte) => typeof parte === 'string')
    .join('\n\n')
}

/* Ler a resposta */

/** Erro com um texto pronto para mostrar. */
export class RespostaInvalida extends Error {}

export interface RespostaLida {
  plano: PlanoProposto
  /** Exercícios que a IA citou e o app não tem. */
  desconhecidos: string[]
}

type Objeto = Record<string, unknown>
const objeto = (valor: unknown): valor is Objeto =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const lista = (valor: unknown): Objeto[] => (Array.isArray(valor) ? valor.filter(objeto) : [])
const frase = (valor: unknown, limite: number) =>
  typeof valor === 'string' ? valor.trim().slice(0, limite) : ''

const simples = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

const porNome = new Map(catalogo.map(({ id, nome }) => [simples(nome), id]))

/** Aceita o JSON puro, em bloco de código ou no meio de uma conversa. */
function acharJson(texto: string): Objeto | null {
  const blocos = [...texto.matchAll(/```(?:\w+)?\s*([\s\S]*?)```/g)].map(([, dentro]) => dentro)
  const solto = texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1)
  for (const tentativa of [...blocos.reverse(), solto]) {
    if (!tentativa) continue
    // Alguns teclados e apps trocam as aspas, e vírgula sobrando é comum.
    const limpo = tentativa.replace(/[“”]/g, '"').replace(/,(\s*[}\]])/g, '$1')
    for (const candidato of [tentativa, limpo]) {
      try {
        const dados: unknown = JSON.parse(candidato)
        if (objeto(dados) && Array.isArray(dados.treinos)) return dados
      } catch {
        // Tenta o próximo.
      }
    }
  }
  return null
}

function lerDia(valor: unknown): number | null {
  const numero = Number(valor)
  if (Number.isInteger(numero) && numero >= 1 && numero <= 7) return numero
  if (typeof valor !== 'string') return null
  const indice = diasLongos.findIndex((dia) => simples(valor).startsWith(simples(dia).slice(0, 3)))
  return indice >= 0 ? indice + 1 : null
}

/** Confere tudo o que veio da IA. Só passam exercícios que o app tem. */
export function lerResposta(texto: string): RespostaLida {
  if (texto.includes(ABERTURA)) {
    throw new RespostaInvalida('Este é o pedido, não a resposta. Copie o que a IA escreveu.')
  }
  const dados = acharJson(texto)
  if (!dados) {
    throw new RespostaInvalida(
      texto.includes('"treinos"')
        ? 'A resposta parece cortada. Peça para a IA escrever de novo e copie tudo.'
        : 'Não achei um plano nesse texto. Copie a resposta inteira da IA.',
    )
  }

  const desconhecidos = new Set<string>()
  const lidos = lista(dados.treinos)
    .slice(0, MAXIMO_DE_TREINOS)
    .map((treino) => {
      const itens = lista(treino.exercicios).flatMap((item) => {
        const citado = frase(item.codigo, 80) || frase(item.nome, 80)
        const exercicioId = existeExercicio(citado) ? citado : porNome.get(simples(citado))
        if (exercicioId) {
          return [{ ...item, exercicioId, porLado: buscarExercicio(exercicioId).umLadoPorVez }]
        }
        if (citado) desconhecidos.add(citado)
        return []
      })
      return {
        nome: frase(treino.nome, 40) || 'Treino',
        dia: lerDia(treino.dia),
        aquecimento: frase(treino.aquecimento, 200),
        itens: lerItens(itens),
      }
    })
    .filter(({ itens }) => itens.length > 0)

  // Sem um dia que dê para ler, o treino vai para o primeiro dia livre.
  const usados = new Set(lidos.map(({ dia }) => dia))
  const treinos = lidos
    .map(({ dia, ...treino }): TreinoProposto => {
      const diaSemana = dia ?? [1, 2, 3, 4, 5, 6, 7].find((livre) => !usados.has(livre)) ?? 1
      usados.add(diaSemana)
      return { ...treino, diaSemana }
    })
    .sort((a, b) => a.diaSemana - b.diaSemana)

  const resumo = frase(dados.resumo, 600)
  if (treinos.length === 0 && !resumo) {
    throw new RespostaInvalida('A resposta veio sem treinos. Peça para a IA montar de novo.')
  }
  return { plano: { resumo, treinos }, desconhecidos: [...desconhecidos] }
}

/* Usar a proposta */

export const montarTreinos = (plano: PlanoProposto, novoId: () => string): Treino[] =>
  plano.treinos.map(({ nome, diaSemana, aquecimento, itens }, indice) => ({
    id: novoId(),
    ordem: indice + 1,
    nome,
    diaSemana,
    cor: CORES[indice % CORES.length] ?? 'azul',
    minutos: minutosDoTreino(itens),
    aquecimento,
    prioridade: indice + 1,
    itens: itens.map((item) => ({ ...item, id: novoId() })),
  }))

export interface MudancaNoPlano {
  treino: TreinoProposto
  tipo: 'novo' | 'sai' | 'muda' | 'igual'
  /** Dia e nome de antes, quando mudaram. */
  antes: string[]
  mudancas: Mudanca[]
}

/** Compara duas propostas, juntando os treinos pelo nome e depois pelo dia. */
export function compararPlanos(antes: PlanoProposto, depois: PlanoProposto): MudancaNoPlano[] {
  const sobram = new Set(antes.treinos)
  const pares = new Map<TreinoProposto, TreinoProposto>()
  const juntar = (combina: (a: TreinoProposto, b: TreinoProposto) => boolean) => {
    for (const treino of depois.treinos) {
      if (pares.has(treino)) continue
      const par = [...sobram].find((antigo) => combina(antigo, treino))
      if (!par) continue
      pares.set(treino, par)
      sobram.delete(par)
    }
  }
  juntar((a, b) => simples(a.nome) === simples(b.nome) && a.diaSemana === b.diaSemana)
  juntar((a, b) => simples(a.nome) === simples(b.nome))
  juntar((a, b) => a.diaSemana === b.diaSemana)

  const ficam = depois.treinos.map((treino): MudancaNoPlano => {
    const era = pares.get(treino)
    if (!era) return { treino, tipo: 'novo', antes: [], mudancas: [] }
    const mudancas = compararItens(era.itens, treino.itens)
    const notas = [
      era.diaSemana !== treino.diaSemana && `antes: ${diasLongos[era.diaSemana - 1]}`,
      simples(era.nome) !== simples(treino.nome) && `antes: ${era.nome}`,
    ].filter((nota) => nota !== false)
    const igual = notas.length === 0 && mudancas.every(({ tipo }) => tipo === 'igual')
    return { treino, tipo: igual ? 'igual' : 'muda', antes: notas, mudancas }
  })
  const saem = [...sobram].map(
    (treino): MudancaNoPlano => ({ treino, tipo: 'sai', antes: [], mudancas: [] }),
  )
  return [...ficam, ...saem]
}
