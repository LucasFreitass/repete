import { useState } from 'react'
import { mudarAcademia } from '../dados/plano'
import { catalogo, nomeEquipamento, nomeGrupo } from '../dominio/catalogo'
import type { Academia, Equipamento, Exercicio } from '../dominio/tipos'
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
  /** Deixa de fora o que não serve, como outra forma de contar as séries. */
  aceitar?: (exercicio: Exercicio) => boolean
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
  const { aceitar = () => true } = props
  const [duvida, setDuvida] = useState<Exercicio | null>(null)
  const [busca, setBusca] = useState('')
  const [manter, setManter] = useState(false)

  const base = atual
    ? opcoesDeTroca(atual, academia)
    : catalogo.filter((exercicio) => disponivel(exercicio, academia))
  const comOriginal =
    original && original.id !== atual?.id
      ? [original, ...base.filter((opcao) => opcao.id !== original.id)]
      : base
  const opcoes = (
    busca ? catalogo.filter((opcao) => simples(opcao.nome).includes(simples(busca))) : comOriginal
  ).filter(aceitar)
  const faltaEm = (opcao: Exercicio) =>
    opcao.equipamentos.filter((e) => !academia.equipamentos.includes(e))
  const nomes = (lista: Equipamento[]) =>
    lista.map((e) => nomeEquipamento[e].toLowerCase()).join(' e ')

  if (duvida) {
    const falta = faltaEm(duvida)
    return (
      <Folha titulo={`${academia.nome} tem ${nomes(falta)}?`} aoFechar={aoFechar}>
        <p className="suave">
          Se tiver, o app passa a contar com isso nesta academia em todos os treinos.
        </p>
        <button
          type="button"
          className="botao claro"
          onClick={async () => {
            await mudarAcademia(academia.id, ({ equipamentos }) => ({
              equipamentos: [...new Set([...equipamentos, ...falta])],
            }))
            aoEscolher(duvida, manter)
          }}
        >
          Tem
        </button>
        <button
          type="button"
          className="botao secundario"
          onClick={() => aoEscolher(duvida, manter)}
        >
          Não tem, usar mesmo assim
        </button>
      </Folha>
    )
  }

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
          const falta = faltaEm(opcao)
          return (
            <li key={opcao.id}>
              <button
                type="button"
                onClick={() => (falta.length > 0 ? setDuvida(opcao) : aoEscolher(opcao, manter))}
              >
                <Miniatura exercicio={opcao} />
                <span>
                  {opcao.nome}
                  <small>
                    {falta.length > 0
                      ? `${opcao.id === original?.id ? 'Do seu plano. ' : ''}Precisa de ${nomes(falta)}`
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
