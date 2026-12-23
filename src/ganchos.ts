import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useReducer, useState } from 'react'
import { banco, type Ligacao } from './dados/banco'
import { dataLocal } from './dominio/semana'
import type { Academia, Ajustes, RegistroCorporal, Sessao, Treino, Troca } from './dominio/tipos'

export interface Dados {
  academias: Academia[]
  academia: Academia
  treinos: Treino[]
  trocas: Troca[]
  sessoes: Sessao[]
  aberta: Sessao | undefined
  ajustes: Ajustes
  corpo: RegistroCorporal[]
  ligacao: Ligacao | undefined
}

export const ContextoDados = createContext<Dados | null>(null)

export function useDados(): Dados {
  const dados = useContext(ContextoDados)
  if (!dados) throw new Error('useDados precisa estar dentro do ContextoDados.')
  return dados
}

/** Indefinido enquanto carrega e nulo quando o app ainda não foi configurado. */
export function useCarregarDados(): Dados | null | undefined {
  return useLiveQuery(async () => {
    const [academias, treinos, trocas, sessoes, ajustes, corpo, ligacao] = await Promise.all([
      banco.academias.toArray(),
      banco.treinos.orderBy('ordem').toArray(),
      banco.trocas.toArray(),
      banco.sessoes.orderBy('data').reverse().toArray(),
      banco.ajustes.get('ajustes'),
      banco.corpo.toArray(),
      banco.ligacao.get('ligacao'),
    ])
    academias.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    const academia = academias.find((a) => a.id === ajustes?.academiaAtual) ?? academias[0]
    if (!ajustes || !academia) return null
    const aberta = sessoes.find((sessao) => sessao.aberta === 1)
    return { academias, academia, treinos, trocas, sessoes, aberta, ajustes, corpo, ligacao }
  })
}

/**
 * Relógio que só anda enquanto a tela precisa dele. Lê a hora a cada desenho,
 * porque um valor guardado apareceria atrasado no começo do descanso.
 */
export function useAgora(ativo: boolean): number {
  const [, redesenhar] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!ativo) return
    const intervalo = setInterval(redesenhar, 250)
    return () => clearInterval(intervalo)
  }, [ativo])
  return Date.now()
}

/** Impede a tela de apagar. O sistema solta a trava quando o app sai da frente. */
export function useTelaAcesa(): void {
  useEffect(() => {
    let trava: WakeLockSentinel | null = null
    let ativo = true
    const pedir = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      try {
        const nova = await navigator.wakeLock.request('screen')
        if (ativo) trava = nova
        else await nova.release()
      } catch {
        // Bateria fraca ou navegador sem suporte: o treino segue normalmente.
      }
    }
    pedir()
    document.addEventListener('visibilitychange', pedir)
    return () => {
      ativo = false
      document.removeEventListener('visibilitychange', pedir)
      trava?.release()
    }
  }, [])
}

/** Data atual, que se corrige quando o app volta aberto do dia anterior. */
export function useHoje(): Date {
  const [hoje, setHoje] = useState(() => new Date())
  useEffect(() => {
    const conferir = () =>
      setHoje((antes) => (dataLocal(antes) === dataLocal() ? antes : new Date()))
    const intervalo = setInterval(conferir, 60_000)
    document.addEventListener('visibilitychange', conferir)
    return () => {
      clearInterval(intervalo)
      document.removeEventListener('visibilitychange', conferir)
    }
  }, [])
  return hoje
}
