import { Link, useLocation } from 'wouter'
import { SituacaoDoBackup } from '../componentes/Backup'
import { Chave } from '../componentes/Chave'
import { Importar } from '../componentes/Importar'
import { exportarArquivo } from '../dados/arquivo'
import { emDemonstracao } from '../dados/modo'
import { temNuvem } from '../dados/nuvem'
import { criarAcademia, mudarAjustes } from '../dados/plano'
import { formatarData } from '../dominio/formato'
import { dataLocal } from '../dominio/semana'
import { useDados } from '../ganchos'

export function AjustesTela() {
  const { academias, academia, ajustes, sessoes, ligacao } = useDados()
  const [, navegar] = useLocation()
  const { ultimaExportacao, orientacoes, cuidarLombar } = ajustes

  return (
    <div className="tela">
      <h1 className="titulo">Ajustes</h1>

      <h2 className="secao">Academias</h2>
      <ul className="lista">
        {academias.map((opcao) => (
          <li key={opcao.id}>
            <Link href={`/ajustes/academia/${opcao.id}`}>
              <span>{opcao.nome}</span>
              <b>{opcao.id === academia.id ? 'Atual' : ''}</b>
            </Link>
          </li>
        ))}
        <li>
          <Link href="/ajustes/trocas">
            <span>Trocas em {academia.nome}</span>
          </Link>
        </li>
      </ul>
      <button
        type="button"
        className="texto-botao"
        onClick={async () => navegar(`/ajustes/academia/${await criarAcademia(academia)}`)}
      >
        Nova academia
      </button>

      <h2 className="secao">Cuidados</h2>
      <div className="grupo">
        <Chave
          ligada={cuidarLombar}
          aoMudar={(ligada) => void mudarAjustes({ cuidarLombar: ligada })}
        >
          Cuidar da lombar
          <small>Avisa quando o exercício força a região e oferece uma versão com apoio</small>
        </Chave>
      </div>

      {orientacoes.length > 0 && (
        <>
          <h2 className="secao">Orientações</h2>
          {orientacoes.map(({ titulo, texto }) => (
            <details key={titulo} className="orientacao">
              <summary>{titulo}</summary>
              <p>{texto}</p>
            </details>
          ))}
        </>
      )}

      {temNuvem && (
        <>
          <h2 className="secao">Backup</h2>
          <SituacaoDoBackup
            ligacao={ligacao}
            treinos={sessoes.filter((sessao) => sessao.fim !== null).length}
          />
        </>
      )}

      {emDemonstracao ? (
        <>
          <h2 className="secao">Seus dados</h2>
          <p className="suave">
            Os treinos e as medidas daqui são inventados. Pode mexer à vontade, porque amanhã tudo
            volta ao começo. Para guardar os seus treinos, use o app.
          </p>
        </>
      ) : (
        <>
          <h2 className="secao">{temNuvem ? 'Cópia em arquivo' : 'Seus dados'}</h2>
          <p className="suave">
            {ligacao
              ? 'As fotos de progresso não entram na cópia.'
              : 'Tudo fica só neste aparelho.'}{' '}
            {ultimaExportacao
              ? `Última cópia: ${formatarData(dataLocal(new Date(ultimaExportacao)))}.`
              : 'Exporte uma cópia de vez em quando para não perder o histórico.'}
          </p>
          <div className="lado-a-lado">
            <button
              type="button"
              className="botao secundario"
              onClick={() => void exportarArquivo()}
            >
              Exportar
            </button>
            <Importar className="botao secundario">Importar</Importar>
          </div>
        </>
      )}

      <h2 className="secao">Sobre</h2>
      <p className="suave">
        Ilustrações:{' '}
        <a href="https://repdb.co" target="_blank" rel="noreferrer">
          Exercise data by RepDB (repdb.co)
        </a>
        . Os vídeos são do YouTube e pertencem aos seus canais.
      </p>
      <p className="suave">
        O Repete organiza seu treino, mas não substitui um profissional. Se sentir dor, pare e
        procure orientação.
      </p>
    </div>
  )
}
