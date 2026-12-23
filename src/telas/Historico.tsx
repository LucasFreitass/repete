import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, Redirect, useLocation } from 'wouter'
import { EditarSerie } from '../componentes/EditarSerie'
import { EscolherExercicio } from '../componentes/EscolherExercicio'
import { Confirmar } from '../componentes/Folha'
import { banco } from '../dados/banco'
import { apagarSessao, corrigirExercicio } from '../dados/sessao'
import { buscarExercicio, equipamentos } from '../dominio/catalogo'
import { formatarData, formatarSerie } from '../dominio/formato'
import type { ItemTreino, Serie, Sessao } from '../dominio/tipos'
import { useDados } from '../ganchos'

const minutos = (sessao: Sessao) =>
  Math.max(1, Math.round(((sessao.fim ?? sessao.inicio) - sessao.inicio) / 60_000))

function mes(data: string): string {
  const [ano, numero] = data.split('-').map(Number)
  return new Date(ano ?? 0, (numero ?? 1) - 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
}

export function LinhaSessao({ sessao }: { sessao: Sessao }) {
  return (
    <Link href={`/historico/${sessao.id}`} className={`linha-treino cor-${sessao.cor}`}>
      <span className="disco feito" aria-hidden="true" />
      <span>
        {sessao.nome}
        <small>
          {formatarData(sessao.data)}, {sessao.academiaNome}
        </small>
      </span>
      <b>{minutos(sessao)} min</b>
    </Link>
  )
}

export function Historico() {
  const { sessoes } = useDados()
  const feitas = sessoes.filter((sessao) => sessao.fim !== null)
  const meses = Map.groupBy(feitas, (sessao) => mes(sessao.data))

  return (
    <div className="tela">
      <header className="topo">
        <Link href="/evolucao" className="texto-botao">
          Voltar
        </Link>
      </header>
      <h1 className="titulo">Histórico</h1>
      {feitas.length === 0 && (
        <p className="suave">Os treinos que você concluir aparecem aqui, com todas as cargas.</p>
      )}
      {[...meses].map(([nome, doMes]) => (
        <section key={nome}>
          <h2 className="secao">
            {nome}
            <small>
              {doMes.length} {doMes.length === 1 ? 'treino' : 'treinos'}
            </small>
          </h2>
          {doMes.map((sessao) => (
            <LinhaSessao key={sessao.id} sessao={sessao} />
          ))}
        </section>
      ))}
    </div>
  )
}

export function HistoricoSessao({ id }: { id: string }) {
  const { sessoes, academias, academia, treinos } = useDados()
  const [corrigindo, setCorrigindo] = useState<ItemTreino | null>(null)
  const [, navegar] = useLocation()
  const [editando, setEditando] = useState<{ serie: Serie; item: ItemTreino } | null>(null)
  const [apagando, setApagando] = useState(false)
  const series = useLiveQuery(() => banco.series.where('sessaoId').equals(id).sortBy('ordem'), [id])
  const sessao = sessoes.find((s) => s.id === id)

  if (!sessao) return <Redirect to="/historico" replace />
  if (!series) return null

  const doPlano = ({ id: itemId }: ItemTreino) => {
    const item = treinos
      .find((treino) => treino.id === sessao.treinoId)
      ?.itens.find((planejado) => planejado.id === itemId)
    return item && buscarExercicio(item.exercicioId)
  }

  return (
    <div className={`tela cor-${sessao.cor}`}>
      <header className="topo">
        <Link href="/historico" className="texto-botao">
          Voltar
        </Link>
        <span>{minutos(sessao)} min</span>
      </header>
      <h1 className="titulo">{sessao.nome}</h1>
      <p className="legenda">
        {formatarData(sessao.data)}, {sessao.academiaNome}
      </p>
      <ul className="registro">
        {sessao.itens.map((item) => {
          const exercicio = buscarExercicio(item.exercicioId)
          const doItem = series.filter((serie) => serie.itemId === item.id)
          return (
            <li key={item.id}>
              <header>
                <h2>{exercicio.nome}</h2>
                {doItem.length > 0 && (
                  <button
                    type="button"
                    className="texto-botao"
                    aria-label={`Corrigir ${exercicio.nome}`}
                    onClick={() => setCorrigindo(item)}
                  >
                    Corrigir
                  </button>
                )}
              </header>
              {doItem.length === 0 && <p>Não fez</p>}
              <div>
                {doItem.map((serie) => (
                  <button
                    key={serie.id}
                    type="button"
                    aria-label={`Série ${serie.ordem + 1}: ${formatarSerie(serie, exercicio)}. Editar`}
                    onClick={() => setEditando({ serie, item })}
                  >
                    {formatarSerie(serie, exercicio)}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
      <button type="button" className="texto-botao perigo" onClick={() => setApagando(true)}>
        Apagar do histórico
      </button>
      {editando && (
        <EditarSerie
          serie={editando.serie}
          exercicio={buscarExercicio(editando.item.exercicioId)}
          porLado={editando.item.porLado}
          aoFechar={() => setEditando(null)}
        />
      )}
      {corrigindo && (
        <EscolherExercicio
          titulo="Qual você fez?"
          // Se a academia foi apagada, não há aparelhos para confirmar.
          academia={
            academias.find((a) => a.id === sessao.academiaId) ?? { ...academia, equipamentos }
          }
          atual={buscarExercicio(corrigindo.exercicioId)}
          original={doPlano(corrigindo)}
          aceitar={({ medida }) => medida === buscarExercicio(corrigindo.exercicioId).medida}
          aoEscolher={async (escolhido) => {
            setCorrigindo(null)
            await corrigirExercicio(id, corrigindo.id, escolhido.id)
          }}
          aoFechar={() => setCorrigindo(null)}
        />
      )}
      {apagando && (
        <Confirmar
          titulo="Apagar este treino?"
          texto="As cargas e repetições dele somem do histórico, sem volta."
          acao="Apagar"
          aoConfirmar={async () => {
            navegar('/historico', { replace: true })
            await apagarSessao(id)
          }}
          aoFechar={() => setApagando(false)}
        />
      )}
    </div>
  )
}
