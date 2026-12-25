import { existeExercicio } from '../dominio/catalogo'
import type { RespostaLida, RespostasDoPlano } from '../dominio/plano'
import { emDemonstracao } from './modo'

export interface Rodada extends RespostaLida {
  /** O que a pessoa pediu para mudar. Vazio na primeira proposta. */
  ajuste: string
}

/**
 * Conversa com a IA em andamento. Fica no aparelho porque o iPhone costuma
 * fechar o app enquanto a pessoa está na outra tela, copiando a resposta.
 */
export interface Rascunho {
  versao: 1
  respostas: RespostasDoPlano
  rodadas: Rodada[]
  /** Mudança pedida que ainda não voltou com a resposta. */
  ajuste: string
  esperando: boolean
}

const CHAVE = emDemonstracao ? 'repete-demo-rascunho' : 'repete-rascunho'

export const rascunhoVazio = (): Rascunho => ({
  versao: 1,
  respostas: { objetivo: 'musculo', dias: 3, minutos: 45, texto: '', cuidados: true },
  rodadas: [],
  ajuste: '',
  esperando: false,
})

export function lerRascunho(): Rascunho {
  try {
    const lido = JSON.parse(localStorage.getItem(CHAVE) ?? '') as Rascunho
    const conhecidos = lido.rodadas.every(({ plano }) =>
      plano.treinos.every(({ itens }) => itens.every((item) => existeExercicio(item.exercicioId))),
    )
    if (lido.versao === 1 && conhecidos) return lido
  } catch {
    // Ainda não há rascunho, ou ele é de outra versão do app.
  }
  return rascunhoVazio()
}

export function guardarRascunho(rascunho: Rascunho): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(rascunho))
  } catch {
    // Sem espaço, o rascunho vale só enquanto o app estiver aberto.
  }
}

export const apagarRascunho = (): void => localStorage.removeItem(CHAVE)
