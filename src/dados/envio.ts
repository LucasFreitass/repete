import Dexie from 'dexie'
import { FalhaNaNuvem, nuvem, temNuvem } from './nuvem'
import { sincronizar } from './sincronizar'

export interface Envio {
  enviando: boolean
  /** Texto da última falha, até um envio dar certo. */
  falha: FalhaNaNuvem | null
}

const DEPOIS_DE_MUDAR = 4_000
const AO_ABRIR = 1_000
const DEPOIS_DE_FALHAR = 60_000

let estado: Envio = { enviando: false, falha: null }
const ouvintes = new Set<() => void>()

function mudar(novo: Envio) {
  estado = novo
  for (const avisar of ouvintes) avisar()
}

export const lerEnvio = () => estado
export function ouvirEnvio(avisar: () => void): () => void {
  ouvintes.add(avisar)
  return () => ouvintes.delete(avisar)
}

let atual: Promise<void> | null = null
let deNovo = false

async function rodar(): Promise<void> {
  mudar({ ...estado, enviando: true })
  try {
    do {
      deNovo = false
      await sincronizar(nuvem)
    } while (deNovo)
    mudar({ enviando: false, falha: null })
  } catch (erro) {
    const falha =
      erro instanceof FalhaNaNuvem
        ? erro
        : new FalhaNaNuvem('servidor', 'O backup falhou. Seus dados continuam neste aparelho.')
    mudar({ enviando: false, falha })
  }
}

/** Nunca há dois envios ao mesmo tempo. Quem chega no meio pede mais uma volta. */
export function enviarAgora(): Promise<void> {
  if (atual) deNovo = true
  atual ??= rodar().finally(() => {
    atual = null
  })
  return atual
}

/** Envia pouco depois de cada mudança, ao abrir o app e quando a internet volta. */
export function manterBackup(): () => void {
  if (!temNuvem) return () => {}
  let espera: ReturnType<typeof setTimeout> | undefined
  const agendar = (demora: number) => {
    clearTimeout(espera)
    espera = setTimeout(async () => {
      await enviarAgora()
      if (estado.falha && estado.falha.tipo !== 'conta') agendar(DEPOIS_DE_FALHAR)
    }, demora)
  }
  const aoMudar = () => agendar(DEPOIS_DE_MUDAR)
  const aoVoltar = () => {
    if (document.visibilityState === 'visible') agendar(AO_ABRIR)
  }
  Dexie.on('storagemutated', aoMudar)
  window.addEventListener('online', aoVoltar)
  document.addEventListener('visibilitychange', aoVoltar)
  agendar(AO_ABRIR)
  return () => {
    clearTimeout(espera)
    Dexie.on.storagemutated.unsubscribe(aoMudar)
    window.removeEventListener('online', aoVoltar)
    document.removeEventListener('visibilitychange', aoVoltar)
  }
}
