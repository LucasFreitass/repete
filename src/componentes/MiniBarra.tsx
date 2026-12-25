import type { Cor } from '../dominio/tipos'

const ALTURAS = [56, 56, 46, 38, 30]

/** Barra pequena para as opções de plano. Tracejada, ainda está por montar. */
export function MiniBarra({ cores, tracejada }: { cores: Cor[]; tracejada?: boolean }) {
  const largura = cores.length > 3 ? 9 : 13
  return (
    <svg className="mini-barra" viewBox="0 0 74 64" aria-hidden="true">
      <rect x="0" y="29" width="74" height="6" rx="3" className="barra-aco" />
      <rect x="5" y="23" width="6" height="18" rx="2" className="barra-presilha" />
      {cores.map((cor, indice) => {
        const altura = ALTURAS[indice] ?? 30
        return (
          <g key={cor} className={`cor-${cor}`}>
            <rect
              x={14 + indice * (largura + 3)}
              y={32 - altura / 2}
              width={largura}
              height={altura}
              rx="4"
              className={tracejada ? 'anilha vazia' : 'anilha feita'}
            />
          </g>
        )
      })}
    </svg>
  )
}
