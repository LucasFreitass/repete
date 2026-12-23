import { useState } from 'react'
import { Link } from 'wouter'
import { EscolherExercicio } from '../componentes/EscolherExercicio'
import { escolherTroca } from '../dados/plano'
import { type ItemResolvido, resolverTreino } from '../dominio/trocas'
import { useDados } from '../ganchos'

const situacao: Record<ItemResolvido['motivo'], string> = {
  plano: '',
  automatica: 'Sugestão do app',
  escolhida: 'Você escolheu',
  indisponivel: 'Falta o aparelho',
}

/** Tudo o que muda na academia atual em relação ao plano. */
export function Trocas() {
  const { academia, treinos, trocas } = useDados()
  const [aberto, setAberto] = useState<ItemResolvido | null>(null)
  const grupos = treinos
    .map((treino) => ({
      treino,
      itens: resolverTreino(treino, academia, trocas).filter(({ motivo }) => motivo !== 'plano'),
    }))
    .filter(({ itens }) => itens.length > 0)

  return (
    <div className="tela">
      <header className="topo">
        <Link href="/ajustes" className="texto-botao">
          Ajustes
        </Link>
      </header>
      <h1 className="titulo">Trocas em {academia.nome}</h1>
      <p className="legenda">
        {grupos.length > 0
          ? 'Só estes exercícios mudam aqui. Toque em um deles para escolher outro.'
          : 'Esta academia tem tudo o que o seu plano pede.'}
      </p>
      {grupos.map(({ treino, itens }) => (
        <section key={treino.id}>
          <h2 className="secao">{treino.nome}</h2>
          <ul className="lista">
            {itens.map((resolvido) => (
              <li key={resolvido.item.id}>
                <button type="button" onClick={() => setAberto(resolvido)}>
                  <span>
                    {resolvido.exercicio.nome}
                    <small>
                      {resolvido.motivo === 'indisponivel'
                        ? 'Sem substituto. Escolha outro exercício'
                        : `No lugar de ${resolvido.original.nome.toLowerCase()}`}
                    </small>
                  </span>
                  <b>{situacao[resolvido.motivo]}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {aberto && (
        <EscolherExercicio
          titulo={`No lugar de ${aberto.original.nome.toLowerCase()}`}
          academia={academia}
          atual={aberto.exercicio}
          original={aberto.original}
          aoEscolher={async (exercicio) => {
            setAberto(null)
            await escolherTroca(academia, aberto.item, exercicio.id)
          }}
          aoFechar={() => setAberto(null)}
        />
      )}
    </div>
  )
}
