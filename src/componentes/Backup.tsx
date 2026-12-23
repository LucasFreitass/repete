import { useState, useSyncExternalStore } from 'react'
import { protegerDados } from '../dados/arquivo'
import type { Ligacao } from '../dados/banco'
import { enviarAgora, lerEnvio, ouvirEnvio } from '../dados/envio'
import { entrar, nuvem, sair } from '../dados/nuvem'
import {
  desligarBackup,
  ligarComEsteAparelho,
  ligarRestaurando,
  type Situacao,
} from '../dados/sincronizar'
import { formatarData } from '../dominio/formato'
import { dataLocal } from '../dominio/semana'
import { Confirmar, Folha } from './Folha'

const quantos = (n: number) => `${n} ${n === 1 ? 'treino' : 'treinos'}`

function quando(instante: number): string {
  const data = new Date(instante)
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const dia = dataLocal(data)
  return dia === dataLocal() ? `hoje às ${hora}` : `${formatarData(dia)} às ${hora}`
}

interface PropsLigar {
  /** Treinos neste aparelho, ou nulo quando ele ainda não foi configurado. */
  locais: number | null
  aoFechar: () => void
}

/**
 * Entra na conta e decide de onde partem os dados. Se só um dos lados tem
 * treinos, não há o que perguntar.
 */
export function LigarBackup({ locais, aoFechar }: PropsLigar) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [falha, setFalha] = useState<string | null>(null)
  const [conflito, setConflito] = useState<Situacao | null>(null)
  const [substituindo, setSubstituindo] = useState(false)

  async function tentar(acao: () => Promise<boolean>) {
    setOcupado(true)
    setFalha(null)
    try {
      if (await acao()) {
        await protegerDados()
        aoFechar()
        return
      }
    } catch (erro) {
      setFalha(erro instanceof Error ? erro.message : 'O backup falhou. Tente de novo.')
    }
    setOcupado(false)
  }

  const continuar = () =>
    tentar(async () => {
      await entrar(email.trim(), senha)
      const situacao = await nuvem.situacao()
      if (situacao.registros === 0) {
        if (locais === null) {
          throw new Error('Ainda não há nada guardado nesta conta.')
        }
        await ligarComEsteAparelho(nuvem)
        return true
      }
      if (locais === null) {
        await ligarRestaurando(nuvem)
        return true
      }
      setConflito(situacao)
      return false
    })

  const restaurar = () =>
    tentar(async () => {
      await ligarRestaurando(nuvem)
      return true
    })

  const manter = () =>
    tentar(async () => {
      await ligarComEsteAparelho(nuvem)
      return true
    })

  const aviso = falha && (
    <p className="aviso" role="alert">
      {falha}
    </p>
  )

  if (conflito) {
    const { treinos, ultimoTreino } = conflito
    return (
      <Folha titulo="Qual histórico usar?" aoFechar={aoFechar}>
        <ul className="lista parada">
          <li>
            <span>
              No backup
              {ultimoTreino && <small>Último em {formatarData(ultimoTreino)}</small>}
            </span>
            <b>{quantos(treinos)}</b>
          </li>
          <li>
            <span>Neste aparelho</span>
            <b>{quantos(locais ?? 0)}</b>
          </li>
        </ul>
        {aviso}
        <button type="button" className="botao claro" disabled={ocupado} onClick={restaurar}>
          Trazer o do backup
        </button>
        <p className="nota">Troca os treinos deste aparelho pelos do backup. As fotos ficam.</p>
        {substituindo ? (
          <>
            <button type="button" className="botao perigo" disabled={ocupado} onClick={manter}>
              Apagar o backup e enviar
            </button>
            <p className="nota">O que está no backup hoje será apagado, sem volta.</p>
          </>
        ) : (
          <button type="button" className="texto-botao" onClick={() => setSubstituindo(true)}>
            Manter o deste aparelho
          </button>
        )}
      </Folha>
    )
  }

  return (
    <Folha titulo={locais === null ? 'Trazer do backup' : 'Ligar o backup'} aoFechar={aoFechar}>
      <p className="suave">
        O acesso é só para contas convidadas. Sem conta, use Exportar para guardar uma cópia.
      </p>
      <form
        onSubmit={(evento) => {
          evento.preventDefault()
          void continuar()
        }}
      >
        <label className="rotulo">
          E-mail
          <input
            type="email"
            className="campo"
            autoComplete="username"
            autoCapitalize="none"
            required
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
          />
        </label>
        <label className="rotulo">
          Senha
          <input
            type="password"
            className="campo"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(evento) => setSenha(evento.target.value)}
          />
        </label>
        {aviso}
        <button type="submit" className="botao claro" disabled={ocupado}>
          {ocupado ? 'Entrando' : 'Entrar'}
        </button>
      </form>
    </Folha>
  )
}

/** Mostra se o backup está em dia e o que fazer quando não está. */
export function SituacaoDoBackup({
  ligacao,
  treinos,
}: {
  ligacao: Ligacao | undefined
  treinos: number
}) {
  const { enviando, falha } = useSyncExternalStore(ouvirEnvio, lerEnvio)
  const [ligando, setLigando] = useState(false)
  const [desligando, setDesligando] = useState(false)
  const precisaEntrar = !ligacao || ligacao.pausada || falha?.tipo === 'conta'

  let texto = 'Guarda seus treinos na nuvem sozinho, para não perder nada se o celular sumir.'
  if (ligacao?.pausada) texto = 'Outro aparelho assumiu o backup, então este parou de enviar.'
  else if (ligacao && falha) texto = falha.message
  else if (ligacao && enviando) texto = 'Enviando.'
  else if (ligacao?.ultimoEnvio) texto = `Em dia. Último envio ${quando(ligacao.ultimoEnvio)}.`
  else if (ligacao) texto = 'Ligado. O primeiro envio ainda não terminou.'

  return (
    <>
      <p className="suave" aria-live="polite">
        {texto}
      </p>
      {ligacao && !ligacao.pausada && falha && ligacao.ultimoEnvio && (
        <p className="nota">Último envio {quando(ligacao.ultimoEnvio)}.</p>
      )}
      {precisaEntrar ? (
        <button type="button" className="botao secundario" onClick={() => setLigando(true)}>
          {!ligacao ? 'Ligar backup' : ligacao.pausada ? 'Usar neste aparelho' : 'Entrar de novo'}
        </button>
      ) : (
        falha && (
          <button type="button" className="botao secundario" onClick={() => void enviarAgora()}>
            Tentar agora
          </button>
        )
      )}
      {ligacao && (
        <button type="button" className="texto-botao" onClick={() => setDesligando(true)}>
          Desligar backup
        </button>
      )}
      {ligando && <LigarBackup locais={treinos} aoFechar={() => setLigando(false)} />}
      {desligando && (
        <Confirmar
          titulo="Desligar o backup?"
          texto="Os treinos novos ficarão só neste aparelho. O que já foi enviado continua guardado na nuvem."
          acao="Desligar"
          aoConfirmar={async () => {
            setDesligando(false)
            await desligarBackup()
            await sair()
          }}
          aoFechar={() => setDesligando(false)}
        />
      )}
    </>
  )
}
