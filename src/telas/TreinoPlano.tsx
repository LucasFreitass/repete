import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Ausente } from '../componentes/Ausente'
import { Chave } from '../componentes/Chave'
import { EscolherExercicio } from '../componentes/EscolherExercicio'
import { Confirmar } from '../componentes/Folha'
import { ListaExercicios } from '../componentes/ListaExercicios'
import { Passador } from '../componentes/Passador'
import { BotaoDeAjuste } from '../componentes/PedirAjuste'
import { apagarTreino, novoItem, salvarTreino } from '../dados/plano'
import { iniciarSessao } from '../dados/sessao'
import { buscarExercicio } from '../dominio/catalogo'
import { diasLongos } from '../dominio/semana'
import type { Cor, ItemTreino, Treino } from '../dominio/tipos'
import { resolverTreino, trocarExercicio } from '../dominio/trocas'
import { useDados } from '../ganchos'
import { prepararSom } from '../som'

const CORES: Cor[] = ['vermelha', 'azul', 'amarela', 'verde', 'branca', 'presilha']
const nomeDaCor: Record<Cor, string> = {
  vermelha: 'Vermelha',
  azul: 'Azul',
  amarela: 'Amarela',
  verde: 'Verde',
  branca: 'Branca',
  presilha: 'Cinza',
}

export function TreinoPlano({ id }: { id: string }) {
  const { treinos } = useDados()
  const treino = treinos.find((t) => t.id === id)
  if (!treino) return <Ausente voltarPara="/semana" />
  return <VerOuEditar treino={treino} />
}

/** Um treino vazio já abre na edição. */
function VerOuEditar({ treino }: { treino: Treino }) {
  const [editando, setEditando] = useState(treino.itens.length === 0)
  if (editando) return <Editor treino={treino} aoFechar={() => setEditando(false)} />
  return <Visao treino={treino} aoEditar={() => setEditando(true)} />
}

function Visao({ treino, aoEditar }: { treino: Treino; aoEditar: () => void }) {
  const { academia, trocas, aberta } = useDados()
  const [, navegar] = useLocation()
  const itens = resolverTreino(treino, academia, trocas)
  const dia = treino.diaSemana ? diasLongos[treino.diaSemana - 1] : 'todos os dias'

  return (
    <div className={`tela cor-${treino.cor}`}>
      <header className="topo">
        <Link href="/semana" className="texto-botao">
          Voltar
        </Link>
        <button type="button" className="texto-botao" onClick={aoEditar}>
          Editar treino
        </button>
      </header>
      <h1 className="titulo">{treino.nome}</h1>
      <p className="legenda">
        {dia}, {treino.minutos} min, em {academia.nome}
      </p>
      {treino.aquecimento && <p className="aquecimento">{treino.aquecimento}</p>}
      <BotaoDeAjuste treino={treino} itens={itens} />
      <ListaExercicios itens={itens} />
      {itens.length === 0 && <p className="suave">Este treino ainda não tem exercícios.</p>}
      <div className="acao">
        {aberta ? (
          <Link href="/treino" className={`botao dia cor-${aberta.cor}`}>
            Continuar {aberta.nome.toLowerCase()}
          </Link>
        ) : (
          itens.length > 0 && (
            <button
              type="button"
              className="botao dia"
              onClick={async () => {
                prepararSom()
                await iniciarSessao(treino, academia, trocas)
                navegar('/treino')
              }}
            >
              Começar este treino
            </button>
          )
        )}
      </div>
    </div>
  )
}

interface PropsItem {
  item: ItemTreino
  primeiro: boolean
  ultimo: boolean
  aoMudar: (item: ItemTreino) => void
  aoMover: (passo: number) => void
  aoTrocar: () => void
  aoRemover: () => void
}

