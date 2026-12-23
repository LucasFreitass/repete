import { corrigirExercicio } from '../dados/sessao'
import { buscarExercicio, equipamentos } from '../dominio/catalogo'
import type { Exercicio, ItemTreino, Sessao } from '../dominio/tipos'
import { useDados } from '../ganchos'
import { EscolherExercicio } from './EscolherExercicio'

interface Props {
  sessao: Sessao
  item: ItemTreino
  aoCorrigir?: (exercicio: Exercicio) => void
  aoFechar: () => void
}

/** Muda qual exercício foi feito em um treino do histórico, mantendo as séries. */
export function CorrigirExercicio({ sessao, item, aoCorrigir, aoFechar }: Props) {
  const { academias, academia, treinos } = useDados()
  const registrado = buscarExercicio(item.exercicioId)
  const planejado = treinos
    .find((treino) => treino.id === sessao.treinoId)
    ?.itens.find(({ id }) => id === item.id)

  return (
    <EscolherExercicio
      titulo="Qual você fez?"
      // Se a academia foi apagada, não há aparelhos para confirmar.
      academia={academias.find((a) => a.id === sessao.academiaId) ?? { ...academia, equipamentos }}
      atual={registrado}
      original={planejado && buscarExercicio(planejado.exercicioId)}
      aceitar={({ medida }) => medida === registrado.medida}
      aoEscolher={async (escolhido) => {
        aoFechar()
        await corrigirExercicio(sessao.id, item.id, escolhido.id)
        aoCorrigir?.(escolhido)
      }}
      aoFechar={aoFechar}
    />
  )
}
