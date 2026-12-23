import type { Exercicio } from '../dominio/tipos'
import { Folha } from './Folha'

export function Video({ exercicio, aoFechar }: { exercicio: Exercicio; aoFechar: () => void }) {
  return (
    <Folha titulo={exercicio.nome} aoFechar={aoFechar}>
      {navigator.onLine ? (
        <iframe
          className="video"
          title={`Vídeo: ${exercicio.nome}`}
          src={`https://www.youtube-nocookie.com/embed/${exercicio.video}?playsinline=1&rel=0`}
          // Sem a origem, o YouTube recusa o vídeo com o erro 153.
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <p className="aviso">
          O vídeo precisa de internet. A animação e o passo a passo funcionam sem ela.
        </p>
      )}
    </Folha>
  )
}
