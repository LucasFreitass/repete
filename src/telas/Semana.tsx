import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Folha } from '../componentes/Folha'
import { criarTreino, voltarAoPlanoAnterior } from '../dados/plano'
import { diaDaSemana, diasLongos, feitosNaSemana, treinosFixos } from '../dominio/semana'
import type { PlanoGuardado, Treino } from '../dominio/tipos'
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

function PlanoAnterior({ plano }: { plano: PlanoGuardado }) {
  const [vendo, setVendo] = useState(false)
  return (
    <>
      <button type="button" className="texto-botao" onClick={() => setVendo(true)}>
        Voltar ao plano anterior
      </button>
      {vendo && (
        <Folha titulo="Voltar ao plano anterior?" aoFechar={() => setVendo(false)}>
          <ul className="lista parada">
            {plano.treinos.map(({ id, nome, diaSemana }) => (
              <li key={id}>
                <span>{nome}</span>
                <b>{diaSemana ? diasLongos[diaSemana - 1] : 'todos os dias'}</b>
              </li>
            ))}
          </ul>
          <p className="nota">
            O plano de agora fica guardado no lugar dele. O histórico não muda.
          </p>
          <button
            type="button"
            className="botao claro"
            onClick={async () => {
              setVendo(false)
              await voltarAoPlanoAnterior()
            }}
          >
            Usar este plano
          </button>
        </Folha>
      )}
    </>
  )
}

export function Semana() {
  const { treinos, sessoes, academia, ajustes, aberta } = useDados()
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
      <Link href="/semana/montar" className="botao secundario">
        Montar plano com IA
      </Link>
      {ajustes.planoAnterior && !aberta && <PlanoAnterior plano={ajustes.planoAnterior} />}
    </div>
  )
}
