import { diasCurtos, diasLongos } from '../dominio/semana'
import type { Treino } from '../dominio/tipos'

interface Props {
  treinos: Treino[]
  feitos: Set<string>
  hoje: number
  /** Treino recém-concluído, que entra na barra com animação. */
  novo?: string
  /** Treino que está na tela, marcado embaixo do dia. */
  mostrado?: string
  /** Com ele, cada anilha vira um botão. */
  aoTocar?: (treino: Treino) => void
}

const ALTURAS = [80, 80, 68, 54, 40]
const LARGURAS = [30, 30, 28, 26, 24]
const CENTRO = 44
const FOLGA = 9

/** A semana como uma barra: cada treino concluído coloca uma anilha. */
export function BarraSemana({ treinos, feitos, hoje, novo, mostrado, aoTocar }: Props) {
  let x = 34
  const anilhas = treinos.map((treino, indice) => {
    const altura = ALTURAS[indice] ?? 40
    const largura = LARGURAS[indice] ?? 24
    const posicao = x
    x += largura + FOLGA
    const situacao = feitos.has(treino.id) ? 'concluído' : 'a fazer'
    const dia = diasLongos[(treino.diaSemana ?? 1) - 1]
    return { treino, altura, largura, x: posicao, dia, situacao }
  })
  const total = Math.max(264, x + 20)
  const descricao = anilhas.map(({ dia, situacao }) => `${dia}: ${situacao}`).join(', ')

  const desenho = (
    <svg
      className="barra"
      viewBox={`0 0 ${total} ${aoTocar ? 114 : 108}`}
      role="img"
      aria-label={descricao}
      aria-hidden={Boolean(aoTocar)}
    >
      <rect x="0" y={CENTRO - 4} width={total} height="8" rx="4" className="barra-aco" />
      <rect x="18" y={CENTRO - 12} width="10" height="24" rx="3" className="barra-presilha" />
      {anilhas.map(({ treino, altura, largura, x: posicao }) => {
        const feito = feitos.has(treino.id)
        const ehHoje = treino.diaSemana === hoje
        const estado = feito ? 'feita' : ehHoje ? 'hoje' : 'vazia'
        const meio = posicao + largura / 2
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
              x={meio}
              y="102"
              textAnchor="middle"
              className={ehHoje ? 'barra-dia hoje' : 'barra-dia'}
            >
              {diasCurtos[(treino.diaSemana ?? 1) - 1]}
            </text>
            {treino.id === mostrado && (
              <rect x={meio - 9} y="109" width="18" height="3" rx="1.5" className="barra-marca" />
            )}
          </g>
        )
      })}
    </svg>
  )
  if (!aoTocar) return desenho

  return (
    <div className="barra-toque">
      {desenho}
      {anilhas.map(({ treino, largura, x: posicao, dia, situacao }) => (
        <button
          key={treino.id}
          type="button"
          aria-label={`${dia}: ${treino.nome}, ${situacao}`}
          aria-pressed={treino.id === mostrado}
          style={{
            left: `${((posicao - FOLGA / 2) / total) * 100}%`,
            width: `${((largura + FOLGA) / total) * 100}%`,
          }}
          onClick={() => aoTocar(treino)}
        />
      ))}
    </div>
  )
}
