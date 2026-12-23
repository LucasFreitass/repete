import { useState } from 'react'
import { catalogo, nomeEquipamento, nomeGrupo } from '../dominio/catalogo'
import type { Academia, Exercicio } from '../dominio/tipos'
import { disponivel, opcoesDeTroca } from '../dominio/trocas'
import { Chave } from './Chave'
import { Miniatura } from './Demonstracao'
import { Folha } from './Folha'

interface Props {
  titulo: string
  academia: Academia
  /** Exercício que será trocado. Sem ele, mostra o catálogo inteiro. */
  atual?: Exercicio
  /** Exercício do plano, para poder voltar a ele. */
  original?: Exercicio
  /** Texto da opção de guardar a escolha. Sem ele, a opção não aparece. */
  guardar?: string
  aoEscolher: (exercicio: Exercicio, guardar: boolean) => void
  aoFechar: () => void
}

const simples = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

export function EscolherExercicio(props: Props) {
  const { titulo, academia, atual, original, guardar, aoEscolher, aoFechar } = props
  const [busca, setBusca] = useState('')
  const [manter, setManter] = useState(false)

  const base = atual
    ? opcoesDeTroca(atual, academia)
    : catalogo.filter((exercicio) => disponivel(exercicio, academia))
  const comOriginal =
    original && original.id !== atual?.id && disponivel(original, academia)
      ? [original, ...base.filter((opcao) => opcao.id !== original.id)]
      : base
  const opcoes = busca
    ? catalogo.filter((opcao) => simples(opcao.nome).includes(simples(busca)))
    : comOriginal

  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      <input
        type="search"
        className="campo"
        placeholder="Buscar em todos os exercícios"
        aria-label="Buscar exercício"
        value={busca}
        onChange={(evento) => setBusca(evento.target.value)}
      />
      {guardar && (
        <Chave ligada={manter} aoMudar={setManter}>
          {guardar}
        </Chave>
      )}
      <ul className="opcoes">
        {opcoes.map((opcao) => {
          const falta = opcao.equipamentos.filter((e) => !academia.equipamentos.includes(e))
          return (
            <li key={opcao.id}>
              <button type="button" onClick={() => aoEscolher(opcao, manter)}>
                <Miniatura exercicio={opcao} />
                <span>
                  {opcao.nome}
                  <small>
                    {falta.length > 0
                      ? `Sem ${falta.map((e) => nomeEquipamento[e].toLowerCase()).join(' e ')} aqui`
                      : opcao.id === original?.id
                        ? 'Do seu plano'
                        : nomeGrupo[opcao.grupo]}
                  </small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {opcoes.length === 0 && (
        <p className="suave">Nenhum exercício encontrado. Tente outro nome na busca.</p>
      )}
    </Folha>
  )
}
