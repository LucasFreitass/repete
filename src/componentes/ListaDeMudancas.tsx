import type { Mudanca } from '../dominio/ajuste'
import { nomeEquipamento } from '../dominio/catalogo'
import { useDados } from '../ganchos'

const rotulo: Record<Mudanca['tipo'], string | null> = {
  entra: 'Entra',
  sai: 'Sai',
  muda: null,
  igual: null,
}

/** O que entra, sai e muda, com o aviso do que a academia não tem. */
export function ListaDeMudancas({ mudancas }: { mudancas: Mudanca[] }) {
  const { academia } = useDados()
  return (
    <ul className="lista parada proposta">
      {mudancas.map(({ exercicio, tipo, alvo, antes }) => {
        const falta = exercicio.equipamentos.filter((e) => !academia.equipamentos.includes(e))
        const notas = [
          rotulo[tipo],
          ...antes,
          tipo !== 'sai' &&
            falta.length > 0 &&
            `${academia.nome} não tem ${falta.map((e) => nomeEquipamento[e].toLowerCase()).join(' e ')}`,
        ].filter((nota) => nota)
        return (
          <li key={exercicio.id} className={tipo}>
            <span>
              {exercicio.nome}
              {notas.length > 0 && <small>{notas.join(', ')}</small>}
            </span>
            <b>{alvo}</b>
          </li>
        )
      })}
    </ul>
  )
}
