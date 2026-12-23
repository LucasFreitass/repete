import '@fontsource/sofia-sans-extra-condensed/latin-800.css'
import '@fontsource/sofia-sans-extra-condensed/latin-ext-800.css'
import '@fontsource-variable/sofia-sans/wght.css'
import './estilo.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { emDemonstracao } from './dados/modo'

if (emDemonstracao) {
  const { prepararDemonstracao } = await import('./dados/demonstracao')
  await prepararDemonstracao()
}

const raiz = document.getElementById('raiz')
if (raiz) {
  createRoot(raiz).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
