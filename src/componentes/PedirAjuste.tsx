import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { iaConhecida, iaLigada, pedirAjuste } from '../dados/assistente'
import { novoId } from '../dados/banco'
import { temNuvem } from '../dados/nuvem'
import { salvarTreino } from '../dados/plano'
import { iniciarCom } from '../dados/sessao'
import {
  aplicarProposta,
  compararItens,
  estimarMinutos,
  itensAtuais,
  LIMITE_DO_TEXTO,
  type Mudanca,
  type Proposta,
  treinoAjustado,
} from '../dominio/ajuste'
import { nomeEquipamento } from '../dominio/catalogo'
import type { Treino } from '../dominio/tipos'
import type { ItemResolvido } from '../dominio/trocas'
import { useDados } from '../ganchos'
import { prepararSom } from '../som'
import { Folha } from './Folha'

const EXEMPLOS = ['Só tenho halteres hoje', 'Tenho só 30 minutos', 'Estou sem energia, quero leve']

const rotulo: Record<Mudanca['tipo'], string | null> = {
  entra: 'Entra',
  sai: 'Sai',
  muda: null,
  igual: null,
}

function AntesEDepois({ mudancas }: { mudancas: Mudanca[] }) {
  const { academia } = useDados()
  return (
    <ul className="lista parada proposta">
      {mudancas.map(({ exercicio, tipo, alvo, antes }) => {
        const falta = exercicio.equipamentos.filter((e) => !academia.equipamentos.includes(e))
        const notas = [
          rotulo[tipo],
          ...antes,
          tipo !== 'sai' &&
            falta.length > 0 &&
            `${academia.nome} não tem ${falta.map((e) => nomeEquipamento[e].toLowerCase()).join(' e ')}`,
        ].filter((nota) => nota)
        return (
          <li key={exercicio.id} className={tipo}>
            <span>
              {exercicio.nome}
              {notas.length > 0 && <small>{notas.join(', ')}</small>}
            </span>
            <b>{alvo}</b>
          </li>
        )
      })}
    </ul>
  )
}

interface Props {
  treino: Treino
  itens: ItemResolvido[]
  aoFechar: () => void
}

/** Pedido em texto, com a proposta ao lado do treino atual. Nada muda sozinho. */
function PedirAjuste({ treino, itens, aoFechar }: Props) {
  const { academia, ajustes } = useDados()
  const [, navegar] = useLocation()
  const [texto, setTexto] = useState('')
  const [pedindo, setPedindo] = useState(false)
  const [falha, setFalha] = useState<string | null>(null)
  const [proposta, setProposta] = useState<Proposta | null>(null)
  const cancelar = useRef<AbortController>(null)

  useEffect(() => () => cancelar.current?.abort(), [])

  async function pedir(evento: FormEvent) {
    evento.preventDefault()
    const controle = new AbortController()
    cancelar.current = controle
    setPedindo(true)
    setFalha(null)
    try {
      const recebida = await pedirAjuste(
        {
          id: novoId(),
          texto: texto.trim(),
          treino: { nome: treino.nome, itens: itensAtuais(itens) },
          academia: { nome: academia.nome, equipamentos: academia.equipamentos },
          cuidarLombar: ajustes.cuidarLombar,
          orientacoes: ajustes.orientacoes,
        },
        controle.signal,
      )
      setProposta(recebida)
    } catch (erro) {
      if (controle.signal.aborted) return
      setFalha(erro instanceof Error ? erro.message : 'A IA não respondeu. Tente de novo.')
    }
    setPedindo(false)
  }

  if (proposta) {
    const atuais = itensAtuais(itens)
    const mudancas = compararItens(atuais, proposta.itens)
    const mudou =
      proposta.itens.length > 0 &&
      (mudancas.some(({ tipo }) => tipo !== 'igual') ||
        proposta.itens.some((item, i) => item.exercicioId !== atuais[i]?.exercicioId))
    const aplicar = (destino: 'hoje' | 'plano') =>
      aplicarProposta(itens, proposta.itens, destino, novoId)
    return (
      <Folha titulo={mudou ? 'Proposta de ajuste' : 'Sem mudanças'} aoFechar={aoFechar}>
        <p>{proposta.resumo}</p>
        {mudou && (
          <>
            <p className="suave">Leva cerca de {estimarMinutos(proposta.itens)} min.</p>
            <AntesEDepois mudancas={mudancas} />
            <button
              type="button"
              className="botao claro"
              onClick={async () => {
                prepararSom()
                await iniciarCom(aplicar('hoje'), treino, academia)
                navegar('/treino')
              }}
            >
              Treinar assim só hoje
            </button>
            <button
              type="button"
              className="botao secundario"
              onClick={async () => {
                aoFechar()
                await salvarTreino(treinoAjustado(treino, aplicar('plano')))
              }}
            >
              Guardar no plano
            </button>
          </>
        )}
        <button type="button" className="texto-botao" onClick={() => setProposta(null)}>
          Pedir de outro jeito
        </button>
      </Folha>
    )
  }

  return (
    <Folha titulo={`Ajustar ${treino.nome.toLowerCase()}`} aoFechar={aoFechar}>
      <form onSubmit={(evento) => void pedir(evento)}>
        <label className="rotulo">
          O que mudou?
          <textarea
            className="campo"
            rows={3}
            required
            maxLength={LIMITE_DO_TEXTO}
            readOnly={pedindo}
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
          />
        </label>
        {!pedindo && !texto && (
          <ul className="exemplos" aria-label="Exemplos">
            {EXEMPLOS.map((exemplo) => (
              <li key={exemplo}>
                <button type="button" onClick={() => setTexto(exemplo)}>
                  {exemplo}
                </button>
              </li>
            ))}
          </ul>
        )}
        {falha && (
          <p className="aviso" role="alert">
            {falha}
          </p>
        )}
        <button type="submit" className="botao claro" disabled={pedindo || !texto.trim()}>
          {pedindo ? 'Montando a proposta' : 'Ver proposta'}
        </button>
        <p className="nota" aria-live="polite">
          {pedindo
            ? 'Pode levar um minuto. Seu treino só muda se você aceitar.'
            : 'O pedido, este treino e os seus Cuidados e Orientações vão para a IA. Peso, medidas, fotos e cargas não vão.'}
        </p>
      </form>
    </Folha>
  )
}

/** Só aparece com a IA ligada e para quem tem conta, porque cada pedido é pago. */
export function BotaoDeAjuste({ treino, itens }: Omit<Props, 'aoFechar'>) {
  const { aberta, ligacao } = useDados()
  const [pedindo, setPedindo] = useState(false)
  const [ligada, setLigada] = useState(iaConhecida)
  const temConta = temNuvem && ligacao !== undefined && !ligacao.pausada

  useEffect(() => {
    if (temConta) void iaLigada().then(setLigada)
  }, [temConta])

  if (!temConta || !ligada || aberta || itens.length === 0) return null
  return (
    <>
      <button type="button" className="texto-botao" onClick={() => setPedindo(true)}>
        Pedir um ajuste
      </button>
      {pedindo && <PedirAjuste treino={treino} itens={itens} aoFechar={() => setPedindo(false)} />}
    </>
  )
}
