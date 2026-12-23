/**
 * Responde como o Supabase nas poucas chamadas que o app faz, com um Postgres
 * de verdade por trás. Assim, os testes usam o mesmo SQL da publicação. Também
 * faz o papel da IA, com respostas prontas.
 */
import { createHash } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import { como, criarPessoa, criarPostgres } from '../tests/postgres.ts'
import { responderComoIA } from './ia-simulada.ts'

const PORTA = 4181
const SENHA = 'senha-de-teste'
const PARAMETROS: Record<string, string[]> = {
  situacao: [],
  ligar: ['p_aparelho', 'p_recomecar'],
  enviar: ['p_aparelho', 'p_registros', 'p_apagados'],
  baixar: [],
}

const pg = await criarPostgres()
const pessoas = new Set<string>()

async function idDe(email: string): Promise<string> {
  const hex = createHash('sha256').update(email).digest('hex')
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20)]
    .concat(hex.slice(20, 32))
    .join('-')
  if (!pessoas.has(id)) {
    pessoas.add(id)
    await criarPessoa(pg, id)
  }
  return id
}

const base64 = (dados: object) => Buffer.from(JSON.stringify(dados)).toString('base64url')

function sessao(id: string, email: string) {
  const expira = Math.floor(Date.now() / 1000) + 30 * 24 * 3600
  const token = `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: id, exp: expira })}.x`
  return {
    access_token: token,
    refresh_token: `${id}|${email}`,
    token_type: 'bearer',
    expires_in: 30 * 24 * 3600,
    expires_at: expira,
    user: { id, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
  }
}

async function lerCorpo(pedido: IncomingMessage) {
  let texto = ''
  for await (const parte of pedido) texto += parte
  return texto ? JSON.parse(texto) : {}
}

function pessoaDe(pedido: IncomingMessage): string | null {
  const [, dados] = (pedido.headers.authorization ?? '').split('.')
  if (!dados) return null
  return JSON.parse(Buffer.from(dados, 'base64url').toString()).sub ?? null
}

createServer(async (pedido, resposta) => {
  const responder = (status: number, dados?: unknown) => {
    resposta.writeHead(status, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*, authorization',
      'Content-Type': 'application/json',
    })
    resposta.end(dados === undefined ? undefined : JSON.stringify(dados))
  }
  try {
    const { pathname, searchParams } = new URL(pedido.url ?? '/', 'http://localhost')
    if (pedido.method === 'OPTIONS') return responder(200)
    const corpo = await lerCorpo(pedido)

    if (pathname === '/auth/v1/token') {
      if (searchParams.get('grant_type') === 'refresh_token') {
        const [id = '', email = ''] = corpo.refresh_token.split('|')
        return responder(200, sessao(id, email))
      }
      if (corpo.password !== SENHA) {
        return responder(400, {
          code: 400,
          error_code: 'invalid_credentials',
          msg: 'Invalid login credentials',
        })
      }
      return responder(200, sessao(await idDe(corpo.email), corpo.email))
    }
    if (pathname === '/auth/v1/logout') return responder(204)
    if (pathname === '/auth/v1/user') {
      const id = pessoaDe(pedido)
      return id && pessoas.has(id) ? responder(200, { id }) : responder(401, {})
    }
    if (pathname === '/ia/v1/messages') return responderComoIA(corpo, resposta)

    const funcao = pathname.replace('/rest/v1/rpc/', '')
    const parametros = PARAMETROS[funcao]
    if (!parametros) return responder(404, {})
    const valores = parametros.map((nome) =>
      typeof corpo[nome] === 'object' ? JSON.stringify(corpo[nome]) : corpo[nome],
    )
    const marcas = valores.map((_, indice) => `$${indice + 1}`).join(', ')
    const [linha] = await como<{ r: unknown }>(
      pg,
      pessoaDe(pedido),
      `select public.${funcao}(${marcas}) r`,
      valores,
    )
    responder(200, linha?.r ?? null)
  } catch (erro) {
    responder(500, { message: String(erro) })
  }
}).listen(PORTA)
