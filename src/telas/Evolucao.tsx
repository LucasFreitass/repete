import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, Redirect, useLocation } from 'wouter'
import { CorrigirExercicio } from '../componentes/CorrigirExercicio'
import { DetalheExercicio } from '../componentes/DetalheExercicio'
import { GraficoLinha, GraficoSemanas } from '../componentes/Grafico'
import { RegistrarCorpo } from '../componentes/RegistrarCorpo'
import { banco } from '../dados/banco'
import { buscarExercicio, existeExercicio } from '../dominio/catalogo'
import {
  formatarDiferenca,
  formatarMedida,
  medidasCorporais,
  nomeMedida,
  unidadeDe,
} from '../dominio/corpo'
import {
  horaDeMedir,
  type Ponto,
  pontosDoCorpo,
  pontosDoExercicio,
  resumirExercicios,
  treinosPorSemana,
} from '../dominio/evolucao'
import { formatarData, formatarNumero, formatarSeries } from '../dominio/formato'
import type { Exercicio, ItemTreino, MedidaCorporal, Sessao } from '../dominio/tipos'
import { cargaPortatil } from '../dominio/trocas'
import { useDados, useHoje } from '../ganchos'
import { LinhaSessao } from './Historico'

const SEMANAS = 12
const EXERCICIOS_VISIVEIS = 5

const unidadeDoExercicio = ({ medida }: Exercicio) =>
  medida === 'carga' ? 'kg' : medida === 'tempo' ? 's' : 'reps'

function mudancaDesdeOInicio(pontos: Ponto[], unidade: string): string {
  return formatarDiferenca((pontos.at(-1)?.valor ?? 0) - (pontos[0]?.valor ?? 0), unidade)
}

function LinhaEvolucao(props: { href: string; nome: string; valor: string; mudanca: string }) {
  return (
    <li>
      <Link href={props.href}>
        <span>{props.nome}</span>
        <b>
          {props.valor}
          {props.mudanca && <small>{props.mudanca}</small>}
        </b>
      </Link>
    </li>
  )
}

export function Evolucao() {
  const { sessoes, treinos, corpo } = useDados()
  const hoje = useHoje()
  const [todos, setTodos] = useState(false)
  const [medindo, setMedindo] = useState(false)
  const series = useLiveQuery(() => banco.series.toArray())
  const fotos = useLiveQuery(() => banco.fotos.count())
  if (!series || fotos === undefined) return null

  const feitas = sessoes.filter((sessao) => sessao.fim !== null)
  const semanas = treinosPorSemana(sessoes, treinos, hoje, SEMANAS)
  const exercicios = resumirExercicios(sessoes, series)
  const visiveis = todos ? exercicios : exercicios.slice(0, EXERCICIOS_VISIVEIS)
  const medidas = medidasCorporais
    .map((medida) => ({ medida, pontos: pontosDoCorpo(corpo, medida) }))
    .filter(({ pontos }) => pontos.length > 0)

  return (
    <div className="tela">
      <h1 className="titulo">Evolução</h1>

      <h2 className="secao">Treinos</h2>
      {feitas.length === 0 ? (
        <p className="suave">Conclua um treino para ver aqui sua frequência e suas cargas.</p>
      ) : (
        <>
          <GraficoSemanas semanas={semanas} />
          {semanas.length === 1 && (
            <p className="nota">O gráfico aparece a partir da segunda semana.</p>
          )}
          {feitas.slice(0, 2).map((sessao) => (
            <LinhaSessao key={sessao.id} sessao={sessao} />
          ))}
          <Link href="/historico" className="texto-botao">
            Todos os treinos
          </Link>
        </>
      )}

      {exercicios.length > 0 && (
        <>
          <h2 className="secao">Cargas</h2>
          <ul className="lista junta">
            {visiveis.map(({ exercicio, pontos }) => {
              const unidade = unidadeDoExercicio(exercicio)
              return (
                <LinhaEvolucao
                  key={exercicio.id}
                  href={`/evolucao/exercicio/${exercicio.id}`}
                  nome={exercicio.nome}
                  valor={`${formatarNumero(pontos.at(-1)?.valor ?? 0)} ${unidade}`}
                  mudanca={mudancaDesdeOInicio(pontos, unidade)}
                />
              )
            })}
          </ul>
          {exercicios.length > EXERCICIOS_VISIVEIS && (
            <button type="button" className="texto-botao" onClick={() => setTodos(!todos)}>
              {todos ? 'Mostrar menos' : `Ver os ${exercicios.length} exercícios`}
            </button>
          )}
        </>
      )}

      <h2 className="secao">Corpo</h2>
      {medidas.length === 0 && (
        <p className="suave">Registre seu peso e suas medidas para acompanhar a mudança.</p>
      )}
      {horaDeMedir(corpo, hoje) && (
        <p className="suave">Já faz quatro semanas desde as últimas medidas.</p>
      )}
      {medidas.length > 0 && (
        <ul className="lista junta">
          {medidas.map(({ medida, pontos }) => (
            <LinhaEvolucao
              key={medida}
              href={`/evolucao/corpo/${medida}`}
              nome={nomeMedida[medida]}
              valor={formatarMedida(medida, pontos.at(-1)?.valor ?? 0)}
              mudanca={mudancaDesdeOInicio(pontos, unidadeDe(medida))}
            />
          ))}
        </ul>
      )}
      <button type="button" className="botao secundario" onClick={() => setMedindo(true)}>
        Registrar peso e medidas
      </button>

      <h2 className="secao">Fotos</h2>
      <p className="suave">
        {fotos === 0
          ? 'Compare fotos de datas diferentes. Elas ficam só neste aparelho.'
          : `${fotos} ${fotos === 1 ? 'foto guardada' : 'fotos guardadas'} só neste aparelho.`}
      </p>
      <Link href="/evolucao/fotos" className="botao secundario">
        {fotos === 0 ? 'Adicionar fotos' : 'Ver e comparar'}
      </Link>
      {medindo && <RegistrarCorpo aoFechar={() => setMedindo(false)} />}
    </div>
  )
}

