import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Redirect } from 'wouter'
import { BarraSemana } from '../componentes/BarraSemana'
import { banco } from '../dados/banco'
import { ultimasSeries } from '../dados/sessao'
import { buscarExercicio } from '../dominio/catalogo'
import { formatarNumero } from '../dominio/formato'
import { volume } from '../dominio/progressao'
import { diaDaSemana, feitosNaSemana, treinosFixos } from '../dominio/semana'
import type { Sessao } from '../dominio/tipos'
import { useDados, useHoje } from '../ganchos'

const maiorCarga = (series: { carga: number }[]) => Math.max(0, ...series.map((s) => s.carga))

async function resumir(sessao: Sessao) {
  const series = await banco.series.where('sessaoId').equals(sessao.id).toArray()
  const subiram: { nome: string; de: number; para: number }[] = []
  for (const item of sessao.itens) {
    const exercicio = buscarExercicio(item.exercicioId)
    if (exercicio.medida !== 'carga') continue
    const antes = maiorCarga(await ultimasSeries(exercicio.id, sessao.academiaId, sessao.id))
    const agora = maiorCarga(series.filter((serie) => serie.itemId === item.id))
    if (antes > 0 && agora > antes) subiram.push({ nome: exercicio.nome, de: antes, para: agora })
  }
  return { series, subiram }
}

export function Fim({ id }: { id: string }) {
  const { sessoes, treinos } = useDados()
  const hoje = useHoje()
  const sessao = sessoes.find((s) => s.id === id)
  const resumo = useLiveQuery(async () => (sessao ? resumir(sessao) : null), [sessao?.id])

  if (!sessao) return <Redirect to="/" replace />
  if (!resumo || sessao.fim === null) return null

  const minutos = Math.max(1, Math.round((sessao.fim - sessao.inicio) / 60_000))
  const total = volume(resumo.series, sessao.itens)
  return (
    <div className={`tela fim cor-${sessao.cor}`}>
      <BarraSemana
        treinos={treinosFixos(treinos)}
        feitos={feitosNaSemana(sessoes, hoje)}
        hoje={diaDaSemana(hoje)}
        novo={sessao.treinoId}
      />
      <h1 className="titulo">Treino feito</h1>
      <p className="legenda">{sessao.nome}</p>
      <dl className="numeros">
        <div>
          <dt>minutos</dt>
          <dd>{minutos}</dd>
        </div>
        <div>
          <dt>{resumo.series.length === 1 ? 'série' : 'séries'}</dt>
          <dd>{resumo.series.length}</dd>
        </div>
        {total > 0 && (
          <div>
            <dt>kg no total</dt>
            <dd>{formatarNumero(Math.round(total))}</dd>
          </div>
        )}
      </dl>
      {resumo.subiram.length > 0 && (
        <>
          <h2>Cargas que subiram</h2>
          <ul className="lista parada">
            {resumo.subiram.map(({ nome, de, para }) => (
              <li key={nome}>
                <span>{nome}</span>
                <b>
                  {formatarNumero(de)} para {formatarNumero(para)} kg
                </b>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="acao">
        <Link href="/" className="botao dia">
          Voltar ao início
        </Link>
      </div>
    </div>
  )
}
