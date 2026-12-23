import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { CamposSerie } from '../componentes/CamposSerie'
import { Demonstracao } from '../componentes/Demonstracao'
import { DetalheExercicio } from '../componentes/DetalheExercicio'
import { EditarSerie } from '../componentes/EditarSerie'
import { EscolherExercicio } from '../componentes/EscolherExercicio'
import { Confirmar, Folha } from '../componentes/Folha'
import { Video } from '../componentes/Video'
import { banco } from '../dados/banco'
import { escolherTroca } from '../dados/plano'
import {
  apagarSessao,
  concluirSerie,
  encerrarDescanso,
  finalizarSessao,
  irPara,
  sessaoAberta,
  trocarNaSessao,
  ultimasSeries,
} from '../dados/sessao'
import { buscarExercicio } from '../dominio/catalogo'
import {
  formatarAlvo,
  formatarNumero,
  formatarRelogio,
  formatarSerie,
  formatarSeries,
} from '../dominio/formato'
import { preencher, proximoItem, sugerirCarga } from '../dominio/progressao'
import type { Exercicio, ItemTreino, Serie, Sessao } from '../dominio/tipos'
import { disponivel } from '../dominio/trocas'
import { useAgora, useDados, useTelaAcesa } from '../ganchos'
import { avisarFimDoDescanso, prepararSom } from '../som'

/** Tempo em que um segundo toque é tratado como acidental. */
const TOQUE_DUPLO = 500

export function TreinoAtivo() {
  // Sessão e séries vêm juntas para a tela nunca mostrar uma sem a outra.
  const estado = useLiveQuery(async () => {
    const sessao = await sessaoAberta()
    if (!sessao) return null
    const series = await banco.series.where('sessaoId').equals(sessao.id).sortBy('ordem')
    return { sessao, series }
  })
  if (estado === undefined) return null
  if (estado === null) return <Redirect to="/" replace />
  return <EmAndamento {...estado} />
}

function Relogio({ inicio }: { inicio: number }) {
  const agora = useAgora(true)
  return <span className="relogio">{formatarRelogio((agora - inicio) / 1000)}</span>
}

interface PropsAcao {
  rotulo: string
  sessao: Sessao
  aoAgir: () => void
}

/** Botão principal. Durante o descanso vira o cronômetro, e tocar nele pula. */
function Acao({ rotulo, sessao, aoAgir }: PropsAcao) {
  const { id, descansoAte } = sessao
  const agora = useAgora(descansoAte !== null)
  const ultimoToque = useRef(0)
  const [sinal, setSinal] = useState(false)
  const falta = descansoAte === null ? 0 : descansoAte - agora

  useEffect(() => {
    if (descansoAte === null || falta > 0) return
    // Se o app ficou em segundo plano, o aviso já passou da hora.
    if (falta > -2000) {
      avisarFimDoDescanso()
      setSinal(true)
    }
    void encerrarDescanso(id)
  }, [descansoAte, falta, id])

  function tocar() {
    if (Date.now() - ultimoToque.current < TOQUE_DUPLO) return
    ultimoToque.current = Date.now()
    prepararSom()
    if (falta > 0) void encerrarDescanso(id)
    else aoAgir()
  }

  return (
    <>
      <button type="button" className={falta > 0 ? 'botao descanso' : 'botao dia'} onClick={tocar}>
        {falta > 0 ? (
          <>
            Descanso {formatarRelogio(Math.ceil(falta / 1000))}
            <small>Toque para pular</small>
          </>
        ) : (
          rotulo
        )}
      </button>
      {/* No silencioso o som não sai, então a tela também avisa. */}
      <div role="status">
        {sinal && (
          <button
            type="button"
            className="sinal"
            onClick={() => setSinal(false)}
            onAnimationEnd={() => setSinal(false)}
          >
            Descanso acabou
          </button>
        )}
      </div>
    </>
  )
}

interface PropsRegistro {
  sessao: Sessao
  item: ItemTreino
  exercicio: Exercicio
  series: Serie[]
  aoEditar: (serie: Serie) => void
  acaoFinal: { rotulo: string; agir: () => void }
}

