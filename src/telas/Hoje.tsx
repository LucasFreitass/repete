import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { BarraSemana } from '../componentes/BarraSemana'
import { Folha } from '../componentes/Folha'
import { ListaExercicios } from '../componentes/ListaExercicios'
import { BotaoDeAjuste } from '../componentes/PedirAjuste'
import { mudarAjustes } from '../dados/plano'
import { finalizarSessao, iniciarSessao } from '../dados/sessao'
import { horaDeMedir } from '../dominio/evolucao'
import { formatarData } from '../dominio/formato'
import {
  dataLocal,
  diaDaSemana,
  diasLongos,
  feitosNaSemana,
  type Momento,
  momentoDoTreino,
  quandoFez,
  treinoSugerido,
  treinosFixos,
} from '../dominio/semana'
import type { Treino } from '../dominio/tipos'
import { resolverTreino } from '../dominio/trocas'
import { useDados, useHoje } from '../ganchos'
import { prepararSom } from '../som'

const DIA = 24 * 60 * 60 * 1000
const DIAS_SEM_BACKUP = 14

function EscolherAcademia({ aoFechar }: { aoFechar: () => void }) {
  const { academias, academia } = useDados()
  return (
    <Folha titulo="Onde você vai treinar?" aoFechar={aoFechar}>
      <ul className="opcoes">
        {academias.map((opcao) => (
          <li key={opcao.id}>
            <button
              type="button"
              aria-pressed={opcao.id === academia.id}
              onClick={async () => {
                aoFechar()
                await mudarAjustes({ academiaAtual: opcao.id })
              }}
            >
              <span>{opcao.nome}</span>
              {opcao.id === academia.id && <small>Atual</small>}
            </button>
          </li>
        ))}
      </ul>
      <Link href="/ajustes" className="texto-botao">
        Editar academias
      </Link>
    </Folha>
  )
}

const acaoDoTreino: Record<Exclude<Momento, 'feito'>, string> = {
  hoje: 'Começar treino',
  repor: 'Repor treino',
  adiantar: 'Adiantar treino',
}

function legenda(treino: Treino, momento: Exclude<Momento, 'feito'>): string {
  const resumo = `${treino.itens.length} exercícios, ${treino.minutos} min`
  const dia = diasLongos[(treino.diaSemana ?? 1) - 1]
  if (momento === 'repor') return `Ficou faltando ${dia}. ${resumo}`
  if (momento === 'adiantar') return `Treino de ${dia}. ${resumo}`
  return resumo
}

