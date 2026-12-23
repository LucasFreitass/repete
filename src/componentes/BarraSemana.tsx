import { diasCurtos, diasLongos } from '../dominio/semana'
import type { Treino } from '../dominio/tipos'

interface Props {
  treinos: Treino[]
  feitos: Set<string>
  hoje: number
  /** Treino recém-concluído, que entra na barra com animação. */
  novo?: string
}

const ALTURAS = [80, 80, 68, 54, 40]
const LARGURAS = [30, 30, 28, 26, 24]
const CENTRO = 44

/** A semana como uma barra: cada treino concluído coloca uma anilha. */
export function BarraSemana({ treinos, feitos, hoje, novo }: Props) {
  let x = 34
  const anilhas = treinos.map((treino, indice) => {
    const altura = ALTURAS[indice] ?? 40
    const largura = LARGURAS[indice] ?? 24
    const posicao = x
    x += largura + 9
    return { treino, altura, largura, x: posicao }
  })
  const total = Math.max(264, x + 20)
  const descricao = treinos
    .map((treino) => {
      const dia = diasLongos[(treino.diaSemana ?? 1) - 1]
      return `${dia}: ${feitos.has(treino.id) ? 'concluído' : 'a fazer'}`
    })
    .join(', ')

  return (
    <svg className="barra" viewBox={`0 0 ${total} 108`} role="img" aria-label={descricao}>
      <rect x="0" y={CENTRO - 4} width={total} height="8" rx="4" className="barra-aco" />
      <rect x="18" y={CENTRO - 12} width="10" height="24" rx="3" className="barra-presilha" />
      {anilhas.map(({ treino, altura, largura, x: posicao }) => {
        const feito = feitos.has(treino.id)
        const ehHoje = treino.diaSemana === hoje
        const estado = feito ? 'feita' : ehHoje ? 'hoje' : 'vazia'
        return (
          <g key={treino.id} className={`cor-${treino.cor}`}>
            <rect
              x={posicao}
              y={CENTRO - altura / 2}
              width={largura}
              height={altura}
              rx="7"
              className={`anilha ${estado} ${treino.id === novo ? 'nova' : ''}`}
            />
            <text
              x={posicao + largura / 2}
              y="102"
              textAnchor="middle"
              className={ehHoje ? 'barra-dia hoje' : 'barra-dia'}
            >
              {diasCurtos[(treino.diaSemana ?? 1) - 1]}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
