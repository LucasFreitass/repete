import { useState } from 'react'
import { useLocation } from 'wouter'
import { LigarBackup } from '../componentes/Backup'
import { BarraSemana } from '../componentes/BarraSemana'
import { Chave } from '../componentes/Chave'
import { Importar } from '../componentes/Importar'
import { MiniBarra } from '../componentes/MiniBarra'
import { protegerDados } from '../dados/arquivo'
import { comecarCom } from '../dados/banco'
import { treinosABC, treinosDeExemplo } from '../dados/exemplo'
import { temNuvem } from '../dados/nuvem'
import { equipamentos, nomeEquipamento } from '../dominio/catalogo'
import { diasLongos, treinosFixos } from '../dominio/semana'
import type { Academia, Cor, Equipamento, Treino } from '../dominio/tipos'
import { resolverTreino } from '../dominio/trocas'

type Caminho = 'abc' | 'cinco' | 'ia' | 'zero'

const CAMINHOS: { id: Caminho; nome: string; texto: string; cores: Cor[] }[] = [
  {
    id: 'abc',
    nome: 'ABC, 3 dias',
    texto: 'Peito, ombros e tríceps. Costas e bíceps. Pernas.',
    cores: ['vermelha', 'azul', 'amarela'],
  },
  {
    id: 'cinco',
    nome: '5 dias',
    texto: 'De segunda a sexta, com treinos de 35 a 50 min.',
    cores: ['vermelha', 'azul', 'amarela', 'verde', 'branca'],
  },
  {
    id: 'ia',
    nome: 'Montar com IA',
    texto: 'Você conta o que quer, e a IA que você já usa monta o plano.',
    cores: ['vermelha', 'azul', 'amarela'],
  },
  { id: 'zero', nome: 'Do zero', texto: 'Você escolhe cada exercício.', cores: [] },
]

const APARELHOS: { nome: string; lista: Equipamento[] }[] = [
  { nome: 'Academia completa', lista: equipamentos },
  { nome: 'Só halteres e banco', lista: ['halteres', 'banco'] },
]

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Tira só o que não tem como fazer. As trocas continuam por conta da academia. */
function caberNaAcademia(treinos: Treino[], academia: Academia) {
  let trocados = 0
  let fora = 0
  const cabem = treinos.map((treino) => {
    const itens = resolverTreino(treino, academia, []).filter(({ motivo }) => {
      if (motivo === 'automatica') trocados++
      if (motivo === 'indisponivel') fora++
      return motivo !== 'indisponivel'
    })
    return { ...treino, itens: itens.map(({ item }) => item) }
  })
  return { treinos: cabem.filter(({ itens }) => itens.length > 0), trocados, fora }
}