function Registro({ sessao, item, exercicio, series, aoEditar, acaoFinal }: PropsRegistro) {
  const anteriores = useLiveQuery(
    () => ultimasSeries(exercicio.id, sessao.academiaId, sessao.id),
    [exercicio.id, sessao.academiaId, sessao.id],
  )
  const ordens = new Set(series.map((serie) => serie.ordem))
  let ordem = 0
  while (ordens.has(ordem)) ordem++
  const completo = ordem >= item.series

  if (!anteriores) return null
  const anterior = anteriores.find((serie) => serie.ordem === ordem) ?? anteriores.at(-1)

  const discos = exercicio.medida !== 'livre' && (
    <div className="discos">
      {Array.from({ length: item.series }, (_, indice) => {
        const feita = series.find((serie) => serie.ordem === indice)
        const numero = indice + 1
        return feita ? (
          <button
            key={indice}
            type="button"
            className="disco feito"
            aria-label={`Série ${numero}: ${formatarSerie(feita, exercicio)}. Editar`}
            onClick={() => aoEditar(feita)}
          />
        ) : (
          <span key={indice} className={indice === ordem ? 'disco atual' : 'disco'}>
            {numero}
          </span>
        )
      })}
      {!completo && (anterior || (ordem === 0 && exercicio.medida === 'carga')) && (
        <p>
          {anterior ? 'Última vez' : 'Primeira vez'}
          <br />
          {anterior ? formatarSerie(anterior, exercicio) : 'Ajuste a carga'}
        </p>
      )}
    </div>
  )

  if (completo) {
    return (
      <>
        <p className="completo">
          {exercicio.medida === 'livre' ? 'Feito.' : `Feito: ${formatarSeries(series, exercicio)}`}
        </p>
        {discos}
        <div className="acao">
          <Acao rotulo={acaoFinal.rotulo} sessao={sessao} aoAgir={acaoFinal.agir} />
        </div>
      </>
    )
  }
  return (
    <Painel
      key={ordem}
      sessao={sessao}
      item={item}
      exercicio={exercicio}
      ordem={ordem}
      anteriores={anteriores}
      series={series}
      discos={discos}
    />
  )
}

interface PropsPainel {
  sessao: Sessao
  item: ItemTreino
  exercicio: Exercicio
  ordem: number
  anteriores: Serie[]
  series: Serie[]
  discos: React.ReactNode
}

function Painel(props: PropsPainel) {
  const { sessao, item, exercicio, ordem, anteriores, series, discos } = props
  const [valores, setValores] = useState(() => preencher(ordem, anteriores, series, item))
  const sugestao = series.length === 0 ? sugerirCarga(anteriores, item, exercicio) : null
  const livre = exercicio.medida === 'livre'

  return (
    <>
      <CamposSerie
        exercicio={exercicio}
        porLado={item.porLado}
        valores={valores}
        aoMudar={setValores}
      />
      {sugestao && valores.carga === sugestao.de && (
        <div className="sugestao">
          <p>
            Você completou tudo com {formatarNumero(sugestao.de)} kg. Se estiver bem, suba para{' '}
            {formatarNumero(sugestao.para)} kg.
          </p>
          <button
            type="button"
            className="texto-botao"
            onClick={() => setValores({ carga: sugestao.para, reps: item.min })}
          >
            Usar {formatarNumero(sugestao.para)} kg
          </button>
        </div>
      )}
      {discos}
      <div className="acao">
        <Acao
          rotulo={livre ? 'Marcar como feito' : `Concluir série ${ordem + 1}`}
          sessao={sessao}
          aoAgir={() => void concluirSerie(sessao.id, item.id, valores)}
        />
      </div>
    </>
  )
}

type Aberta = 'lista' | 'video' | 'detalhe' | 'trocar' | 'descartar' | null

