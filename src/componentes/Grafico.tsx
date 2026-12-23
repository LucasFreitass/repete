import { type KeyboardEvent, type PointerEvent, type ReactNode, useState } from 'react'
import { lerData, marcasDoEixo, type Ponto, type Semana } from '../dominio/evolucao'
import { formatarData, formatarNumero } from '../dominio/formato'

const LARGURA = 350

const diaEMes = (data: string) => formatarData(data, false)

interface PropsArea {
  rotulo: string
  /** Posição horizontal de cada item, em unidades do desenho. */
  posicoes: number[]
  escolhido: number
  descricao: string
  altura: number
  aoEscolher: (indice: number) => void
  children: ReactNode
}

/** Área que responde ao dedo, ao mouse e às setas, sempre no item mais próximo. */
function Area(props: PropsArea) {
  const { rotulo, posicoes, escolhido, descricao, altura, aoEscolher, children } = props

  function apontar(evento: PointerEvent<HTMLDivElement>) {
    if (evento.type === 'pointermove' && evento.pointerType !== 'mouse' && evento.buttons === 0) {
      return
    }
    const { left, width } = evento.currentTarget.getBoundingClientRect()
    const x = ((evento.clientX - left) / width) * LARGURA
    let perto = 0
    posicoes.forEach((posicao, indice) => {
      if (Math.abs(posicao - x) < Math.abs((posicoes[perto] ?? 0) - x)) perto = indice
    })
    aoEscolher(perto)
  }

  function teclar(evento: KeyboardEvent) {
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[evento.key]
    if (!passo) return
    evento.preventDefault()
    aoEscolher(Math.min(posicoes.length - 1, Math.max(0, escolhido + passo)))
  }

  return (
    <div
      className="grafico"
      role="slider"
      tabIndex={0}
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={posicoes.length - 1}
      aria-valuenow={escolhido}
      aria-valuetext={descricao}
      onPointerDown={apontar}
      onPointerMove={apontar}
      onKeyDown={teclar}
    >
      <svg viewBox={`0 0 ${LARGURA} ${altura}`} aria-hidden="true">
        {children}
      </svg>
    </div>
  )
}

const LINHA = { altura: 176, topo: 12, base: 146, esquerda: 6, direita: 304 }

interface PropsLinha<P extends Ponto> {
  rotulo: string
  pontos: P[]
  formatar: (valor: number) => string
  detalhar: (ponto: P) => string
}

/** Valores ao longo do tempo. O último aparece escolhido ao abrir. */
export function GraficoLinha<P extends Ponto>(props: PropsLinha<P>) {
  const { rotulo, pontos, formatar, detalhar } = props
  const [tocado, setTocado] = useState<number | null>(null)
  const escolhido = Math.min(tocado ?? pontos.length - 1, pontos.length - 1)
  const ponto = pontos[escolhido]
  if (!ponto) return null

  const leitura = (
    <p className="leitura">
      <b>{formatar(ponto.valor)}</b>
      <span>{detalhar(ponto)}</span>
    </p>
  )
  if (pontos.length < 2) return leitura

  const { altura, topo, base, esquerda, direita } = LINHA
  const marcas = marcasDoEixo(pontos.map((p) => p.valor))
  const menor = marcas[0] ?? 0
  const alcance = (marcas.at(-1) ?? 1) - menor
  const tempos = pontos.map((p) => lerData(p.data).getTime())
  const inicio = tempos[0] ?? 0
  const duracao = (tempos.at(-1) ?? 0) - inicio
  const x = tempos.map((tempo, indice) => {
    const fracao = duracao > 0 ? (tempo - inicio) / duracao : indice / (tempos.length - 1)
    return esquerda + fracao * (direita - esquerda)
  })
  const y = (valor: number) => base - ((valor - menor) / alcance) * (base - topo)
  const linha = pontos.map((p, i) => `${i ? 'L' : 'M'}${x[i]} ${y(p.valor)}`).join('')
  const xEscolhido = x[escolhido] ?? 0
  const ultimo = pontos.length - 1

  return (
    <>
      {leitura}
      <Area
        rotulo={rotulo}
        posicoes={x}
        escolhido={escolhido}
        descricao={`${formatar(ponto.valor)}, ${detalhar(ponto)}`}
        altura={altura}
        aoEscolher={setTocado}
      >
        {marcas.map((marca) => (
          <g key={marca}>
            <line x1="0" x2={direita + 6} y1={y(marca)} y2={y(marca)} className="grade" />
            <text x={LARGURA} y={y(marca) + 4} textAnchor="end">
              {formatarNumero(marca)}
            </text>
          </g>
        ))}
        <path d={`${linha}L${x[ultimo]} ${base}L${x[0]} ${base}Z`} className="area" />
        <line x1={xEscolhido} x2={xEscolhido} y1={topo} y2={base} className="mira" />
        <path d={linha} className="traco" />
        {pontos.map((p, indice) =>
          indice === ultimo || indice === escolhido ? (
            <circle key={x[indice]} cx={x[indice]} cy={y(p.valor)} r="5" className="ponto" />
          ) : null,
        )}
        <text x={x[0]} y={altura - 8}>
          {diaEMes(pontos[0]?.data ?? '')}
        </text>
        {duracao > 0 && (
          <text x={direita + 6} y={altura - 8} textAnchor="end">
            {diaEMes(pontos[ultimo]?.data ?? '')}
          </text>
        )}
      </Area>
    </>
  )
}

