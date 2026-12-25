import { useEffect, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { BarraSemana } from '../componentes/BarraSemana'
import { Chave } from '../componentes/Chave'
import { Folha } from '../componentes/Folha'
import { ListaDeMudancas } from '../componentes/ListaDeMudancas'
import { Passador } from '../componentes/Passador'
import { usarProposta } from '../dados/plano'
import {
  apagarRascunho,
  guardarRascunho,
  lerRascunho,
  type Rascunho,
  type Rodada,
  rascunhoVazio,
} from '../dados/rascunho'
import { buscarExercicio } from '../dominio/catalogo'
import { formatarAlvo } from '../dominio/formato'
import {
  compararPlanos,
  escreverPedidoDePlano,
  LIMITE_DO_PEDIDO,
  lerResposta,
  type MudancaNoPlano,
  montarTreinos,
  nomeObjetivo,
  type Objetivo,
  RespostaInvalida,
  type RespostasDoPlano,
  type TreinoProposto,
} from '../dominio/plano'
import { diasLongos } from '../dominio/semana'
import type { Treino } from '../dominio/tipos'
import { useDados } from '../ganchos'

const objetivos = Object.keys(nomeObjetivo) as Objetivo[]
const AJUSTES = ['Quero treinos mais curtos', 'Quero treinar mais um dia', 'Deixe mais leve']
const diaDe = ({ diaSemana }: TreinoProposto) => diasLongos[diaSemana - 1]

/** Conversa com a IA que a pessoa já usa: o app copia o pedido e lê a resposta. */
export function MontarPlano() {
  const { academia, ajustes } = useDados()
  const [rascunho, setRascunho] = useState(lerRascunho)
  const [copiou, setCopiou] = useState(true)
  const { respostas, rodadas, ajuste, esperando } = rascunho
  const atual = rodadas.at(-1)

  useEffect(() => guardarRascunho(rascunho), [rascunho])
  const mudar = (mudancas: Partial<Rascunho>) => setRascunho({ ...rascunho, ...mudancas })

  const escrever = (mudanca: string) =>
    escreverPedidoDePlano({
      respostas,
      academia,
      cuidarLombar: ajustes.cuidarLombar,
      orientacoes: ajustes.orientacoes,
      ajuste: atual && mudanca ? { plano: atual.plano, texto: mudanca } : undefined,
    })

  async function copiar(mudanca = ajuste) {
    mudar({ ajuste: mudanca, esperando: true })
    try {
      await navigator.clipboard.writeText(escrever(mudanca))
      setCopiou(true)
    } catch {
      setCopiou(false)
    }
  }

  if (esperando) {
    return (
      <TrazerResposta
        pedido={copiou ? null : escrever(ajuste)}
        aoCopiar={() => void copiar()}
        aoVoltar={() => mudar({ esperando: false, ajuste: '' })}
        aoLer={(lida) =>
          mudar({ rodadas: [...rodadas, { ...lida, ajuste }], ajuste: '', esperando: false })
        }
      />
    )
  }

  if (atual) {
    return (
      <Proposta
        atual={atual}
        anterior={rodadas.at(-2)}
        numero={rodadas.length}
        aoPedir={(texto) => void copiar(texto)}
        aoDesfazer={() => mudar({ rodadas: rodadas.slice(0, -1) })}
        aoRecomecar={() => setRascunho({ ...rascunhoVazio(), respostas })}
      />
    )
  }

  return (
    <Perguntas
      respostas={respostas}
      temCuidados={ajustes.cuidarLombar || ajustes.orientacoes.length > 0}
      aoMudar={(mudancas) => mudar({ respostas: { ...respostas, ...mudancas } })}
      aoCopiar={() => void copiar('')}
    />
  )
}

interface PropsPerguntas {
  respostas: RespostasDoPlano
  temCuidados: boolean
  aoMudar: (mudancas: Partial<RespostasDoPlano>) => void
  aoCopiar: () => void
}

function Perguntas({ respostas, temCuidados, aoMudar, aoCopiar }: PropsPerguntas) {
  const entre = (valor: number, menor: number, maior: number) =>
    Math.min(maior, Math.max(menor, valor))
  return (
    <div className="tela cor-azul">
      <header className="topo">
        <Link href="/semana" className="texto-botao">
          Voltar
        </Link>
      </header>
      <h1 className="titulo menor">Montar com IA</h1>
      <fieldset className="exemplos marcar">
        <legend>Objetivo</legend>
        {objetivos.map((objetivo) => (
          <label key={objetivo}>
            <input
              type="radio"
              name="objetivo"
              checked={respostas.objetivo === objetivo}
              onChange={() => aoMudar({ objetivo })}
            />
            {nomeObjetivo[objetivo]}
          </label>
        ))}
      </fieldset>
      <div className="campos dois">
        <Passador
          rotulo="dias por semana"
          passo={1}
          valor={respostas.dias}
          aoMudar={(dias) => aoMudar({ dias: entre(dias, 1, 7) })}
        />
        <Passador
          rotulo="min por treino"
          passo={5}
          valor={respostas.minutos}
          aoMudar={(minutos) => aoMudar({ minutos: entre(minutos, 15, 120) })}
        />
      </div>
      <label className="rotulo">
        Algo para priorizar ou evitar?
        <textarea
          className="campo"
          rows={3}
          maxLength={LIMITE_DO_PEDIDO}
          placeholder="Quero mais costas. Não gosto de prancha."
          value={respostas.texto}
          onChange={(evento) => aoMudar({ texto: evento.target.value })}
        />
      </label>
      {temCuidados && (
        <Chave ligada={respostas.cuidados} aoMudar={(cuidados) => aoMudar({ cuidados })}>
          Levar Cuidados e Orientações
          <small>Os textos dos seus Ajustes vão junto no pedido</small>
        </Chave>
      )}
      <p className="nota">
        O pedido leva suas respostas, os aparelhos e esportes da academia e a lista de exercícios.
        Nada é enviado sozinho.
      </p>
      <div className="acao">
        <button type="button" className="botao dia" onClick={aoCopiar}>
          Copiar pedido
        </button>
      </div>
    </div>
  )
}

interface PropsResposta {
  /** Texto do pedido, quando o celular não deixou copiar. */
  pedido: string | null
  aoCopiar: () => void
  aoVoltar: () => void
  aoLer: (lida: ReturnType<typeof lerResposta>) => void
}

function TrazerResposta({ pedido, aoCopiar, aoVoltar, aoLer }: PropsResposta) {
  const [colado, setColado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  function ler(texto: string) {
    try {
      aoLer(lerResposta(texto))
    } catch (falha) {
      if (!(falha instanceof RespostaInvalida)) throw falha
      setErro(falha.message)
    }
  }

  async function colar() {
    setErro(null)
    let texto = ''
    try {
      texto = await navigator.clipboard.readText()
    } catch {
      // O celular não deixou ler, ou a pessoa recusou. Ainda dá para colar à mão.
    }
    if (texto.trim()) ler(texto)
    else setColado('')
  }

  return (
    <div className="tela cor-azul">
      <header className="topo">
        <button type="button" className="texto-botao" onClick={aoVoltar}>
          Voltar
        </button>
      </header>
      <h1 className="titulo menor">Agora, na sua IA</h1>
      <ol className="etapas">
        <li>
          <span className={pedido === null ? 'disco feito' : 'disco atual'} aria-hidden="true">
            {pedido !== null && 1}
          </span>
          <div>
            <p>{pedido === null ? 'Pedido copiado' : 'Copie este pedido'}</p>
            {pedido !== null && (
              <textarea
                className="campo"
                aria-label="Pedido"
                rows={4}
                readOnly
                value={pedido}
                onFocus={(evento) => evento.currentTarget.select()}
              />
            )}
          </div>
        </li>
        <li>
          <span className="disco atual" aria-hidden="true">
            2
          </span>
          <div>
            <p>Cole na conversa</p>
            <small>Claude, ChatGPT ou a que você já usa.</small>
            <div className="exemplos">
              <a href="https://claude.ai/new" target="_blank" rel="noreferrer">
                Abrir Claude
              </a>
              <a href="https://chatgpt.com/" target="_blank" rel="noreferrer">
                Abrir ChatGPT
              </a>
            </div>
          </div>
        </li>
        <li>
          <span className="disco" aria-hidden="true">
            3
          </span>
          <div>
            <p>Copie a resposta inteira</p>
          </div>
        </li>
        <li>
          <span className="disco" aria-hidden="true">
            4
          </span>
          <div>
            <p>Volte aqui e toque em colar</p>
            {colado !== null && (
              <textarea
                className="campo"
                aria-label="Resposta da IA"
                placeholder="Cole a resposta aqui"
                rows={5}
                value={colado}
                onChange={(evento) => setColado(evento.target.value)}
              />
            )}
          </div>
        </li>
      </ol>
      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}
      <div className="acao">
        {colado === null ? (
          <button type="button" className="botao dia" onClick={() => void colar()}>
            Colar resposta
          </button>
        ) : (
          <button
            type="button"
            className="botao dia"
            disabled={!colado.trim()}
            onClick={() => ler(colado)}
          >
            Ler resposta
          </button>
        )}
        <div className="links">
          <button type="button" className="texto-botao" onClick={aoCopiar}>
            Copiar o pedido de novo
          </button>
        </div>
      </div>
    </div>
  )
}

/** A barra pede treinos do plano. Aqui eles ainda são só uma proposta. */
function treinosDaBarra(rodada: Rodada): Treino[] {
  let numero = 0
  return montarTreinos(rodada.plano, () => `proposta-${numero++}`)
}

function TreinoDaProposta({ treino, cor }: { treino: TreinoProposto; cor: string }) {
  const { academia } = useDados()
  return (
    <details className={`treino-proposto cor-${cor}`}>
      <summary className="linha-treino">
        <span className="disco feito" aria-hidden="true" />
        <span>
          {treino.nome}
          <small>
            {diaDe(treino)}, {treino.itens.length} exercícios
          </small>
        </span>
      </summary>
      <ul>
        {treino.itens.map((item) => {
          const exercicio = buscarExercicio(item.exercicioId)
          const falta = exercicio.equipamentos.some((e) => !academia.equipamentos.includes(e))
          return (
            <li key={item.exercicioId}>
              <span>
                {exercicio.nome}
                {falta && <small>Sem o aparelho aqui, o app troca por um parecido</small>}
              </span>
              <b>{formatarAlvo({ ...item, id: '' }, exercicio)}</b>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function Mudou({ mudanca }: { mudanca: MudancaNoPlano }) {
  const { treino, tipo, antes, mudancas } = mudanca
  const situacao = { novo: 'treino novo', sai: 'saiu do plano', muda: '', igual: '' }[tipo]
  const diferentes = mudancas.filter((item) => item.tipo !== 'igual')
  return (
    <section>
      <h2 className="secao">
        {treino.nome}
        <small>{[diaDe(treino), situacao, ...antes].filter(Boolean).join(', ')}</small>
      </h2>
      {diferentes.length > 0 && <ListaDeMudancas mudancas={diferentes} />}
    </section>
  )
}

interface PropsProposta {
  atual: Rodada
  anterior: Rodada | undefined
  numero: number
  aoPedir: (texto: string) => void
  aoDesfazer: () => void
  aoRecomecar: () => void
}

function Proposta(props: PropsProposta) {
  const { atual, anterior, numero, aoPedir, aoDesfazer, aoRecomecar } = props
  const { aberta, treinos } = useDados()
  const [, navegar] = useLocation()
  const [pedindo, setPedindo] = useState(false)
  const [texto, setTexto] = useState('')
  const { plano, desconhecidos, ajuste } = atual
  const barra = treinosDaBarra(atual)
  const mudancas = anterior ? compararPlanos(anterior.plano, plano) : []
  const iguais = mudancas.filter(({ tipo }) => tipo === 'igual').map(({ treino }) => diaDe(treino))
  const vazio = plano.treinos.length === 0
  const diarios = treinos.filter(({ diaSemana }) => diaSemana === null).map(({ nome }) => nome)

  async function usar() {
    navegar('/semana')
    await usarProposta(plano)
    apagarRascunho()
  }

  return (
    <div className="tela cor-azul">
      <header className="topo">
        <Link href="/semana" className="texto-botao">
          Voltar
        </Link>
        <span>{numero === 1 ? 'Proposta' : `Proposta ${numero}`}</span>
      </header>
      <h1 className="titulo menor">{vazio ? 'Sem plano desta vez' : 'Seu plano novo'}</h1>
      {ajuste && <p className="fala">{ajuste}</p>}
      {!vazio && (
        <BarraSemana treinos={barra} feitos={new Set(barra.map(({ id }) => id))} hoje={0} />
      )}
      {plano.resumo && <p className="resumo">{plano.resumo}</p>}
      {desconhecidos.length > 0 && (
        <p className="aviso">
          Ficou de fora, porque o app não tem: {desconhecidos.join(', ')}. Confira se faz falta.
        </p>
      )}

      {!vazio && anterior && (
        <>
          {mudancas
            .filter(({ tipo }) => tipo !== 'igual')
            .map((mudanca) => (
              <Mudou key={`${mudanca.tipo}-${mudanca.treino.diaSemana}`} mudanca={mudanca} />
            ))}
          {iguais.length > 0 && (
            <p className="legenda">
              {iguais.length === mudancas.length
                ? 'Nada mudou em relação à proposta anterior.'
                : `Sem mudança: ${iguais.join(', ')}.`}
            </p>
          )}
          <h2 className="secao">Plano inteiro</h2>
        </>
      )}
      {plano.treinos.map((treino, indice) => (
        <TreinoDaProposta
          key={`${treino.diaSemana}-${treino.nome}`}
          treino={treino}
          cor={barra[indice]?.cor ?? 'azul'}
        />
      ))}

      {!vazio && aberta && (
        <p className="aviso">Termine o treino em andamento antes de trocar de plano.</p>
      )}
      {!vazio && treinos.length > 0 && (
        <p className="nota">
          {diarios.length > 0 && `Continua todos os dias: ${diarios.join(', ')}. `}O plano atual
          fica guardado, e dá para voltar.
        </p>
      )}
      {anterior ? (
        <button type="button" className="texto-botao" onClick={aoDesfazer}>
          Voltar à proposta anterior
        </button>
      ) : (
        <button type="button" className="texto-botao" onClick={aoRecomecar}>
          Começar de novo
        </button>
      )}
      <div className={vazio ? 'acao' : 'acao lado-a-lado'}>
        <button type="button" className="botao secundario" onClick={() => setPedindo(true)}>
          {numero === 1 ? 'Pedir um ajuste' : 'Pedir outro ajuste'}
        </button>
        {!vazio && (
          <button
            type="button"
            className="botao claro"
            disabled={aberta !== undefined}
            onClick={() => void usar()}
          >
            Usar este plano
          </button>
        )}
      </div>

      {pedindo && (
        <Folha titulo="O que você quer mudar?" aoFechar={() => setPedindo(false)}>
          <textarea
            className="campo"
            aria-label="O que você quer mudar?"
            rows={3}
            maxLength={LIMITE_DO_PEDIDO}
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
          />
          {!texto && (
            <ul className="exemplos" aria-label="Exemplos">
              {AJUSTES.map((exemplo) => (
                <li key={exemplo}>
                  <button type="button" onClick={() => setTexto(exemplo)}>
                    {exemplo}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="botao claro"
            disabled={!texto.trim()}
            onClick={() => aoPedir(texto.trim())}
          >
            Copiar pedido
          </button>
          <p className="nota">Cole na mesma conversa ou em uma nova. O plano atual vai junto.</p>
        </Folha>
      )}
    </div>
  )
}