export function PrimeiraVez() {
  const [, navegar] = useLocation()
  const [etapa, setEtapa] = useState<'caminho' | 'dias' | 'academia'>('caminho')
  const [caminho, setCaminho] = useState<Caminho>('abc')
  const [treinos, setTreinos] = useState<Treino[]>([])
  const [repetir, setRepetir] = useState(false)
  const [aparelhos, setAparelhos] = useState<Equipamento[]>(equipamentos)
  const [abrindo, setAbrindo] = useState(false)
  const [ligando, setLigando] = useState(false)
  const pronto = caminho === 'abc' || caminho === 'cinco'

  const academia: Academia = {
    id: 'principal',
    nome: 'Academia principal',
    equipamentos: aparelhos,
    jogos: [],
  }

  async function terminar(finais: Treino[]) {
    setAbrindo(true)
    navegar(caminho === 'ia' ? '/semana/montar' : caminho === 'zero' ? '/semana' : '/')
    await comecarCom([academia], finais)
    await protegerDados()
  }

  if (etapa === 'dias') {
    // O dia escolhido pode estar ocupado. Nesse caso, os dois trocam de lugar.
    const mudarDia = (treino: Treino, diaSemana: number) =>
      setTreinos(
        treinos.map((outro) => {
          if (outro.id === treino.id) return { ...outro, diaSemana }
          return outro.diaSemana === diaSemana ? { ...outro, diaSemana: treino.diaSemana } : outro
        }),
      )
    const fixos = treinosFixos(treinos)
    return (
      <main className="rolagem">
        <div className="tela primeira-vez cor-vermelha">
          <header className="topo">
            <button type="button" className="texto-botao" onClick={() => setEtapa('caminho')}>
              Voltar
            </button>
            <span>1 de 2</span>
          </header>
          <h1 className="titulo menor">Em que dias?</h1>
          <BarraSemana treinos={fixos} feitos={new Set(fixos.map(({ id }) => id))} hoje={0} />
          <ul className="escolher-dias">
            {fixos.map((treino) => (
              <li key={treino.id} className={`linha-treino cor-${treino.cor}`}>
                <span className="disco feito" aria-hidden="true" />
                <span>
                  {treino.nome}
                  <small>
                    {treino.itens.length} exercícios, {treino.minutos} min
                  </small>
                </span>
                {repetir ? (
                  <b>{diasLongos[(treino.diaSemana ?? 1) - 1]}</b>
                ) : (
                  <select
                    className="campo"
                    aria-label={`Dia de ${treino.nome}`}
                    value={treino.diaSemana ?? 1}
                    onChange={(evento) => mudarDia(treino, Number(evento.target.value))}
                  >
                    {diasLongos.map((dia, indice) => (
                      <option key={dia} value={indice + 1}>
                        {dia}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>
          {caminho === 'abc' && (
            <div className="grupo">
              <Chave
                ligada={repetir}
                aoMudar={(ligada) => {
                  setRepetir(ligada)
                  setTreinos(treinosABC(ligada))
                }}
              >
                Repetir na semana
                <small>Faz os três treinos duas vezes, de segunda a sábado</small>
              </Chave>
            </div>
          )}
          <div className="acao">
            <button type="button" className="botao dia" onClick={() => setEtapa('academia')}>
              Continuar
            </button>
          </div>
        </div>
      </main>
    )
  }

  if (etapa === 'academia') {
    const cabe = caberNaAcademia(treinos, academia)
    const aviso = [
      cabe.trocados > 0 &&
        `${contar(cabe.trocados, 'exercício vira', 'exercícios viram')} um parecido`,
      cabe.fora > 0 && `${contar(cabe.fora, 'fica', 'ficam')} de fora`,
    ].filter((parte) => parte !== false)
    return (
      <main className="rolagem">
        <div className="tela primeira-vez cor-vermelha">
          <header className="topo">
            <button
              type="button"
              className="texto-botao"
              onClick={() => setEtapa(pronto ? 'dias' : 'caminho')}
            >
              Voltar
            </button>
            {pronto && <span>2 de 2</span>}
          </header>
          <h1 className="titulo menor">O que tem na sua academia?</h1>
          <ul className="exemplos">
            {APARELHOS.map(({ nome, lista }) => (
              <li key={nome}>
                <button
                  type="button"
                  aria-pressed={
                    lista.length === aparelhos.length && lista.every((e) => aparelhos.includes(e))
                  }
                  onClick={() => setAparelhos(lista)}
                >
                  {nome}
                </button>
              </li>
            ))}
          </ul>
          <div className="grupo">
            {equipamentos.map((equipamento) => (
              <Chave
                key={equipamento}
                ligada={aparelhos.includes(equipamento)}
                aoMudar={(tem) =>
                  setAparelhos((atuais) =>
                    equipamentos.filter((e) => (e === equipamento ? tem : atuais.includes(e))),
                  )
                }
              >
                {nomeEquipamento[equipamento]}
              </Chave>
            ))}
          </div>
          <div className="acao">
            {pronto && aviso.length > 0 && (
              <p className="nota" role="status">
                Com esses aparelhos, {aviso.join(' e ')}.
              </p>
            )}
            <button
              type="button"
              className="botao dia"
              disabled={abrindo || (pronto && cabe.treinos.length === 0)}
              onClick={() => void terminar(cabe.treinos)}
            >
              {pronto ? 'Ver meus treinos' : 'Continuar'}
            </button>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="rolagem">
      <div className="tela primeira-vez cor-vermelha">
        <h1 className="titulo menor">Como você quer treinar?</h1>
        <p className="legenda">
          Tudo fica salvo neste aparelho e funciona sem internet. Dá para mudar depois.
        </p>
        <fieldset className="caminhos">
          <legend>Plano inicial</legend>
          {CAMINHOS.map(({ id, nome, texto, cores }) => (
            <label key={id}>
              <input
                type="radio"
                name="caminho"
                checked={caminho === id}
                onChange={() => setCaminho(id)}
              />
              <MiniBarra cores={cores} tracejada={id === 'ia'} />
              <span>
                <b>{nome}</b>
                <small>{texto}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="acao">
          <button
            type="button"
            className="botao dia"
            onClick={() => {
              setRepetir(false)
              setTreinos(
                caminho === 'abc' ? treinosABC() : caminho === 'cinco' ? treinosDeExemplo() : [],
              )
              setEtapa(pronto ? 'dias' : 'academia')
            }}
          >
            Continuar
          </button>
          <div className="links">
            {temNuvem && (
              <button type="button" className="texto-botao" onClick={() => setLigando(true)}>
                Trazer do backup
              </button>
            )}
            <Importar className="texto-botao">Importar</Importar>
            <a href="/?demo" className="texto-botao">
              Ver exemplo
            </a>
          </div>
        </div>
      </div>
      {ligando && <LigarBackup locais={null} aoFechar={() => setLigando(false)} />}
    </main>
  )
}
