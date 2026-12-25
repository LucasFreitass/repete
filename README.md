![Repete: seu último treino, repetido com um toque](docs/assets/capa.png)

# Repete

App de treino que funciona sem internet, já vem com a carga da última vez e adapta os exercícios à academia em que você está.

**[Ver a demonstração](https://repete.lucasfreitass.workers.dev/?demo)** · dados fictícios, sem criar conta · [abrir o app vazio](https://repete.lucasfreitass.workers.dev)

**Português** · [English](README.en.md)

[![Verificar](https://github.com/LucasFreitass/repete/actions/workflows/verificar.yml/badge.svg)](https://github.com/LucasFreitass/repete/actions/workflows/verificar.yml)

<img src="docs/assets/app.png" alt="Quatro telas do app: treino do dia, registro da série, troca de exercício e resumo do treino">

> **Em construção.** O app está no ar e já acompanhou o primeiro treino completo em um iPhone. Veja o [andamento](#andamento).

## O problema

Eu acompanhava meu treino em uma página web simples. Na prática:

- as cargas nem sempre ficavam salvas;
- era preciso procurar a página toda vez;
- ao treinar em outra academia, sem os mesmos aparelhos, o plano deixava de servir.

O Repete resolve esses três pontos, nessa ordem de prioridade.

## O que ele faz

| Recurso | Como funciona | Fase |
|---|---|---|
| Registro com um toque | Carga e repetições já vêm do último treino. Se repetiu, é só concluir a série. | 1 |
| Troca por academia | Cada academia tem seus aparelhos. O app mostra só o que precisa mudar e sugere um substituto. Se achar um aparelho novo, avise sem sair do treino. | 1 |
| Demonstração | Ilustração animada offline e vídeo dentro do app. | 1 |
| Uso offline | Cada série é gravada no aparelho na hora. | 1 |
| Evolução | Gráficos de frequência, cargas, peso e medidas, e comparação de fotos. | 2 |
| Backup | Envia sozinho cada mudança e devolve tudo em um aparelho novo. As fotos nunca saem do celular. | 2 |
| Ajuste por texto | "Só tenho halteres hoje" vira uma proposta de treino, que só vale depois de confirmada. | 3 |
| Começo sem conta | Escolha um ABC, um plano de 5 dias ou monte do zero. Os treinos se adaptam aos aparelhos que você marcar. | 4 |
| Plano com a IA que você já usa | O app copia o pedido, você cola no Claude ou no ChatGPT e traz a resposta. Dá para ajustar antes de aprovar e voltar ao plano anterior. | 4 |

## Visual

A semana é uma barra. Cada treino concluído coloca uma anilha, com as cores usadas no levantamento de peso. Tocar em uma anilha abre o treino daquele dia, para repor ou adiantar sem mudar o plano.

O ponto de partida foi um [protótipo interativo](docs/prototipo/index.html), que abre direto no navegador. Os dados são fictícios.

## Arquitetura

```mermaid
flowchart LR
  subgraph Aparelho
    UI[App React] --> DB[(IndexedDB)]
    DB --> Dif[Só o que mudou]
  end
  Dif -- quando há internet --> PG[(Postgres)]
  UI -- pedido em texto --> Fn[Função no servidor]
  Fn --> IA[API do Claude]
  Fn -- proposta validada --> UI
```

O aparelho é a fonte principal dos dados. A nuvem serve para backup, então a falta de sinal nunca impede um treino. A IA só entra quando a pessoa pede um ajuste, e o app funciona inteiro sem ela. Para montar um plano novo, o app nem chama a IA: a conversa acontece no aplicativo que a pessoa já usa.

| Pasta | Conteúdo |
|---|---|
| `src/dominio` | Regras puras: catálogo, trocas, progressão de carga, semana e evolução |
| `src/dados` | Banco local, sessão de treino e backup em arquivo e na nuvem |
| `src/telas` e `src/componentes` | Interface em React |
| `servidor` | Função que fala com a IA e controla o gasto do mês |
| `supabase/migrations` | Tabelas, permissões e funções do backup |
| `tests` e `e2e` | Testes das regras, dos bancos e do app inteiro |

**Em uso:** React, TypeScript, Vite, IndexedDB (Dexie), Supabase (Postgres), Vitest, PGlite, Playwright, Cloudflare Workers (com Durable Objects) e a API do Claude.

As escolhas e o que foi descartado estão em [Decisões técnicas](docs/decisoes.md).

## Como rodar

Requer Node 24 ou mais novo.

```bash
npm install
npm run imagens   # baixa as ilustrações dos exercícios
npm run dev
```

Testes:

```bash
npm test                        # regras, banco local e permissões do backup
npm run e2e                     # app inteiro, com o Chrome instalado
```

Um dos testes registra um treino sem internet, fecha o app, abre de novo e confere se as cargas continuam lá. Outro liga o backup, abre o app em um aparelho novo e confere se tudo voltou.

### Backup próprio

O app funciona sem backup. Para ligar o seu, crie um projeto no Supabase, rode o SQL de `supabase/migrations` e troque em `.env.production` o endereço e a chave pública (`sb_publishable_...`) pelos seus. Desligue também o cadastro aberto ("Allow new users to sign up") e crie a sua conta pelo painel.

### IA própria

O app também funciona sem IA. Ela usa a conta do backup para saber quem pode pedir, então ligue o backup primeiro. Depois:

1. No `wrangler.jsonc`, troque `SUPABASE_URL` e `SUPABASE_KEY` pelos seus e escolha o limite de gasto por mês em `LIMITE_MENSAL_USD`.
2. Publique com `npm run build` e `npx wrangler deploy`.
3. Na Cloudflare, cadastre a chave da API do Claude como segredo, com o nome `ANTHROPIC_API_KEY`. Sem ela, o botão de ajuste não aparece.

## Andamento

- [x] Pesquisa, visual e arquitetura
- [x] **Fase 1:** registro, trocas, cronômetro, edição do plano e uso offline
- [x] Publicação na Cloudflare
- [x] Primeiro treino completo em um iPhone
- [x] Teste em modo avião no iPhone
- [x] **Fase 2:** gráficos, peso, medidas, fotos e backup testado em um Postgres local
- [x] Backup ligado no app publicado
- [ ] Teste de restauração em um iPhone
- [x] Modo demonstração, para testar sem criar conta
- [x] **Fase 3:** ajuste do treino por texto, testado com uma IA simulada
- [ ] IA de verdade ligada no app publicado (desligada por enquanto)
- [ ] Exemplo do ajuste por texto na demonstração
- [x] **Fase 4:** começo para qualquer pessoa e plano montado com a IA que ela já usa, testado com o Claude em um iPhone

## Privacidade

Este repositório tem só código e dados fictícios. Histórico, medidas, fotos e chaves de acesso nunca são enviados para cá.

## Créditos

- Ilustrações dos exercícios: Exercise data by RepDB ([repdb.co](https://repdb.co)). Elas têm licença própria e não fazem parte deste repositório.
- Fontes: Sofia Sans e Sofia Sans Extra Condensed.

O Repete não substitui a orientação de um profissional de saúde ou de educação física.

## Licença

Código sob a licença [MIT](LICENSE).
