import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Ausente } from '../componentes/Ausente'
import { Chave } from '../componentes/Chave'
import { Confirmar } from '../componentes/Folha'
import { apagarAcademia, mudarAcademia } from '../dados/plano'
import { equipamentos, nomeEquipamento } from '../dominio/catalogo'
import { diasLongos } from '../dominio/semana'
import type { Academia, Jogo } from '../dominio/tipos'
import { useDados } from '../ganchos'

export function AcademiaTela({ id }: { id: string }) {
  const { academias } = useDados()
  const academia = academias.find((a) => a.id === id)
  if (!academia) return <Ausente voltarPara="/ajustes" />
  return <Formulario academia={academia} unica={academias.length === 1} />
}

function Formulario({ academia, unica }: { academia: Academia; unica: boolean }) {
  const [, navegar] = useLocation()
  const [nome, setNome] = useState(academia.nome)
  const [jogo, setJogo] = useState<Jogo>({ diaSemana: 1, nome: '' })
  const [apagando, setApagando] = useState(false)
  const mudar = (mudanca: (atual: Academia) => Partial<Academia>) =>
    void mudarAcademia(academia.id, mudanca)

  return (
    <div className="tela">
      <header className="topo">
        <Link href="/ajustes" className="texto-botao">
          Ajustes
        </Link>
      </header>
      <h1 className="titulo">{academia.nome}</h1>
      <label className="rotulo">
        Nome
        <input
          className="campo"
          value={nome}
          onChange={(evento) => setNome(evento.target.value)}
          onBlur={() => {
            if (nome.trim()) mudar(() => ({ nome: nome.trim() }))
            else setNome(academia.nome)
          }}
        />
      </label>

      <h2 className="secao">O que tem nesta academia</h2>
      <p className="suave">O que estiver desligado é trocado por um exercício parecido.</p>
      <div className="grupo">
        {equipamentos.map((equipamento) => (
          <Chave
            key={equipamento}
            ligada={academia.equipamentos.includes(equipamento)}
            aoMudar={(tem) =>
              mudar(({ equipamentos: atuais }) => {
                const outros = atuais.filter((outro) => outro !== equipamento)
                return { equipamentos: tem ? [...outros, equipamento] : outros }
              })
            }
          >
            {nomeEquipamento[equipamento]}
          </Chave>
        ))}
      </div>

      <h2 className="secao">Jogos e outros esportes</h2>
      <p className="suave">Aparecem na semana quando você está nesta academia.</p>
      <ul className="lista parada">
        {academia.jogos.map((atual, indice) => (
          <li key={`${atual.diaSemana}-${atual.nome}`}>
            <span>
              {atual.nome}
              <small>{diasLongos[atual.diaSemana - 1]}</small>
            </span>
            <button
              type="button"
              className="texto-botao perigo"
              onClick={() =>
                mudar(({ jogos }) => ({ jogos: jogos.filter((_, i) => i !== indice) }))
              }
            >
              Remover
            </button>
          </li>
        ))}
      </ul>
      <form
        className="novo-jogo"
        onSubmit={(evento) => {
          evento.preventDefault()
          const novo = { ...jogo, nome: jogo.nome.trim() }
          const repetido = academia.jogos.some(
            (j) => j.nome === novo.nome && j.diaSemana === novo.diaSemana,
          )
          if (novo.nome && !repetido) mudar(({ jogos }) => ({ jogos: [...jogos, novo] }))
          setJogo({ ...jogo, nome: '' })
        }}
      >
        <select
          className="campo"
          aria-label="Dia do jogo"
          value={jogo.diaSemana}
          onChange={(evento) => setJogo({ ...jogo, diaSemana: Number(evento.target.value) })}
        >
          {diasLongos.map((dia, indice) => (
            <option key={dia} value={indice + 1}>
              {dia}
            </option>
          ))}
        </select>
        <input
          className="campo"
          aria-label="Nome do esporte"
          placeholder="Corrida, natação..."
          value={jogo.nome}
          onChange={(evento) => setJogo({ ...jogo, nome: evento.target.value })}
        />
        <button type="submit" className="botao secundario">
          Adicionar
        </button>
      </form>

      {!unica && (
        <button type="button" className="texto-botao perigo" onClick={() => setApagando(true)}>
          Apagar academia
        </button>
      )}
      {apagando && (
        <Confirmar
          titulo={`Apagar ${academia.nome}?`}
          texto="As trocas feitas para ela também somem. O histórico de treinos continua."
          acao="Apagar academia"
          aoConfirmar={async () => {
            navegar('/ajustes', { replace: true })
            await apagarAcademia(academia.id)
          }}
          aoFechar={() => setApagando(false)}
        />
      )}
    </div>
  )
}
