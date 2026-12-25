import { useEffect } from 'react'
import { useLocation } from 'wouter'

const ESPERA = 1_000

/**
 * O que acabou de ser criado leva um instante para chegar à tela. Por isso, só
 * volta para a lista quando o item não existe mesmo.
 */
export function Ausente({ voltarPara }: { voltarPara: string }) {
  const [, navegar] = useLocation()
  useEffect(() => {
    const espera = setTimeout(() => navegar(voltarPara, { replace: true }), ESPERA)
    return () => clearTimeout(espera)
  }, [navegar, voltarPara])
  return null
}
