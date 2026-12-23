import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

/** Usa na prévia os mesmos cabeçalhos da publicação, para os testes valerem. */
function cabecalhos(): Record<string, string> {
  const [geral = ''] = readFileSync('public/_headers', 'utf8').split('\n\n')
  const linhas = geral.split('\n').slice(1)
  return Object.fromEntries(
    linhas.map((linha) => {
      const corte = linha.indexOf(':')
      return [linha.slice(0, corte).trim(), linha.slice(corte + 1).trim()]
    }),
  )
}

export default defineConfig({
  preview: { headers: cabecalhos() },
  // Fontes embutidas no CSS seriam bloqueadas pela política de segurança.
  build: { assetsInlineLimit: 0 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icone.svg', 'icone-180.png'],
      workbox: {
        // Tudo entra no cache na instalação, inclusive as ilustrações, para o
        // app funcionar inteiro sem internet.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        globIgnores: ['**/*cyrillic*', '**/*greek*'],
      },
      manifest: {
        name: 'Repete',
        short_name: 'Repete',
        description: 'Seu último treino, repetido com um toque.',
        lang: 'pt-BR',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#17191c',
        theme_color: '#17191c',
        icons: [
          { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
})
