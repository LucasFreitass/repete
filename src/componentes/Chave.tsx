import { type ReactNode, useEffect, useState } from 'react'

interface Props {
  children: ReactNode
  ligada: boolean
  aoMudar: (ligada: boolean) => void
}

/** Responde ao toque na hora, sem esperar a gravação no banco. */
export function Chave({ children, ligada, aoMudar }: Props) {
  const [valor, setValor] = useState(ligada)
  useEffect(() => setValor(ligada), [ligada])
  return (
    <label className="chave">
      <span>{children}</span>
      <input
        type="checkbox"
        checked={valor}
        onChange={(evento) => {
          setValor(evento.target.checked)
          aoMudar(evento.target.checked)
        }}
      />
    </label>
  )
}