function Voltar() {
  return (
    <header className="topo">
      <Link href="/evolucao" className="texto-botao">
        Voltar
      </Link>
    </header>
  )
}

export function EvolucaoExercicio({ id }: { id: string }) {
  const { sessoes, academias } = useDados()
  const [, navegar] = useLocation()
  const [escolhida, setEscolhida] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState(false)
  const [corrigindo, setCorrigindo] = useState<{ sessao: Sessao; item: ItemTreino } | null>(null)
  const conhecido = existeExercicio(id)
  const series = useLiveQuery(
    () => (conhecido ? banco.series.where('exercicioId').equals(id).toArray() : []),
    [id, conhecido],
  )
  if (!conhecido) return <Redirect to="/evolucao" replace />
  if (!series) return null

  const exercicio = buscarExercicio(id)
  const [resumo] = resumirExercicios(sessoes, series)
  if (!resumo) return <Redirect to="/evolucao" replace />

  const academiaId = escolhida ?? resumo.academiaId
  const pontos = pontosDoExercicio(exercicio, sessoes, series, academiaId)
  const comTreino = new Set(series.map((serie) => serie.academiaId))
  const opcoes = cargaPortatil(exercicio) ? [] : academias.filter((a) => comTreino.has(a.id))
  const unidade = unidadeDoExercicio(exercicio)
  const titulo = exercicio.medida === 'carga' ? 'Maior carga' : 'Melhor série'

  return (
    <div className="tela">
      <Voltar />
      <h1 className="titulo menor">{exercicio.nome}</h1>
      {opcoes.length > 1 && (
        <fieldset className="abas-internas">
          <legend>Cada academia tem seu próprio histórico nas máquinas</legend>
          {opcoes.map((academia) => (
            <label key={academia.id}>
              <input
                type="radio"
                name="academia"
                checked={academia.id === academiaId}
                onChange={() => setEscolhida(academia.id)}
              />
              {academia.nome}
            </label>
          ))}
        </fieldset>
      )}
      <GraficoLinha
        key={academiaId}
        rotulo={`${titulo} por treino`}
        pontos={pontos}
        formatar={(valor) => `${formatarNumero(valor)} ${unidade}`}
        detalhar={(ponto) => `${titulo} em ${formatarData(ponto.data)}`}
      />
      {pontos.length === 1 && <p className="nota">O gráfico aparece a partir do segundo treino.</p>}
      <h2 className="secao">Todas as séries</h2>
      <ul className="historico-curto">
        {pontos.toReversed().map(({ sessao, series: doDia }) => {
          const item = sessao.itens.find(({ id: itemId }) => itemId === doDia[0]?.itemId)
          return (
            <li key={sessao.id}>
              <button type="button" onClick={() => navegar(`/historico/${sessao.id}`)}>
                <span>
                  {formatarData(sessao.data)}
                  <small>{sessao.academiaNome}</small>
                </span>
                <b>{formatarSeries(doDia, exercicio)}</b>
              </button>
              {item && (
                <button
                  type="button"
                  className="texto-botao"
                  aria-label={`Corrigir ${formatarData(sessao.data)}`}
                  onClick={() => setCorrigindo({ sessao, item })}
                >
                  Corrigir
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <button type="button" className="texto-botao" onClick={() => setDetalhe(true)}>
        Como fazer
      </button>
      {detalhe && <DetalheExercicio exercicio={exercicio} aoFechar={() => setDetalhe(false)} />}
      {corrigindo && (
        <CorrigirExercicio
          {...corrigindo}
          aoCorrigir={(certo) => navegar(`/evolucao/exercicio/${certo.id}`, { replace: true })}
          aoFechar={() => setCorrigindo(null)}
        />
      )}
    </div>
  )
}

export function EvolucaoCorpo({ medida }: { medida: MedidaCorporal }) {
  const { corpo } = useDados()
  const [editando, setEditando] = useState<string | null>(null)
  const pontos = medidasCorporais.includes(medida) ? pontosDoCorpo(corpo, medida) : []
  if (pontos.length === 0) return <Redirect to="/evolucao" replace />

  return (
    <div className="tela">
      <Voltar />
      <h1 className="titulo">{nomeMedida[medida]}</h1>
      <GraficoLinha
        rotulo={`${nomeMedida[medida]} ao longo do tempo`}
        pontos={pontos}
        formatar={(valor) => formatarMedida(medida, valor)}
        detalhar={(ponto) => formatarData(ponto.data)}
      />
      {pontos.length === 1 && (
        <p className="nota">O gráfico aparece a partir do segundo registro.</p>
      )}
      <h2 className="secao">Registros</h2>
      <ul className="lista junta">
        {pontos.toReversed().map(({ data, valor }) => (
          <li key={data}>
            <button type="button" onClick={() => setEditando(data)}>
              <span>{formatarData(data)}</span>
              <b>{formatarMedida(medida, valor)}</b>
            </button>
          </li>
        ))}
      </ul>
      {editando && <RegistrarCorpo dia={editando} aoFechar={() => setEditando(null)} />}
    </div>
  )
}
