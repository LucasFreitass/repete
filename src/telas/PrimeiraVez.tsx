import { useState } from 'react'
import { LigarBackup } from '../componentes/Backup'
import { BarraSemana } from '../componentes/BarraSemana'
import { Importar } from '../componentes/Importar'
import { protegerDados } from '../dados/arquivo'
import { comecarComExemplo } from '../dados/banco'
import { treinosDeExemplo } from '../dados/exemplo'
import { temNuvem } from '../dados/nuvem'
import { treinosFixos } from '../dominio/semana'

const TREINOS = treinosFixos(treinosDeExemplo())
const TODOS = new Set(TREINOS.map((treino) => treino.id))

export function PrimeiraVez() {
  const [abrindo, setAbrindo] = useState(false)
  const [ligando, setLigando] = useState(false)

  async function comecar() {
    setAbrindo(true)
    await comecarComExemplo()
    await protegerDados()
  }

  return (
    <main className="rolagem">
      <div className="tela primeira-vez cor-vermelha">
        <BarraSemana treinos={TREINOS} feitos={TODOS} hoje={0} />
        <h1 className="titulo">Repete</h1>
        <p className="chamada">
          Seu último treino já vem preenchido. Se repetiu a carga, é só concluir a série.
        </p>
        <p className="suave">
          Tudo fica salvo neste aparelho e funciona sem internet. Você pode mudar os treinos quando
          quiser.
        </p>
        <div className="acao">
          <button type="button" className="botao dia" onClick={comecar} disabled={abrindo}>
            Começar com o treino pronto
          </button>
          <Importar className="botao secundario">Importar meu arquivo</Importar>
          <div className="links">
            {temNuvem && (
              <button type="button" className="texto-botao" onClick={() => setLigando(true)}>
                Trazer do backup
              </button>
            )}
            <a href="/?demo" className="texto-botao">
              Ver um exemplo
            </a>
          </div>
        </div>
      </div>
      {ligando && <LigarBackup locais={null} aoFechar={() => setLigando(false)} />}
    </main>
  )
}