export function Hoje() {
  const { academia, treinos, trocas, sessoes, aberta, ajustes, corpo, ligacao } = useDados()
  const [, navegar] = useLocation()
  const [escolhendo, setEscolhendo] = useState(false)
  const [tocado, setTocado] = useState<{ treinoId: string; data: string } | null>(null)
  const hoje = useHoje()

  const feitos = feitosNaSemana(sessoes, hoje)
  const fixos = treinosFixos(treinos)
  // O toque vale só hoje. Amanhã, o app volta sozinho para o treino do dia.
  const escolhido =
    tocado?.data === dataLocal(hoje) ? fixos.find((t) => t.id === tocado.treinoId) : undefined
  const treino = escolhido ?? treinoSugerido(treinos, feitos, hoje)
  const momento = treino && momentoDoTreino(treino, feitos, hoje)
  const itens = treino ? resolverTreino(treino, academia, trocas) : []
  const mudancas = itens.filter(({ motivo }) => motivo === 'automatica').length
  const jogo = academia.jogos.find((j) => j.diaSemana === diaDaSemana(hoje))
  const diarios = treinos.filter((t) => t.diaSemana === null && t.itens.length > 0)
  const feitosHoje = new Set(
    sessoes.filter((s) => s.fim !== null && s.data === dataLocal(hoje)).map((s) => s.treinoId),
  )
  const outroFeitoHoje = momento !== 'feito' && fixos.find((t) => feitosHoje.has(t.id))
  const concluidas = sessoes.filter((s) => s.fim !== null)
  const semBackup =
    concluidas.length > 0 &&
    Date.now() -
      Math.max(
        ligacao?.ultimoEnvio ?? 0,
        ajustes.ultimaExportacao ?? concluidas.at(-1)?.inicio ?? Date.now(),
      ) >
      DIAS_SEM_BACKUP * DIA

  async function comecar(escolhido: Treino) {
    prepararSom()
    await iniciarSessao(escolhido, academia, trocas)
    navegar('/treino')
  }

  return (
    <div className={`tela cor-${treino?.cor ?? 'presilha'}`}>
      <header className="topo">
        <button type="button" className="academia" onClick={() => setEscolhendo(true)}>
          {academia.nome}
          <svg viewBox="0 0 12 8" aria-hidden="true">
            <path d="M1 1.5l5 5 5-5" />
          </svg>
        </button>
        <span>{formatarData(dataLocal(hoje))}</span>
      </header>
      <BarraSemana
        treinos={fixos}
        feitos={feitos}
        hoje={diaDaSemana(hoje)}
        mostrado={treino?.id}
        aoTocar={({ id }) =>
          setTocado(id === escolhido?.id ? null : { treinoId: id, data: dataLocal(hoje) })
        }
      />

      {aberta && (
        <section className="cartao">
          <div>
            <h2>{aberta.nome}</h2>
            <p>
              {aberta.data === dataLocal(hoje)
                ? 'Treino em andamento'
                : `Ficou aberto desde ${formatarData(aberta.data)}`}
            </p>
          </div>
          <button
            type="button"
            className="texto-botao"
            onClick={() => void finalizarSessao(aberta.id)}
          >
            Encerrar
          </button>
        </section>
      )}

      {treino && momento ? (
        <>
          <h1 className="titulo">{treino.nome}</h1>
          <p className="legenda">
            {momento === 'feito'
              ? `Feito ${quandoFez(treino.id, sessoes, hoje)}.`
              : legenda(treino, momento)}
          </p>
          {outroFeitoHoje && (
            <p className="legenda">Hoje você já fez {outroFeitoHoje.nome.toLowerCase()}.</p>
          )}
          {jogo && <p className="legenda">Hoje também tem {jogo.nome.toLowerCase()}.</p>}
          {mudancas > 0 && (
            <p className="legenda">
              {mudancas === 1
                ? 'Um exercício mudou nesta academia.'
                : `${mudancas} exercícios mudaram nesta academia.`}{' '}
              <Link href="/ajustes/trocas">Revisar</Link>
            </p>
          )}
          {momento !== 'feito' && treino.aquecimento && (
            <p className="aquecimento">{treino.aquecimento}</p>
          )}
          {momento !== 'feito' && <BotaoDeAjuste key={treino.id} treino={treino} itens={itens} />}
          <ListaExercicios itens={itens} />
        </>
      ) : treinos.length === 0 ? (
        <>
          <h1 className="titulo">Monte seu treino</h1>
          <p className="legenda">Seu plano ainda está vazio.</p>
        </>
      ) : (
        <>
          <h1 className="titulo">Dia de descanso</h1>
          <p className="legenda">Nada ficou para trás nesta semana.</p>
          {jogo && <p className="legenda">Hoje tem {jogo.nome.toLowerCase()}.</p>}
        </>
      )}

      {diarios.map((diario) => (
        <section className="cartao" key={diario.id}>
          <div>
            <h2>{diario.nome}</h2>
            <p>
              {feitosHoje.has(diario.id) ? 'Feita hoje' : `${diario.minutos} min, todos os dias`}
            </p>
          </div>
          {!aberta && !feitosHoje.has(diario.id) && (
            <button type="button" className="texto-botao" onClick={() => void comecar(diario)}>
              Fazer agora
            </button>
          )}
        </section>
      ))}

      {horaDeMedir(corpo, hoje) && (
        <p className="legenda">
          Já faz quatro semanas desde as últimas medidas. <Link href="/evolucao">Medir</Link>
        </p>
      )}

      {semBackup && (
        <p className="legenda">
          Faz tempo que você não guarda uma cópia dos seus dados.{' '}
          <Link href="/ajustes">Ver nos ajustes</Link>
        </p>
      )}

      <div className="acao">
        {treinos.length === 0 && (
          <Link href="/semana" className="botao dia">
            Criar meu plano
          </Link>
        )}
        {aberta ? (
          <button
            type="button"
            className={`botao dia cor-${aberta.cor}`}
            onClick={() => {
              prepararSom()
              navegar('/treino')
            }}
          >
            Continuar treino
          </button>
        ) : (
          treino &&
          momento &&
          momento !== 'feito' &&
          itens.length > 0 && (
            <button type="button" className="botao dia" onClick={() => void comecar(treino)}>
              {acaoDoTreino[momento]}
            </button>
          )
        )}
      </div>
      {escolhendo && <EscolherAcademia aoFechar={() => setEscolhendo(false)} />}
    </div>
  )
}
