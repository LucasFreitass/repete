import { readFileSync, writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

/** Libera na política de segurança só o endereço do backup, quando existe. */
function lerCabecalhos(modo: string): string {
  const { VITE_SUPABASE_URL = '' } = loadEnv(modo, process.cwd())
  return readFileSync('public/_headers', 'utf8').replace(
    / ?\{nuvem\}/,
    ` ${VITE_SUPABASE_URL}`.trimEnd(),
  )
}

function gravarCabecalhos(modo: string): Plugin {
  let pasta = ''
  return {
    name: 'cabecalhos',
    apply: 'build',
    configResolved: ({ build }) => {
      pasta = build.outDir
    },
    writeBundle: () => writeFileSync(`${pasta}/_headers`, lerCabecalhos(modo)),
  }
}

/** Usa na prévia os mesmos cabeçalhos da publicação, para os testes valerem. */
function cabecalhosDaPrevia(modo: string): Record<string, string> {
  const [geral = ''] = lerCabecalhos(modo).split('\n\n')
  const linhas = geral.split('\n').slice(1)
  return Object.fromEntries(
    linhas.map((linha) => {
      const corte = linha.indexOf(':')
      return [linha.slice(0, corte).trim(), linha.slice(corte + 1).trim()]
    }),
  )
}

export default defineConfig(({ mode }) => ({
  preview: {
    headers: cabecalhosDaPrevia(mode),
    // Nos testes, o pedido à IA vai para o servidor rodando ao lado.
    proxy: { '/api': 'http://localhost:4182' },
  },
  // Fontes embutidas no CSS seriam bloqueadas pela política de segurança.
  build: { assetsInlineLimit: 0 },
  plugins: [
    react(),
    gravarCabecalhos(mode),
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
}))
