import type { Exercicio } from '../dominio/tipos'

/** Alterna as duas posições do movimento. Com uma imagem só, fica parada. */
export function Demonstracao({ exercicio }: { exercicio: Exercicio }) {
  const [inicio, fim] = exercicio.imagens
  if (!inicio) {
    return <div className="demo demo-vazia">A demonstração deste está no vídeo.</div>
  }
  return (
    <div className="demo">
      <img
        src={`/exercicios/${inicio}.webp`}
        alt={`Demonstração: ${exercicio.nome}`}
        width="512"
        height="512"
      />
      {fim && (
        <img className="demo-fim" src={`/exercicios/${fim}.webp`} alt="" width="512" height="512" />
      )}
    </div>
  )
}

export function Miniatura({ exercicio }: { exercicio: Exercicio }) {
  const imagem = exercicio.imagens.at(-1)
  return (
    <span className="miniatura">
      {imagem && (
        <img src={`/exercicios/${imagem}.webp`} alt="" width="56" height="56" loading="lazy" />
      )}
    </span>
  )
}
