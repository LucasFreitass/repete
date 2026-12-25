import type { Aviso, PedidoDeAjuste, Proposta } from '../dominio/ajuste'
import { acessoDaConta } from './nuvem'

const TENTATIVAS = 3
const ENTRE_TENTATIVAS = 2_000

/** A IA respondeu que não dá, então tentar de novo não resolve. */
export class FalhaNoAjuste extends Error {}

let ligada: boolean | null = null

/** O que já se sabe nesta abertura do app, para o botão não piscar. */
export const iaConhecida = () => ligada === true

/** Só há IA quando o servidor tem a chave. Sem internet, vale como desligada. */
export async function iaLigada(): Promise<boolean> {
  if (ligada === null) {
    try {
      const resposta = await fetch('/api/ajuste')
      ligada = (await resposta.json()).ligada === true
    } catch {
      return false
    }
  }
  return ligada
}

async function tentar(pedido: PedidoDeAjuste, sinal: AbortSignal): Promise<Proposta> {
  const resposta = await fetch('/api/ajuste', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await acessoDaConta()}` },
    body: JSON.stringify(pedido),
    signal: sinal,
  })
  if (!resposta.ok) {
    const { mensagem } = await resposta.json().catch(() => ({ mensagem: null }))
    throw new FalhaNoAjuste(mensagem ?? 'A IA não respondeu. Tente de novo em alguns minutos.')
  }
  const linhas = (await resposta.text()).trim().split('\n')
  const aviso = JSON.parse(linhas.at(-1) ?? '') as Aviso
  if (aviso.tipo === 'falha') throw new FalhaNoAjuste(aviso.mensagem)
  if (aviso.tipo === 'andamento') throw new TypeError('A conexão caiu antes da resposta.')
  return aviso.proposta
}

/**
 * Se a conexão cair, repete o mesmo pedido. O servidor reconhece e devolve a
 * resposta que já tinha, então tentar de novo não gasta outra vez.
 */
export async function pedirAjuste(pedido: PedidoDeAjuste, sinal: AbortSignal): Promise<Proposta> {
  for (let vez = 1; ; vez++) {
    try {
      return await tentar(pedido, sinal)
    } catch (erro) {
      const caiu = erro instanceof TypeError || erro instanceof SyntaxError
      if (sinal.aborted || !caiu) throw erro
      if (vez === TENTATIVAS) {
        throw new FalhaNoAjuste('Não foi possível falar com a IA. Confira a internet.')
      }
      await new Promise((pronto) => setTimeout(pronto, ENTRE_TENTATIVAS))
    }
  }
}
