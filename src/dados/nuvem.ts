import { createClient } from '@supabase/supabase-js'
import { emDemonstracao } from './modo'
import type { Nuvem, Registro, Situacao } from './sincronizar'

const endereco = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_KEY as string | undefined

/** Sem endereço configurado e na demonstração, o app funciona igual, só que sem o backup. */
const cliente =
  endereco && chave && !emDemonstracao
    ? createClient(endereco, chave, {
        auth: { storageKey: 'repete-conta', detectSessionInUrl: false },
      })
    : null

export const temNuvem = cliente !== null

/** Falha com um texto pronto para mostrar. */
export class FalhaNaNuvem extends Error {
  readonly tipo: 'rede' | 'conta' | 'servidor'
  constructor(tipo: 'rede' | 'conta' | 'servidor', mensagem: string) {
    super(mensagem)
    this.tipo = tipo
  }
}

const semRede = () =>
  new FalhaNaNuvem('rede', 'Não foi possível falar com o backup. Confira a internet.')

function exigirCliente() {
  if (!cliente) throw new FalhaNaNuvem('servidor', 'O backup não está configurado.')
  return cliente
}

export async function entrar(email: string, senha: string): Promise<void> {
  const { error } = await exigirCliente().auth.signInWithPassword({ email, password: senha })
  if (!error) return
  if (error.code === 'invalid_credentials') {
    throw new FalhaNaNuvem('conta', 'E-mail ou senha não conferem.')
  }
  if (!error.status) throw semRede()
  throw new FalhaNaNuvem('servidor', 'O backup não respondeu. Tente de novo em alguns minutos.')
}

export async function sair(): Promise<void> {
  await cliente?.auth.signOut({ scope: 'local' })
}

/** Prova de que a pessoa entrou na conta, renovada quando vence. */
export async function acessoDaConta(): Promise<string> {
  const { data: conta } = await exigirCliente().auth.getSession()
  if (conta.session) return conta.session.access_token
  if (!navigator.onLine) throw semRede()
  throw new FalhaNaNuvem('conta', 'Entre de novo para continuar o backup.')
}

async function chamar<T>(funcao: string, valores?: object): Promise<T> {
  const banco = exigirCliente()
  await acessoDaConta()
  const { data, error, status } = await banco.rpc(funcao, valores)
  if (!error) return data as T
  if (status === 0) throw semRede()
  if (status === 401) throw new FalhaNaNuvem('conta', 'Entre de novo para continuar o backup.')
  throw new FalhaNaNuvem('servidor', 'O backup não respondeu. Tente de novo em alguns minutos.')
}

export const nuvem: Nuvem = {
  situacao: () => chamar<Situacao>('situacao'),
  ligar: (aparelho, recomecar) => chamar('ligar', { p_aparelho: aparelho, p_recomecar: recomecar }),
  enviar: (aparelho, registros, apagados) =>
    chamar('enviar', { p_aparelho: aparelho, p_registros: registros, p_apagados: apagados }),
  baixar: () => chamar<Registro[]>('baixar'),
}
