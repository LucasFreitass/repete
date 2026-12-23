import { useState } from 'react'
import { salvarCorpo } from '../dados/corpo'
import { formatarMedida, medidasCorporais, nomeMedida, unidadeDe } from '../dominio/corpo'
import { pontosDoCorpo } from '../dominio/evolucao'
import { dataLocal } from '../dominio/semana'
import type { MedidaCorporal, RegistroCorporal } from '../dominio/tipos'
import { useDados } from '../ganchos'
import { Folha } from './Folha'

type Campos = Partial<Record<MedidaCorporal, string>>

const paraCampos = (registro?: RegistroCorporal): Campos =>
  Object.fromEntries(
    Object.entries(registro?.valores ?? {}).map(([medida, valor]) => [
      medida,
      String(valor).replace('.', ','),
    ]),
  )

/** Nulo quando o texto não é um número que faça sentido para o corpo. */
function lerNumero(texto: string): number | null {
  const valor = Number(texto.replace(',', '.'))
  return Number.isFinite(valor) && valor > 0 && valor < 500 ? Math.round(valor * 10) / 10 : null
}

interface Props {
  /** Dia a corrigir. Sem ele, registra hoje. */
  dia?: string
  aoFechar: () => void
}

export function RegistrarCorpo({ dia, aoFechar }: Props) {
  const { corpo } = useDados()
  const registroDe = (data: string) => corpo.find((registro) => registro.id === data)
  const [data, setData] = useState(dia ?? dataLocal())
  const [campos, setCampos] = useState(() => paraCampos(registroDe(data)))
  const preenchidos = medidasCorporais.filter((medida) => campos[medida]?.trim())
  const invalidos = preenchidos.filter((medida) => lerNumero(campos[medida] ?? '') === null)
  const jaExiste = registroDe(data) !== undefined

  function mudarData(nova: string) {
    if (!nova) return
    setData(nova)
    const existente = registroDe(nova)
    if (existente) setCampos(paraCampos(existente))
  }

  async function salvar() {
    await salvarCorpo(
      data,
      Object.fromEntries(
        preenchidos.map((medida) => [medida, lerNumero(campos[medida] ?? '') ?? undefined]),
      ),
    )
    aoFechar()
  }

  return (
    <Folha titulo="Peso e medidas" aoFechar={aoFechar}>
      <p className="suave">Preencha só o que você mediu.</p>
      <form
        onSubmit={(evento) => {
          evento.preventDefault()
          void salvar()
        }}
      >
        <label className="rotulo">
          Dia
          <input
            type="date"
            className="campo"
            value={data}
            max={dataLocal()}
            onChange={(evento) => mudarData(evento.target.value)}
          />
        </label>
        <div className="medidas">
          {medidasCorporais.map((medida) => {
            const anterior = pontosDoCorpo(corpo, medida)
              .filter((ponto) => ponto.data < data)
              .at(-1)
            return (
              <label key={medida} className="rotulo">
                {nomeMedida[medida]}, em {unidadeDe(medida)}
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className="campo"
                  value={campos[medida] ?? ''}
                  aria-invalid={invalidos.includes(medida)}
                  onChange={(evento) =>
                    setCampos({ ...campos, [medida]: evento.target.value.replace(/[^\d.,]/g, '') })
                  }
                />
                {anterior && <small>Antes: {formatarMedida(medida, anterior.valor)}</small>}
              </label>
            )
          })}
        </div>
        {invalidos.length > 0 && (
          <p className="nota" role="alert">
            Confira {invalidos.map((medida) => nomeMedida[medida].toLowerCase()).join(' e ')}.
          </p>
        )}
        <button
          type="submit"
          className="botao claro"
          disabled={invalidos.length > 0 || (preenchidos.length === 0 && !jaExiste)}
        >
          {preenchidos.length === 0 && jaExiste ? 'Apagar este dia' : 'Salvar'}
        </button>
      </form>
    </Folha>
  )
}
