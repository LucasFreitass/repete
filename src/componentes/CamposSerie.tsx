import { comoAnotarCarga } from '../dominio/progressao'
import type { Exercicio } from '../dominio/tipos'
import { Passador } from './Passador'

export interface Valores {
  carga: number
  reps: number
}

interface Props {
  exercicio: Exercicio
  porLado?: boolean
  valores: Valores
  aoMudar: (valores: Valores) => void
}

/** Só os campos que fazem sentido para o exercício. */
export function CamposSerie({ exercicio, porLado, valores, aoMudar }: Props) {
  const { medida, incremento } = exercicio
  if (medida === 'livre') return null
  const lado = porLado ? ' por lado' : ''
  const comoAnotar = medida === 'carga' && comoAnotarCarga(exercicio)
  return (
    <div className={medida === 'carga' ? 'campos dois' : 'campos'}>
      {medida === 'carga' && (
        <Passador
          rotulo="kg"
          decimal
          passo={incremento >= 5 ? 5 : 1}
          valor={valores.carga}
          aoMudar={(carga) => aoMudar({ ...valores, carga })}
        />
      )}
      <Passador
        rotulo={medida === 'tempo' ? `segundos${lado}` : `reps${lado}`}
        passo={medida === 'tempo' ? 5 : 1}
        valor={valores.reps}
        aoMudar={(reps) => aoMudar({ ...valores, reps })}
      />
      {comoAnotar && <p className="como-anotar">{comoAnotar}</p>}
    </div>
  )
}