const ANILHA = { largura: 20, altura: 10, folga: 2 }

/** Cada treino é uma anilha na pilha da semana. */
export function GraficoSemanas({ semanas }: { semanas: Semana[] }) {
  const [tocada, setTocada] = useState<number | null>(null)
  const escolhida = tocada ?? semanas.length - 1
  const semana = semanas[escolhida]
  if (!semana) return null

  const maior = Math.max(5, ...semanas.map((s) => s.sessoes.length))
  const base = 8 + maior * (ANILHA.altura + ANILHA.folga)
  const vao = LARGURA / semanas.length
  const x = semanas.map((_, indice) => vao * (indice + 0.5))
  // Com poucas semanas, a data cabe embaixo da própria coluna.
  const largas = semanas.length < 5
  const total = semana.sessoes.length
  const titulo = `${total} ${total === 1 ? 'treino' : 'treinos'}`
  const quando =
    escolhida === semanas.length - 1 ? 'Nesta semana' : `Semana de ${diaEMes(semana.inicio)}`
  const nomes = semana.sessoes.map((s) => s.nome).join(', ')

  const leitura = (
    <p className="leitura">
      <b>{titulo}</b>
      <span>
        {quando}
        {nomes && `: ${nomes}`}
      </span>
    </p>
  )
  if (semanas.length < 2) return leitura

  return (
    <>
      {leitura}
      <Area
        rotulo="Treinos por semana"
        posicoes={x}
        escolhido={escolhida}
        descricao={`${titulo}. ${quando}. ${nomes}`}
        altura={base + 26}
        aoEscolher={setTocada}
      >
        {semanas.map(({ inicio, sessoes }, indice) => (
          <g key={inicio} className={indice === escolhida ? 'semana escolhida' : 'semana'}>
            {sessoes.map((sessao, andar) => (
              <rect
                key={sessao.id}
                x={(x[indice] ?? 0) - ANILHA.largura / 2}
                y={base - (andar + 1) * (ANILHA.altura + ANILHA.folga)}
                width={ANILHA.largura}
                height={ANILHA.altura}
                rx="3"
              />
            ))}
          </g>
        ))}
        <line x1="0" x2={LARGURA} y1={base} y2={base} className="grade" />
        <text x={largas ? x[0] : 0} y={base + 18} textAnchor={largas ? 'middle' : 'start'}>
          {diaEMes(semanas[0]?.inicio ?? '')}
        </text>
        <text x={largas ? x.at(-1) : LARGURA} y={base + 18} textAnchor={largas ? 'middle' : 'end'}>
          esta semana
        </text>
      </Area>
    </>
  )
}
