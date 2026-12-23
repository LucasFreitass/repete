import { useState } from 'react'
import { escolherTroca } from '../dados/plano'
import { formatarAlvo } from '../dominio/formato'
import type { ItemResolvido } from '../dominio/trocas'
import { useDados } from '../ganchos'
import { DetalheExercicio } from './DetalheExercicio'
import { EscolherExercicio } from './EscolherExercicio'

const observacao: Record<ItemResolvido['motivo'], (nome: string) => string | null> = {
  plano: () => null,
  automatica: (nome) => `No lugar de ${nome.toLowerCase()}`,
  escolhida: (nome) => `Sua troca para ${nome.toLowerCase()}`,
  indisponivel: () => 'Falta o aparelho nesta academia',
}

/** Exercícios do treino, já com as trocas da academia atual. */
export function ListaExercicios({ itens }: { itens: ItemResolvido[] }) {
  const { academia } = useDados()
  const [aberto, setAberto] = useState<string | null>(null)
  const [trocando, setTrocando] = useState(false)
  const atual = itens.find(({ item }) => item.id === aberto)

  function fechar() {
    setTrocando(false)
    setAberto(null)
  }

  return (
    <>
      <ul className="lista">
        {itens.map(({ item, exercicio, original, motivo }) => {
          const nota = observacao[motivo](original.nome)
          return (
            <li key={item.id}>
              <button type="button" onClick={() => setAberto(item.id)}>
                <span>
                  {exercicio.nome}
                  {nota && <small className={motivo}>{nota}</small>}
                </span>
                <b>{formatarAlvo(item, exercicio)}</b>
              </button>
            </li>
          )
        })}
      </ul>
      {atual && !trocando && (
        <DetalheExercicio
          exercicio={atual.exercicio}
          aoFechar={fechar}
          aoTrocar={() => setTrocando(true)}
        />
      )}
      {atual && trocando && (
        <EscolherExercicio
          titulo={`Trocar em ${academia.nome}`}
          academia={academia}
          atual={atual.exercicio}
          original={atual.original}
          aoEscolher={async (exercicio) => {
            fechar()
            await escolherTroca(academia, atual.item, exercicio.id)
          }}
          aoFechar={fechar}
        />
      )}
    </>
  )
}