function EmAndamento({ sessao, series }: { sessao: Sessao; series: Serie[] }) {
  useTelaAcesa()
  const { academias, academia: academiaAtual, ajustes, treinos } = useDados()
  const [, navegar] = useLocation()
  const [aberta, setAberta] = useState<Aberta>(null)
  const [editando, setEditando] = useState<Serie | null>(null)
  const [troca, setTroca] = useState<{ exercicio: Exercicio; guardar: boolean } | null>(null)

  const academia = academias.find((a) => a.id === sessao.academiaId) ?? academiaAtual
  const contagem = new Map<string, number>()
  for (const { itemId } of series) contagem.set(itemId, (contagem.get(itemId) ?? 0) + 1)

  function finalizar() {
    // Sai antes de encerrar, porque esta tela só existe com um treino aberto.
    navegar(series.length > 0 ? `/fim/${sessao.id}` : '/', { replace: true })
    void finalizarSessao(sessao.id)
  }

  async function descartar() {
    navegar('/', { replace: true })
    await apagarSessao(sessao.id)
  }

  const item = sessao.itens[sessao.atual]
  if (!item) return <Redirect to="/" replace />

  const exercicio = buscarExercicio(item.exercicioId)
  const doItem = series.filter((serie) => serie.itemId === item.id)
  const doPlano = treinos
    .find((treino) => treino.id === sessao.treinoId)
    ?.itens.find((planejado) => planejado.id === item.id)
  const proximo = proximoItem(sessao.itens, contagem, sessao.atual)
  const apoio =
    ajustes.cuidarLombar && exercicio.lombar && doItem.length === 0
      ? buscarExercicio(exercicio.lombar.comApoio)
      : null

  async function trocar(escolha: { exercicio: Exercicio; guardar: boolean }) {
    setTroca(null)
    if (!item || escolha.exercicio.id === item.exercicioId) return
    await trocarNaSessao(sessao.id, item.id, escolha.exercicio.id)
    if (escolha.guardar && doPlano) await escolherTroca(academia, doPlano, escolha.exercicio.id)
  }

  return (
    <div className={`tela treino cor-${sessao.cor}`}>
      <header className="topo">
        <button type="button" className="texto-botao" onClick={() => navegar('/')}>
          Sair
        </button>
        <button type="button" className="academia" onClick={() => setAberta('lista')}>
          {sessao.atual + 1} de {sessao.itens.length}
          <svg viewBox="0 0 12 8" aria-hidden="true">
            <path d="M1 1.5l5 5 5-5" />
          </svg>
        </button>
        <Relogio inicio={sessao.inicio} />
      </header>

      <div className="palco">
        <Demonstracao key={exercicio.id} exercicio={exercicio} />
        <button type="button" className="ver-video" onClick={() => setAberta('video')}>
          Ver vídeo
        </button>
      </div>
      <h1 className="nome-exercicio">{exercicio.nome}</h1>
      <div className="linha-exercicio">
        <span>{formatarAlvo(item, exercicio)}</span>
        <button type="button" className="texto-botao" onClick={() => setAberta('detalhe')}>
          Como fazer
        </button>
        <button type="button" className="texto-botao" onClick={() => setAberta('trocar')}>
          Trocar
        </button>
      </div>
      {exercicio.notaImagem && <p className="nota">{exercicio.notaImagem}</p>}
      {apoio && (
        <div className="aviso">
          <p>{exercicio.lombar?.aviso}</p>
          {disponivel(apoio, academia) && (
            <button
              type="button"
              className="texto-botao"
              onClick={() => void trocar({ exercicio: apoio, guardar: false })}
            >
              Fazer {apoio.nome.toLowerCase()}
            </button>
          )}
        </div>
      )}

      <Registro
        key={`${item.id}:${exercicio.id}`}
        sessao={sessao}
        item={item}
        exercicio={exercicio}
        series={doItem}
        aoEditar={setEditando}
        acaoFinal={
          proximo === null
            ? { rotulo: 'Finalizar treino', agir: finalizar }
            : {
                rotulo: 'Próximo exercício',
                agir: () => void irPara(sessao.id, proximo),
              }
        }
      />

      {aberta === 'video' && <Video exercicio={exercicio} aoFechar={() => setAberta(null)} />}
      {aberta === 'detalhe' && (
        <DetalheExercicio exercicio={exercicio} aoFechar={() => setAberta(null)} />
      )}
      {aberta === 'trocar' && (
        <EscolherExercicio
          titulo="Trocar exercício"
          academia={academia}
          atual={exercicio}
          original={doPlano && buscarExercicio(doPlano.exercicioId)}
          guardar={doPlano && `Usar sempre em ${academia.nome}`}
          aoEscolher={(escolhido, guardar) => {
            setAberta(null)
            const escolha = { exercicio: escolhido, guardar }
            if (doItem.length > 0) setTroca(escolha)
            else void trocar(escolha)
          }}
          aoFechar={() => setAberta(null)}
        />
      )}
      {troca && (
        <Confirmar
          titulo="Trocar no meio do exercício?"
          texto={`As séries já feitas de ${exercicio.nome.toLowerCase()} serão apagadas deste treino.`}
          acao="Trocar e apagar"
          aoConfirmar={() => void trocar(troca)}
          aoFechar={() => setTroca(null)}
        />
      )}
      {editando && (
        <EditarSerie
          serie={editando}
          exercicio={exercicio}
          porLado={item.porLado}
          aoFechar={() => setEditando(null)}
        />
      )}
      {aberta === 'lista' && (
        <Folha titulo={sessao.nome} aoFechar={() => setAberta(null)}>
          <ul className="lista">
            {sessao.itens.map((outro, indice) => {
              const feitas = contagem.get(outro.id) ?? 0
              return (
                <li key={outro.id}>
                  <button
                    type="button"
                    aria-current={indice === sessao.atual ? 'step' : undefined}
                    onClick={async () => {
                      setAberta(null)
                      await irPara(sessao.id, indice)
                    }}
                  >
                    <span>{buscarExercicio(outro.exercicioId).nome}</span>
                    <b>{feitas >= outro.series ? 'Feito' : `${feitas} de ${outro.series}`}</b>
                  </button>
                </li>
              )
            })}
          </ul>
          {series.length > 0 && (
            <button type="button" className="botao claro" onClick={finalizar}>
              Finalizar agora
            </button>
          )}
          <button
            type="button"
            className="texto-botao perigo"
            onClick={() => (series.length > 0 ? setAberta('descartar') : void descartar())}
          >
            Descartar treino
          </button>
        </Folha>
      )}
      {aberta === 'descartar' && (
        <Confirmar
          titulo="Descartar treino?"
          texto="As séries registradas hoje neste treino serão apagadas, sem volta."
          acao="Descartar"
          aoConfirmar={() => void descartar()}
          aoFechar={() => setAberta(null)}
        />
      )}
    </div>
  )
}
