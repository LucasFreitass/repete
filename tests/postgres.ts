import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import type { Nuvem } from '../src/dados/sincronizar'

/** Um Postgres de verdade, em memória, com o que o Supabase traz de fábrica. */
export async function criarPostgres(): Promise<PGlite> {
  const pg = await PGlite.create()
  await pg.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  await pg.exec(readFileSync('supabase/migrations/0001_backup.sql', 'utf8'))
  return pg
}

export async function criarPessoa(pg: PGlite, id: string): Promise<void> {
  await pg.query('insert into auth.users (id) values ($1)', [id])
}

/** Executa como o Supabase faz: com o papel e a identidade de quem chamou. */
export async function como<T>(
  pg: PGlite,
  pessoa: string | null,
  sql: string,
  valores: unknown[] = [],
): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [pessoa ?? ''])
    await tx.exec(`set local role ${pessoa ? 'authenticated' : 'anon'}`)
    return (await tx.query<T>(sql, valores)).rows
  })
}

export function nuvemDe(pg: PGlite, pessoa: string): Nuvem {
  const chamar = async <T>(sql: string, valores: unknown[] = []) =>
    (await como<{ r: T }>(pg, pessoa, sql, valores))[0]?.r as T
  return {
    situacao: () => chamar('select public.situacao() r'),
    ligar: (aparelho, recomecar) => chamar('select public.ligar($1, $2) r', [aparelho, recomecar]),
    enviar: (aparelho, registros, apagados) =>
      chamar('select public.enviar($1, $2, $3) r', [
        aparelho,
        JSON.stringify(registros),
        JSON.stringify(apagados),
      ]),
    baixar: () => chamar('select public.baixar() r'),
  }
}
