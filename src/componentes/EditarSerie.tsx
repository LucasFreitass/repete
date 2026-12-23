import { useState } from 'react'
import { apagarSerie, editarSerie } from '../dados/sessao'
import type { Exercicio, Serie } from '../dominio/tipos'
import { CamposSerie } from './CamposSerie'
import { Folha } from './Folha'

interface Props {
  serie: Serie
  exercicio: Exercicio
  porLado?: boolean
  aoFechar: () => void
}

export function EditarSerie({ serie, exercicio, porLado, aoFechar }: Props) {
  const [valores, setValores] = useState({ carga: serie.carga, reps: serie.reps })
  return (
    <Folha titulo={`Série ${serie.ordem + 1}`} aoFechar={aoFechar}>
      <p className="suave">{exercicio.nome}</p>
      <CamposSerie exercicio={exercicio} porLado={porLado} valores={valores} aoMudar={setValores} />
      {exercicio.medida !== 'livre' && (
        <button
          type="button"
          className="botao claro"
          onClick={async () => {
            await editarSerie(serie.id, valores)
            aoFechar()
          }}
        >
          Salvar
        </button>
      )}
      <button
        type="button"
        className="texto-botao perigo"
        onClick={async () => {
          await apagarSerie(serie.id)
          aoFechar()
        }}
      >
        Apagar esta série
      </button>
    </Folha>
  )
}