function EditarItem(props: PropsItem) {
  const { item, primeiro, ultimo, aoMudar, aoMover, aoTrocar, aoRemover } = props
  const { nome, medida } = buscarExercicio(item.exercicioId)
  const unidade = medida === 'tempo' ? 'seg.' : 'reps'
  const passo = medida === 'tempo' ? 5 : 1

  return (
    <li className="editar-item">
      <header>
        <h3>{nome}</h3>
        <button
          type="button"
          aria-label={`Subir ${nome}`}
          disabled={primeiro}
          onClick={() => aoMover(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label={`Descer ${nome}`}
          disabled={ultimo}
          onClick={() => aoMover(1)}
        >
          ↓
        </button>
      </header>
      {medida === 'livre' ? (
        <input
          className="campo"
          aria-label={`Quanto fazer de ${nome}`}
          value={item.alvo ?? ''}
          onChange={(evento) => aoMudar({ ...item, alvo: evento.target.value })}
        />
      ) : (
        <div className="campos dois pequenos">
          <Passador
            rotulo="séries"
            passo={1}
            valor={item.series}
            aoMudar={(series) => aoMudar({ ...item, series: Math.min(10, Math.max(1, series)) })}
          />
          <Passador
            rotulo="descanso (s)"
            passo={15}
            valor={item.descanso}
            aoMudar={(descanso) => aoMudar({ ...item, descanso: Math.min(600, descanso) })}
          />
          <Passador
            rotulo={`mín. ${unidade}`}
            passo={passo}
            valor={item.min}
            aoMudar={(valor) => {
              const min = Math.max(1, valor)
              aoMudar({ ...item, min, max: Math.max(min, item.max) })
            }}
          />
          <Passador
            rotulo={`máx. ${unidade}`}
            passo={passo}
            valor={item.max}
            aoMudar={(valor) => {
              const max = Math.max(1, valor)
              aoMudar({ ...item, max, min: Math.min(max, item.min) })
            }}
          />
          <Chave
            ligada={item.porLado === true}
            aoMudar={(porLado) => aoMudar({ ...item, porLado })}
          >
            Por lado
            <small>Repete cada série dos dois lados</small>
          </Chave>
        </div>
      )}
      <footer>
        <button type="button" className="texto-botao" onClick={aoTrocar}>
          Trocar
        </button>
        <button type="button" className="texto-botao perigo" onClick={aoRemover}>
          Remover
        </button>
      </footer>
    </li>
  )
}

function Editor({ treino, aoFechar }: { treino: Treino; aoFechar: () => void }) {
  const { academia } = useDados()
  const [, navegar] = useLocation()
  const [rascunho, setRascunho] = useState(treino)
  const [escolha, setEscolha] = useState<ItemTreino | 'novo' | null>(null)
  const [apagando, setApagando] = useState(false)

  const mudar = (parte: Partial<Treino>) => setRascunho({ ...rascunho, ...parte })
  const mudarItens = (itens: ItemTreino[]) => mudar({ itens })

  function mover(indice: number, passo: number) {
    const itens = [...rascunho.itens]
    const [item] = itens.splice(indice, 1)
    if (item) itens.splice(indice + passo, 0, item)
    mudarItens(itens)
  }

  function escolher(exercicioId: string) {
    if (escolha === 'novo') mudarItens([...rascunho.itens, novoItem(exercicioId)])
    else if (escolha) {
      // Se a forma de contar mudou, as séries e repetições antigas não servem.
      const exercicio = buscarExercicio(exercicioId)
      const mesma = exercicio.medida === buscarExercicio(escolha.exercicioId).medida
      const novo = mesma
        ? trocarExercicio(escolha, exercicio)
        : { ...novoItem(exercicioId), id: escolha.id }
      mudarItens(rascunho.itens.map((item) => (item.id === escolha.id ? novo : item)))
    }
    setEscolha(null)
  }

  async function salvar() {
    await salvarTreino({ ...rascunho, nome: rascunho.nome.trim() || 'Treino' })
    aoFechar()
  }

  return (
    <div className={`tela cor-${rascunho.cor}`}>
      <header className="topo">
        <button type="button" className="texto-botao" onClick={aoFechar}>
          Cancelar
        </button>
        <span>Editar treino</span>
      </header>
      <label className="rotulo">
        Nome
        <input
          className="campo"
          value={rascunho.nome}
          onChange={(evento) => mudar({ nome: evento.target.value })}
        />
      </label>
      <div className="lado-a-lado">
        <label className="rotulo">
          Dia
          <select
            className="campo"
            value={rascunho.diaSemana ?? ''}
            onChange={(evento) => mudar({ diaSemana: Number(evento.target.value) || null })}
          >
            {diasLongos.map((dia, indice) => (
              <option key={dia} value={indice + 1}>
                {dia}
              </option>
            ))}
            <option value="">todos os dias</option>
          </select>
        </label>
        <label className="rotulo">
          Duração
          <select
            className="campo"
            value={rascunho.minutos}
            onChange={(evento) => mudar({ minutos: Number(evento.target.value) })}
          >
            {[10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90].map((minutos) => (
              <option key={minutos} value={minutos}>
                {minutos} min
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="cores">
        <legend>Cor da anilha</legend>
        {CORES.map((cor) => (
          <label key={cor} className={`cor-${cor}`}>
            <input
              type="radio"
              name="cor"
              aria-label={nomeDaCor[cor]}
              checked={rascunho.cor === cor}
              onChange={() => mudar({ cor })}
            />
          </label>
        ))}
      </fieldset>
      <label className="rotulo">
        Aquecimento
        <textarea
          className="campo"
          rows={3}
          value={rascunho.aquecimento}
          onChange={(evento) => mudar({ aquecimento: evento.target.value })}
        />
      </label>
      <h2 className="secao">Exercícios</h2>
      <ol className="editar-itens">
        {rascunho.itens.map((item, indice) => (
          <EditarItem
            key={item.id}
            item={item}
            primeiro={indice === 0}
            ultimo={indice === rascunho.itens.length - 1}
            aoMudar={(novo) =>
              mudarItens(rascunho.itens.map((outro) => (outro.id === novo.id ? novo : outro)))
            }
            aoMover={(passo) => mover(indice, passo)}
            aoTrocar={() => setEscolha(item)}
            aoRemover={() => mudarItens(rascunho.itens.filter((outro) => outro.id !== item.id))}
          />
        ))}
      </ol>
      <button type="button" className="botao secundario" onClick={() => setEscolha('novo')}>
        Adicionar exercício
      </button>
      <button type="button" className="texto-botao perigo" onClick={() => setApagando(true)}>
        Apagar treino
      </button>
      <div className="acao">
        <button type="button" className="botao dia" onClick={salvar}>
          Salvar treino
        </button>
      </div>
      {escolha && (
        <EscolherExercicio
          titulo={escolha === 'novo' ? 'Adicionar exercício' : 'Trocar no plano'}
          academia={academia}
          atual={escolha === 'novo' ? undefined : buscarExercicio(escolha.exercicioId)}
          aoEscolher={(exercicio) => escolher(exercicio.id)}
          aoFechar={() => setEscolha(null)}
        />
      )}
      {apagando && (
        <Confirmar
          titulo="Apagar este treino?"
          texto="Ele sai da sua semana. Os treinos que você já fez continuam no histórico."
          acao="Apagar treino"
          aoConfirmar={async () => {
            navegar('/semana', { replace: true })
            await apagarTreino(treino.id)
          }}
          aoFechar={() => setApagando(false)}
        />
      )}
    </div>
  )
}
