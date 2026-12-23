![Repete: seu último treino, repetido com um toque](docs/assets/capa.png)

# Repete

App de treino que funciona sem internet, já vem com a carga da última vez e adapta os exercícios à academia em que você está.

**Português** · [English](README.en.md)

> **Em construção.** O visual e a arquitetura estão definidos, e o código do app entra na fase 1. Veja o [andamento](#andamento).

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
| Troca por academia | Cada academia tem seus aparelhos. O app mostra só o que precisa mudar e sugere um substituto. | 1 |
| Demonstração | Ilustração animada offline e vídeo dentro do app. | 1 |
| Uso offline | Cada série é gravada no aparelho na hora. | 1 |
| Backup e evolução | Sincronização na nuvem, gráficos de carga, peso e medidas. | 2 |
| Ajuste por texto | "Só tenho halteres hoje" vira uma proposta de treino, que só vale depois de confirmada. | 3 |

## Visual

A semana é uma barra. Cada treino concluído coloca uma anilha, com as cores usadas no levantamento de peso.

<img src="docs/assets/prototipo.png" width="560" alt="Protótipo com a tela do dia e a tela do treino em andamento">

O protótipo é interativo: baixe e abra [`docs/prototipo/index.html`](docs/prototipo/index.html) no navegador. Os dados são fictícios.

## Arquitetura

```mermaid
flowchart LR
  subgraph Aparelho
    UI[App React] --> DB[(IndexedDB)]
    DB --> Fila[Fila de envio]
  end
  Fila -- quando há internet --> PG[(Postgres)]
  UI -- pedido em texto --> Fn[Função no servidor]
  Fn --> IA[API do Claude]
  Fn -- proposta validada --> UI
```

O aparelho é a fonte principal dos dados. A nuvem serve para backup, então a falta de sinal nunca impede um treino.

**Tecnologias previstas:** React, TypeScript, Vite, IndexedDB (Dexie), Supabase, Cloudflare Pages e API do Claude.

As escolhas e o que foi descartado estão em [Decisões técnicas](docs/decisoes.md).

## Andamento

- [x] Pesquisa, visual e arquitetura
- [ ] **Fase 1:** treinar com o app, offline e instalado no celular
- [ ] **Fase 2:** backup, restauração e evolução
- [ ] **Fase 3:** ajuste do treino por texto
- [ ] Modo demonstração, para testar sem criar conta

## Privacidade

Este repositório tem só código e dados fictícios. Histórico, medidas, fotos e chaves de acesso nunca são enviados para cá.

## Créditos

- Ilustrações dos exercícios, a partir da fase 1: Exercise data by RepDB ([repdb.co](https://repdb.co)). Elas têm licença própria e não fazem parte deste repositório.
- Fontes: Sofia Sans e Sofia Sans Extra Condensed.

O Repete não substitui a orientação de um profissional de saúde ou de educação física.

## Licença

Código sob a licença [MIT](LICENSE).
