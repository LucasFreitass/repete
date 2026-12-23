import { tmpdir } from 'node:os'
import { defineConfig, devices } from '@playwright/test'

const naNuvem = Boolean(process.env.CI)
/** Pasta nova a cada vez, para o gasto simulado sempre começar do zero. */
const pastaDoServidor = `${tmpdir()}/repete-servidor-${process.pid}`

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 20_000,
  forbidOnly: naNuvem,
  retries: naNuvem ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4180',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chrome', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    // O motor do Safari roda só na nuvem, para não exigir outro navegador aqui.
    ...(naNuvem ? [{ name: 'safari', use: { ...devices['iPhone 15'] } }] : []),
  ],
  webServer: [
    {
      command: 'npx vite preview --mode teste --outDir dist-teste --port 4180 --strictPort',
      port: 4180,
      reuseExistingServer: false,
    },
    { command: 'node e2e/supabase-local.ts', port: 4181, reuseExistingServer: false },
    {
      command: [
        `npx wrangler dev --port 4182 --assets dist-teste --persist-to ${pastaDoServidor}`,
        '--var SUPABASE_URL:http://localhost:4181 ANTHROPIC_BASE_URL:http://localhost:4181/ia',
        'ANTHROPIC_API_KEY:chave-de-teste',
      ].join(' '),
      port: 4182,
      env: { WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
      reuseExistingServer: false,
    },
  ],
})
