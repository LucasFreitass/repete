import { type ReactNode, useRef, useState } from 'react'
import { protegerDados } from '../dados/arquivo'
import { type Backup, lerBackup, restaurarBackup } from '../dados/backup'
import { banco } from '../dados/banco'
import { Confirmar, Folha } from './Folha'

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Escolhe um arquivo e só pede confirmação se houver treinos a substituir. */
export function Importar({ className, children }: { className: string; children: ReactNode }) {
  const campo = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [espera, setEspera] = useState<{ backup: Backup; atuais: number } | null>(null)

  async function aplicar(backup: Backup) {
    setEspera(null)
    await restaurarBackup(backup)
    await protegerDados()
  }

  async function ler(arquivo: File) {
    try {
      const backup = lerBackup(await arquivo.text())
      const atuais = await banco.sessoes.count()
      if (atuais > 0 || (await banco.corpo.count()) > 0) setEspera({ backup, atuais })
      else await aplicar(backup)
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível ler o arquivo.')
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={() => campo.current?.click()}>
        {children}
      </button>
      <input
        ref={campo}
        type="file"
        hidden
        accept=".json,application/json"
        data-testid="importar"
        onChange={(evento) => {
          const arquivo = evento.target.files?.[0]
          evento.target.value = ''
          if (arquivo) void ler(arquivo)
        }}
      />
      {erro && (
        <Folha titulo="Não deu para importar" aoFechar={() => setErro(null)}>
          <p className="suave">{erro}</p>
        </Folha>
      )}
      {espera && (
        <Confirmar
          titulo="Substituir seus dados?"
          texto={`Este aparelho tem ${plural(espera.atuais, 'treino registrado', 'treinos registrados')}. O arquivo tem ${espera.backup.sessoes.length}. O que está no aparelho será trocado pelo que está no arquivo, inclusive peso e medidas, sem volta. As fotos ficam.`}
          acao="Substituir tudo"
          aoConfirmar={() => void aplicar(espera.backup)}
          aoFechar={() => setEspera(null)}
        />
      )}
    </>
  )
}
