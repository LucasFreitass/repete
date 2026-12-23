import { useState } from 'react'
import { formatarNumero } from '../dominio/formato'

interface Props {
  rotulo: string
  valor: number
  passo: number
  decimal?: boolean
  aoMudar: (valor: number) => void
}

const arredondar = (valor: number) => Math.round(Math.max(0, valor) * 100) / 100

/** Número grande com menos e mais. Tocar no número abre o teclado. */
export function Passador({ rotulo, valor, passo, decimal = false, aoMudar }: Props) {
  const [digitando, setDigitando] = useState<string | null>(null)

  function confirmar() {
    if (digitando === null) return
    const lido = Number(digitando.replace(',', '.'))
    if (digitando.trim() !== '' && Number.isFinite(lido)) {
      aoMudar(arredondar(decimal ? lido : Math.round(lido)))
    }
    setDigitando(null)
  }

  return (
    <div className="passador">
      <button
        type="button"
        aria-label={`Menos ${formatarNumero(passo)} ${rotulo}`}
        onClick={() => aoMudar(arredondar(valor - passo))}
      >
        −
      </button>
      <label>
        <input
          type="text"
          inputMode={decimal ? 'decimal' : 'numeric'}
          value={digitando ?? formatarNumero(valor).replace('.', '')}
          onFocus={(evento) => {
            setDigitando(String(valor).replace('.', ','))
            const campo = evento.currentTarget
            // Se a pessoa já foi para outro campo, selecionar traria o foco de volta.
            requestAnimationFrame(() => document.activeElement === campo && campo.select())
          }}
          onChange={(evento) => setDigitando(evento.target.value.replace(/[^\d.,]/g, ''))}
          onBlur={confirmar}
          onKeyDown={(evento) => evento.key === 'Enter' && evento.currentTarget.blur()}
        />
        <span>{rotulo}</span>
      </label>
      <button
        type="button"
        aria-label={`Mais ${formatarNumero(passo)} ${rotulo}`}
        onClick={() => aoMudar(arredondar(valor + passo))}
      >
        +
      </button>
    </div>
  )
}
