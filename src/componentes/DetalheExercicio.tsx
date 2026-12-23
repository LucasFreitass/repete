import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { banco } from '../dados/banco'
import { formatarData, formatarSerie } from '../dominio/formato'
import type { Exercicio, Serie } from '../dominio/tipos'
import { useDados } from '../ganchos'
import { Demonstracao } from './Demonstracao'
import { Folha } from './Folha'
import { Video } from './Video'

const TREINOS_VISIVEIS = 6

function useHistorico(exercicioId: string) {
  const { sessoes } = useDados()
  const series = useLiveQuery(
    () => banco.series.where('exercicioId').equals(exercicioId).sortBy('ordem'),
    [exercicioId],
  )
  const porSessao = new Map<string, Serie[]>()
  for (const serie of series ?? []) {
    porSessao.set(serie.sessaoId, [...(porSessao.get(serie.sessaoId) ?? []), serie])
  }
  return sessoes
    .filter((sessao) => porSessao.has(sessao.id))
    .slice(0, TREINOS_VISIVEIS)
    .map((sessao) => ({ sessao, series: porSessao.get(sessao.id) ?? [] }))
}

interface Props {
  exercicio: Exercicio
  aoFechar: () => void
  aoTrocar?: () => void
}

export function DetalheExercicio({ exercicio, aoFechar, aoTrocar }: Props) {
  const { ajustes } = useDados()
  const [video, setVideo] = useState(false)
  const historico = useHistorico(exercicio.id)

  if (video) return <Video exercicio={exercicio} aoFechar={() => setVideo(false)} />

  return (
    <Folha titulo={exercicio.nome} aoFechar={aoFechar}>
      <Demonstracao exercicio={exercicio} />
      {exercicio.notaImagem && <p className="nota">{exercicio.notaImagem}</p>}
      <div className="lado-a-lado">
        <button type="button" className="botao secundario" onClick={() => setVideo(true)}>
          Ver vídeo
        </button>
        {aoTrocar && (
          <button type="button" className="botao secundario" onClick={aoTrocar}>
            Trocar
          </button>
        )}
      </div>
      {ajustes.cuidarLombar && exercicio.lombar && (
        <p className="aviso">{exercicio.lombar.aviso}</p>
      )}
      <ol className="passos">
        {exercicio.passos.map((passo) => (
          <li key={passo}>{passo}</li>
        ))}
      </ol>
      <dl className="definicoes">
        <dt>Erro comum</dt>
        <dd>{exercicio.erro}</dd>
        <dt>Dica</dt>
        <dd>{exercicio.dica}</dd>
      </dl>
      {historico.length > 0 && (
        <>
          <h3>Últimos treinos</h3>
          <ul className="historico-curto">
            {historico.map(({ sessao, series }) => (
              <li key={sessao.id}>
                <span>
                  {formatarData(sessao.data)}
                  <small>{sessao.academiaNome}</small>
                </span>
                <b>{series.map((serie) => formatarSerie(serie, exercicio)).join(', ')}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </Folha>
  )
}
