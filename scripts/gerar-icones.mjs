// Gera os PNG do ícone a partir do SVG. Rode de novo só se o desenho mudar.
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const svg = await readFile('public/icone.svg', 'utf8')
const navegador = await chromium.launch({ channel: 'chrome' })
for (const lado of [180, 192, 512]) {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado } })
  await pagina.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`)
  await pagina.screenshot({ path: `public/icone-${lado}.png` })
}
await navegador.close()
