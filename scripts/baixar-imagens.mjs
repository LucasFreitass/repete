// Baixa as ilustrações usadas pelo app para public/exercicios.
// Elas não ficam no repositório: a licença do RepDB permite o uso em apps,
// com crédito, mas não a redistribuição do acervo.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'

const ORIGEM = 'https://raw.githubusercontent.com/sergei-argutin/exercise-dataset/HEAD/images/flat'
const DESTINO = new URL('../public/exercicios/', import.meta.url)
const EM_PARALELO = 8

const mapa = JSON.parse(
  await readFile(new URL('../src/dominio/imagens.json', import.meta.url), 'utf8'),
)
const fila = [...new Set(Object.values(mapa).flat())]
const total = fila.length
let baixadas = 0
const falhas = []

async function existe(arquivo) {
  return access(arquivo).then(
    () => true,
    () => false,
  )
}

async function trabalhar() {
  for (let nome = fila.pop(); nome; nome = fila.pop()) {
    const arquivo = new URL(`${nome}.webp`, DESTINO)
    if (await existe(arquivo)) continue
    try {
      const resposta = await fetch(`${ORIGEM}/${nome}.webp`)
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`)
      await writeFile(arquivo, Buffer.from(await resposta.arrayBuffer()))
      baixadas++
    } catch (erro) {
      falhas.push(`${nome}: ${erro.message}`)
    }
  }
}

await mkdir(DESTINO, { recursive: true })
await Promise.all(Array.from({ length: EM_PARALELO }, trabalhar))

console.log(`${total} ilustrações, ${baixadas} baixadas agora, ${falhas.length} falhas`)
if (falhas.length > 0) {
  console.error(falhas.join('\n'))
  process.exitCode = 1
}
