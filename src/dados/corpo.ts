import type { Foto, MedidaCorporal, Pose, RegistroCorporal } from '../dominio/tipos'
import { banco, novoId } from './banco'

/** Grava o dia inteiro. Um dia sem nenhum valor deixa de existir. */
export async function salvarCorpo(
  data: string,
  valores: RegistroCorporal['valores'],
  db = banco,
): Promise<void> {
  const informados = Object.fromEntries(
    Object.entries(valores).filter(([, valor]) => valor !== undefined && valor > 0),
  ) as Partial<Record<MedidaCorporal, number>>
  if (Object.keys(informados).length === 0) await db.corpo.delete(data)
  else await db.corpo.put({ id: data, valores: informados })
}

const LADO_MAXIMO = 1400

/** Reduz a foto. Desenhar de novo também descarta o local onde ela foi tirada. */
async function reduzir(arquivo: Blob): Promise<ArrayBuffer> {
  const original = await createImageBitmap(arquivo)
  const escala = Math.min(1, LADO_MAXIMO / Math.max(original.width, original.height))
  const tela = document.createElement('canvas')
  tela.width = Math.round(original.width * escala)
  tela.height = Math.round(original.height * escala)
  tela.getContext('2d')?.drawImage(original, 0, 0, tela.width, tela.height)
  original.close()
  const reduzida = await new Promise<Blob | null>((pronto) =>
    tela.toBlob(pronto, 'image/jpeg', 0.85),
  )
  if (!reduzida) throw new Error('Não foi possível ler a foto.')
  return reduzida.arrayBuffer()
}

export async function guardarFoto(
  arquivo: Blob,
  data: string,
  pose: Pose,
  db = banco,
): Promise<void> {
  await db.fotos.add({ id: novoId(), data, pose, imagem: await reduzir(arquivo) })
}

export async function mudarDataDaFoto(id: string, data: string, db = banco): Promise<void> {
  await db.fotos.update(id, { data })
}

export async function apagarFoto(id: string, db = banco): Promise<void> {
  await db.fotos.delete(id)
}

/** Abre a folha do iPhone, que oferece salvar no app Fotos. */
export async function compartilharFoto(foto: Foto): Promise<void> {
  const arquivo = new File([foto.imagem], `${foto.data}-${foto.pose}.jpg`, { type: 'image/jpeg' })
  try {
    await navigator.share({ files: [arquivo] })
  } catch (erro) {
    if (!(erro instanceof DOMException && erro.name === 'AbortError')) throw erro
  }
}
