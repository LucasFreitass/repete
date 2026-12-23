import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'wouter'
import { Folha } from '../componentes/Folha'
import { banco } from '../dados/banco'
import { apagarFoto, compartilharFoto, guardarFoto, mudarDataDaFoto } from '../dados/corpo'
import { formatarData } from '../dominio/formato'
import { dataLocal } from '../dominio/semana'
import type { Foto, Pose } from '../dominio/tipos'

const POSES: { id: Pose; nome: string }[] = [
  { id: 'frente', nome: 'Frente' },
  { id: 'lado', nome: 'Lado' },
  { id: 'costas', nome: 'Costas' },
]

function Imagem({ foto }: { foto: Foto }) {
  const [endereco, setEndereco] = useState<string>()
  useEffect(() => {
    const novo = URL.createObjectURL(new Blob([foto.imagem], { type: 'image/jpeg' }))
    setEndereco(novo)
    return () => URL.revokeObjectURL(novo)
  }, [foto.imagem])
  return <img src={endereco} alt={`Foto de ${formatarData(foto.data)}`} />
}

function FotoAberta({ foto, aoFechar }: { foto: Foto; aoFechar: () => void }) {
  const [apagando, setApagando] = useState(false)
  return (
    <Folha titulo={formatarData(foto.data)} aoFechar={aoFechar}>
      <div className="foto-aberta">
        <Imagem foto={foto} />
      </div>
      <label className="rotulo">
        Dia da foto
        <input
          type="date"
          className="campo"
          value={foto.data}
          max={dataLocal()}
          onChange={(evento) =>
            evento.target.value && void mudarDataDaFoto(foto.id, evento.target.value)
          }
        />
      </label>
      {'share' in navigator && (
        <button type="button" className="botao secundario" onClick={() => compartilharFoto(foto)}>
          Salvar uma cópia fora do app
        </button>
      )}
      {apagando ? (
        <button
          type="button"
          className="botao perigo"
          onClick={async () => {
            aoFechar()
            await apagarFoto(foto.id)
          }}
        >
          Apagar sem volta
        </button>
      ) : (
        <button type="button" className="texto-botao perigo" onClick={() => setApagando(true)}>
          Apagar foto
        </button>
      )}
    </Folha>
  )
}

function Comparar({ fotos }: { fotos: Foto[] }) {
  const primeira = fotos[0]
  const ultima = fotos.at(-1)
  const [antes, setAntes] = useState(primeira?.id)
  const [depois, setDepois] = useState(ultima?.id)
  const lados = [
    { nome: 'Antes', foto: fotos.find((f) => f.id === antes) ?? primeira, mudar: setAntes },
    { nome: 'Depois', foto: fotos.find((f) => f.id === depois) ?? ultima, mudar: setDepois },
  ]
  return (
    <div className="comparar">
      {lados.map(
        ({ nome, foto, mudar }) =>
          foto && (
            <div key={nome}>
              <Imagem foto={foto} />
              <select
                className="campo"
                aria-label={nome}
                value={foto.id}
                onChange={(evento) => mudar(evento.target.value)}
              >
                {fotos.map((opcao) => (
                  <option key={opcao.id} value={opcao.id}>
                    {formatarData(opcao.data)}
                  </option>
                ))}
              </select>
            </div>
          ),
      )}
    </div>
  )
}

export function Fotos() {
  const campo = useRef<HTMLInputElement>(null)
  const [pose, setPose] = useState<Pose>('frente')
  const [aberta, setAberta] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const todas = useLiveQuery(() => banco.fotos.orderBy('data').toArray())
  if (!todas) return null
  const fotos = todas.filter((foto) => foto.pose === pose)
  const fotoAberta = todas.find((foto) => foto.id === aberta)

  async function adicionar(arquivo: File) {
    setGuardando(true)
    setFalhou(false)
    try {
      await guardarFoto(arquivo, dataLocal(), pose)
    } catch {
      setFalhou(true)
    }
    setGuardando(false)
  }

  return (
    <div className="tela">
      <header className="topo">
        <Link href="/evolucao" className="texto-botao">
          Voltar
        </Link>
      </header>
      <h1 className="titulo">Fotos</h1>
      <p className="legenda">
        Ficam só neste aparelho e não entram no backup. Se quiser garantir, salve uma cópia fora do
        app.
      </p>
      <fieldset className="abas-internas">
        <legend>Posição</legend>
        {POSES.map(({ id, nome }) => (
          <label key={id}>
            <input type="radio" name="pose" checked={id === pose} onChange={() => setPose(id)} />
            {nome}
          </label>
        ))}
      </fieldset>
      {fotos.length >= 2 && <Comparar key={pose} fotos={fotos} />}
      {fotos.length > 0 && (
        <ul className="fotos">
          {fotos.toReversed().map((foto) => (
            <li key={foto.id}>
              <button type="button" onClick={() => setAberta(foto.id)}>
                <Imagem foto={foto} />
                <small>{formatarData(foto.data)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {fotos.length < 2 && (
        <p className="nota">
          {fotos.length === 0
            ? 'Use o mesmo lugar, a mesma luz e a mesma distância em todas as fotos.'
            : 'Com a segunda foto nesta posição, você compara as duas lado a lado.'}
        </p>
      )}
      {falhou && (
        <p className="aviso" role="alert">
          Não foi possível ler esta foto. Tente outra.
        </p>
      )}
      <button
        type="button"
        className="botao secundario"
        disabled={guardando}
        onClick={() => campo.current?.click()}
      >
        {guardando ? 'Guardando' : 'Adicionar foto'}
      </button>
      <input
        ref={campo}
        type="file"
        accept="image/*"
        hidden
        data-testid="foto"
        onChange={(evento) => {
          const arquivo = evento.target.files?.[0]
          evento.target.value = ''
          if (arquivo) void adicionar(arquivo)
        }}
      />
      {fotoAberta && <FotoAberta foto={fotoAberta} aoFechar={() => setAberta(null)} />}
    </div>
  )
}
