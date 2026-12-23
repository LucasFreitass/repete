# Decisões técnicas

Cada item traz o que foi escolhido, o motivo e o custo da escolha.

## 1. App web instalável, em vez de app nativo

**Motivo:** um código só, instalação direta na tela inicial e atualização sem loja.

**Custo:** com a tela bloqueada, o app não consegue tocar o alarme do descanso. A solução é manter a tela acesa durante o treino, o que funciona em apps instalados a partir do iOS 18.4.

## 2. Dados primeiro no aparelho

**Motivo:** academia costuma ter sinal ruim, e perder uma série registrada é a pior falha possível neste app. Cada série é gravada no IndexedDB na hora e entra em uma fila de envio.

**Custo:** é preciso tratar a sincronização com cuidado, incluindo envio repetido e restauração em outro aparelho.

## 3. O plano e o histórico são separados

**Motivo:** o histórico guarda o que foi feito de fato. Editar ou trocar um exercício do plano não altera treinos antigos.

## 4. A troca de academia é uma camada sobre o plano

**Motivo:** o plano original fica intacto, e voltar para a academia de sempre é um toque.

Em máquinas e polias, o histórico de carga é separado por academia, porque o mesmo número de placas pesa diferente em cada aparelho. Halteres e barras compartilham o histórico.

## 5. A IA propõe, a pessoa confirma

**Motivo:** a resposta segue um formato validado e só pode usar exercícios do catálogo, que têm demonstração e instruções. Nada muda sem confirmação.

- A chave fica no servidor, nunca no aparelho.
- O servidor registra o gasto e bloqueia ao atingir um teto mensal.
- As trocas por academia funcionam sem IA.

## 6. Login por código, em vez de link

**Motivo:** no iPhone, o link recebido por e-mail abre no navegador, que não compartilha a sessão com o app instalado. Um código digitado no próprio app evita isso.

## 7. Os testes usam a política de segurança da publicação

**Motivo:** a prévia local lê os mesmos cabeçalhos do arquivo `public/_headers`. Assim, um recurso bloqueado aparece nos testes, e não só depois de publicar. Foi como uma fonte embutida no CSS foi descoberta e corrigida.

O app roda nos testes com o motor do Chrome e, a cada envio, também com o do Safari.

## 8. Imagens fora do repositório

**Motivo:** a licença do acervo RepDB permite usar as ilustrações em apps, com crédito, mas proíbe redistribuir o acervo. Um script baixa só as imagens usadas, na montagem do app.

**Descartado:** um acervo popular de fotos cuja origem é incerta, segundo o próprio projeto.
