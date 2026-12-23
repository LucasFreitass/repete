import { Link, useLocation } from 'wouter'
import { criarTreino } from '../dados/plano'
import { diaDaSemana, diasLongos, feitosNaSemana, treinosFixos } from '../dominio/semana'
import type { Treino } from '../dominio/tipos'
import { useDados, useHoje } from '../ganchos'

function Linha({ treino, situacao }: { treino: Treino; situacao: string }) {
  return (
    <Link href={`/semana/${treino.id}`} className={`linha-treino cor-${treino.cor}`}>
      <span className={situacao === 'Feito' ? 'disco feito' : 'disco vazio'} aria-hidden="true" />
      <span>
        {treino.nome}
        <small>
          {treino.itens.length} exercícios, {treino.minutos} min
        </small>
      </span>
      <b>{situacao}</b>
    </Link>
  )
}

export function Semana() {
  const { treinos, sessoes, academia } = useDados()
  const [, navegar] = useLocation()
  const data = useHoje()
  const hoje = diaDaSemana(data)
  const feitos = feitosNaSemana(sessoes, data)
  const fixos = treinosFixos(treinos)
  const diarios = treinos.filter((treino) => treino.diaSemana === null)

  function situacao(treino: Treino): string {
    if (feitos.has(treino.id)) return 'Feito'
    if (treino.diaSemana === hoje) return 'Hoje'
    return (treino.diaSemana ?? 0) < hoje ? 'Faltou' : ''
  }

  return (
    <div className="tela">
      <h1 className="titulo">Semana</h1>
      <ol className="dias">
        {diasLongos.map((dia, indice) => {
          const numero = indice + 1
          const doDia = fixos.filter((treino) => treino.diaSemana === numero)
          const jogos = academia.jogos.filter((jogo) => jogo.diaSemana === numero)
          return (
            <li key={dia} className={numero === hoje ? 'hoje' : undefined}>
              <h2>{dia}</h2>
              {doDia.map((treino) => (
                <Linha key={treino.id} treino={treino} situacao={situacao(treino)} />
              ))}
              {jogos.map((jogo) => (
                <p key={jogo.nome}>{jogo.nome}</p>
              ))}
              {doDia.length + jogos.length === 0 && <p>Descanso</p>}
            </li>
          )
        })}
      </ol>
      {diarios.length > 0 && (
        <>
          <h2 className="secao">Todos os dias</h2>
          {diarios.map((treino) => (
            <Linha key={treino.id} treino={treino} situacao="" />
          ))}
        </>
      )}
      <button
        type="button"
        className="botao secundario"
        onClick={async () => navegar(`/semana/${await criarTreino()}`)}
      >
        Novo treino
      </button>
    </div>
  )
}
