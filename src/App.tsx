import { useEffect, useRef, useState } from 'react'
import { Link, Redirect, Route, Router, Switch, useLocation } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import { manterBackup } from './dados/envio'
import { emDemonstracao } from './dados/modo'
import type { MedidaCorporal } from './dominio/tipos'
import { ContextoDados, useCarregarDados } from './ganchos'
import { AcademiaTela } from './telas/AcademiaTela'
import { AjustesTela } from './telas/AjustesTela'
import { Evolucao, EvolucaoCorpo, EvolucaoExercicio } from './telas/Evolucao'
import { Fim } from './telas/Fim'
import { Fotos } from './telas/Fotos'
import { Historico, HistoricoSessao } from './telas/Historico'
import { Hoje } from './telas/Hoje'
import { MontarPlano } from './telas/MontarPlano'
import { PrimeiraVez } from './telas/PrimeiraVez'
import { Semana } from './telas/Semana'
import { TreinoAtivo } from './telas/TreinoAtivo'
import { TreinoPlano } from './telas/TreinoPlano'
import { Trocas } from './telas/Trocas'

const ABAS = [
  { rota: '/', nome: 'Hoje', icone: 'M3 12h3M18 12h3M6 7v10M9 5v14M15 5v14M18 7v10M9 12h6' },
  { rota: '/semana', nome: 'Semana', icone: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { rota: '/evolucao', nome: 'Evolução', icone: 'M4 19h16M5 15l5-5 4 3 6-7M15 6h5v5' },
  { rota: '/ajustes', nome: 'Ajustes', icone: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' },
]

function Abas() {
  const [local] = useLocation()
  return (
    <nav className="abas" aria-label="Principal">
      {ABAS.map(({ rota, nome, icone }) => {
        const aqui = local.startsWith('/historico') ? '/evolucao' : local
        const ativa = rota === '/' ? aqui === '/' : aqui.startsWith(rota)
        return (
          <Link key={rota} href={rota} aria-current={ativa ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={icone} />
            </svg>
            {nome}
          </Link>
        )
      })}
    </nav>
  )
}

/** Mostra uma falha ao salvar, que de outra forma passaria despercebida. */
function AvisoDeFalha() {
  const [falhou, setFalhou] = useState(false)
  useEffect(() => {
    const mostrar = () => setFalhou(true)
    window.addEventListener('unhandledrejection', mostrar)
    return () => window.removeEventListener('unhandledrejection', mostrar)
  }, [])
  if (!falhou) return null
  return (
    <div className="falha" role="alert">
      <span>A última ação não foi salva. Feche o app, abra de novo e confira.</span>
      <button type="button" className="texto-botao" onClick={() => setFalhou(false)}>
        Entendi
      </button>
    </div>
  )
}

/** Some durante o treino, que precisa da tela inteira. */
function FaixaDaDemonstracao() {
  const [local] = useLocation()
  if (!emDemonstracao || local === '/treino') return null
  return (
    <aside className="faixa" aria-label="Demonstração">
      <span>Demonstração com dados fictícios</span>
      <a href="/">Usar o app</a>
    </aside>
  )
}

function Telas() {
  const dados = useCarregarDados()
  const [local] = useLocation()
  const rolagem = useRef<HTMLElement>(null)

  useEffect(() => {
    rolagem.current?.scrollTo(0, 0)
  }, [local])

  if (dados === undefined) return null
  if (dados === null) return <PrimeiraVez />

  const semAbas = local === '/treino' || local === '/semana/montar' || local.startsWith('/fim/')
  return (
    <ContextoDados value={dados}>
      <main className="rolagem" ref={rolagem}>
        <Switch>
          <Route path="/" component={Hoje} />
          <Route path="/treino" component={TreinoAtivo} />
          <Route path="/fim/:id">{({ id }) => <Fim id={id} />}</Route>
          <Route path="/semana" component={Semana} />
          <Route path="/semana/montar" component={MontarPlano} />
          <Route path="/semana/:id">{({ id }) => <TreinoPlano key={id} id={id} />}</Route>
          <Route path="/evolucao" component={Evolucao} />
          <Route path="/evolucao/exercicio/:id">
            {({ id }) => <EvolucaoExercicio key={id} id={id} />}
          </Route>
          <Route path="/evolucao/corpo/:medida">
            {({ medida }) => <EvolucaoCorpo medida={medida as MedidaCorporal} />}
          </Route>
          <Route path="/evolucao/fotos" component={Fotos} />
          <Route path="/historico" component={Historico} />
          <Route path="/historico/:id">{({ id }) => <HistoricoSessao id={id} />}</Route>
          <Route path="/ajustes" component={AjustesTela} />
          <Route path="/ajustes/academia/:id">
            {({ id }) => <AcademiaTela key={id} id={id} />}
          </Route>
          <Route path="/ajustes/trocas" component={Trocas} />
          <Route>
            <Redirect to="/" replace />
          </Route>
        </Switch>
      </main>
      {!semAbas && <Abas />}
    </ContextoDados>
  )
}

export function App() {
  useEffect(manterBackup, [])
  return (
    <Router hook={useHashLocation}>
      <div className="app">
        <FaixaDaDemonstracao />
        <Telas />
        <AvisoDeFalha />
      </div>
    </Router>
  )
}
