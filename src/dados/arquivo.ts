import { dataLocal } from '../dominio/semana'
import { gerarBackup } from './backup'
import { mudarAjustes } from './plano'

/** Abre a folha de compartilhar do iPhone ou, no computador, baixa o arquivo. */
export async function exportarArquivo(): Promise<boolean> {
  const conteudo = JSON.stringify(await gerarBackup())
  const arquivo = new File([conteudo], `treinos-${dataLocal()}.repete.json`, {
    type: 'application/json',
  })
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] })
    } catch (erro) {
      if (erro instanceof DOMException && erro.name === 'AbortError') return false
      throw erro
    }
  } else {
    const endereco = URL.createObjectURL(arquivo)
    const link = document.createElement('a')
    link.href = endereco
    link.download = arquivo.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(endereco), 1000)
  }
  await mudarAjustes({ ultimaExportacao: Date.now() })
  return true
}

/** Pede ao navegador para não apagar os dados quando faltar espaço. */
export async function protegerDados(): Promise<void> {
  await navigator.storage?.persist?.()
}
