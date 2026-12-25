# Decisões técnicas

Cada item traz o que foi escolhido, o motivo e o custo da escolha.

## 1. App web instalável, em vez de app nativo

**Motivo:** um código só, instalação direta na tela inicial e atualização sem loja.

**Custo:** com a tela bloqueada, o app não consegue tocar o alarme do descanso. A solução é manter a tela acesa durante o treino, o que funciona em apps instalados a partir do iOS 18.4.

**Som do descanso:** o iPhone só deixa um app web tocar por cima da música se ele obedecer ao modo silencioso. A outra opção pausaria a música a cada descanso. Como muita gente treina no silencioso, o fim do descanso também pisca na tela inteira.

## 2. Dados primeiro no aparelho

**Motivo:** academia costuma ter sinal ruim, e perder uma série registrada é a pior falha possível neste app. Cada série é gravada no IndexedDB na hora, e o envio acontece depois.

**Custo:** é preciso tratar a sincronização com cuidado, incluindo envio repetido e restauração em outro aparelho.

**Como funciona:** o app guarda um resumo do que a nuvem já recebeu, compara com os dados atuais e envia só a diferença. A ideia inicial era uma fila de mudanças, mas ela dependeria de cada gravação lembrar de entrar na fila. Comparando os próprios dados, nenhuma mudança escapa, e um envio interrompido continua de onde parou.

**Um aparelho por vez:** quando um celular novo assume o backup, o antigo para de enviar. Isso evita juntar dois históricos diferentes, ao custo de não usar dois aparelhos ao mesmo tempo.

## 3. O plano e o histórico são separados

**Motivo:** o histórico guarda o que foi feito de fato. Editar ou trocar um exercício do plano não altera treinos antigos.

O mesmo vale para os dias. Fazer na quarta o treino de terça conta para a terça, e na quinta o app mostra o treino de quinta.

Se o exercício feito foi outro, dá para corrigir no próprio histórico. As séries acompanham a correção, para a carga de uma máquina não virar sugestão nos halteres.

## 4. A troca de academia é uma camada sobre o plano

**Motivo:** o plano original fica intacto, e voltar para a academia de sempre é um toque.

Em máquinas e polias, o histórico de carga é separado por academia, porque o mesmo número de placas pesa diferente em cada aparelho. Halteres e barras compartilham o histórico.

Para os números continuarem comparáveis, a tela da série diz como anotar quando há dúvida: a soma dos dois lados nas anilhas e o peso de um só nos halteres. O total do treino conta os dois halteres.

## 5. A IA propõe, a pessoa confirma

**Motivo:** a resposta segue um formato validado e só pode usar exercícios do catálogo, que têm demonstração e instruções. A tela mostra o que entra, sai e muda, e nada é gravado sem confirmação.

- A proposta pode valer só hoje ou ir para o plano. No plano, uma troca que só existe em uma academia continua só nela.
- A chave fica no servidor, nunca no aparelho. Só quem tem conta no backup pode pedir, e o cadastro é fechado.
- Vão para a IA o pedido, o treino, os aparelhos da academia e os textos de Cuidados e Orientações. Peso, medidas, fotos e cargas não vão. A tela avisa isso antes do envio.
- As trocas por academia funcionam sem IA.

**Limite de gasto:** antes de chamar a IA, o servidor reserva o pior custo possível do pedido. Depois, acerta para o valor real. Se a resposta cair no meio, a reserva fica. Assim, o total anotado nunca é menor que o gasto. Um único Durable Object faz a conta, então dois pedidos ao mesmo tempo não passam juntos do limite.

**Conexão ruim:** cada pedido tem um número. Se o celular perder a resposta, ele repete o pedido e recebe a mesma proposta, sem pagar de novo. As respostas guardadas são apagadas uma hora depois do último pedido.

**Descartado:** o modelo reserva da API para pedidos recusados. Ele poderia cobrar duas vezes pelo mesmo pedido, o que dobraria a reserva em um limite que já é pequeno.

## 6. Login por senha, em vez de link ou código por e-mail

**Motivo:** no iPhone, o link recebido por e-mail abre no navegador, que não compartilha a sessão com o app instalado. Um código digitado no app resolveria, mas os projetos novos do Supabase só permitem editar o texto do e-mail com um servidor de envio próprio. A senha fica guardada no iPhone e não depende de e-mail nenhum.

**Custo:** quem esquecer a senha troca pelo painel do Supabase. Como só contas convidadas entram, é aceitável.

## 7. Os testes usam a política de segurança da publicação

**Motivo:** a prévia local lê os mesmos cabeçalhos do arquivo `public/_headers`. Assim, um recurso bloqueado aparece nos testes, e não só depois de publicar. Foi como uma fonte embutida no CSS foi descoberta e corrigida.

O app roda nos testes com o motor do Chrome e, a cada envio, também com o do Safari.

O SQL do backup roda nos testes em um Postgres de verdade, em memória. Eles conferem que uma pessoa não lê nem altera os dados de outra e que, sem entrar na conta, nada responde.

## 8. Imagens fora do repositório

**Motivo:** a licença do acervo RepDB permite usar as ilustrações em apps, com crédito, mas proíbe redistribuir o acervo. Um script baixa só as imagens usadas, na montagem do app.

**Descartado:** um acervo popular de fotos cuja origem é incerta, segundo o próprio projeto.

## 9. Fotos só no aparelho

**Motivo:** fotos do corpo são o dado mais sensível do app, e nenhum recurso precisa delas na nuvem. Elas não entram no backup nem no arquivo exportado. Ao guardar, o app reduz a imagem e descarta o local onde ela foi tirada.

**Custo:** se o app for apagado, as fotos vão junto. A tela avisa e oferece salvar uma cópia fora do app.

## 10. A demonstração é o próprio app, com outro banco

**Motivo:** quem abre o app pela primeira vez vê telas vazias, que não mostram a evolução nem a carga já preenchida. O endereço com `?demo` abre o mesmo app com dez semanas de treinos inventados.

- Os dados ficam em um banco separado, e o backup é desligado. Assim, a demonstração não encosta nos treinos de quem já usa o app no mesmo aparelho.
- As datas são calculadas a partir de hoje, então o histórico sempre termina ontem e há um treino para começar.
- O que a pessoa testar continua lá no mesmo dia. No dia seguinte, tudo volta ao começo.

**Descartado:** uma conta de teste compartilhada. Ela exigiria senha pública, e um visitante veria o que o outro mudou.

## 11. O plano novo vem da IA que a pessoa já usa

**Motivo:** chamar a IA pelo app exige uma chave paga ou uma conta em um servidor meu. Muita gente já conversa com o Claude ou o ChatGPT. O app escreve o pedido, a pessoa cola lá e traz a resposta, sem custo para o app e sem cadastro.

- O pedido leva só os exercícios que a academia permite e o formato da resposta. Quem envia é a pessoa, depois de poder ler o texto.
- A resposta é tratada como texto de origem desconhecida: o app só aceita exercícios do catálogo, corrige números fora do limite e mostra o que ficou de fora.
- A conversa fica guardada no aparelho, porque o iPhone pode fechar o app enquanto a pessoa está na outra tela.
- Ao trocar de plano, o anterior fica guardado com as trocas de cada academia. Voltar é um toque, e o histórico não muda.

**Custo:** são mais passos do que um botão, e a resposta pode vir fora do formato. Por isso a leitura aceita os desvios comuns e, quando não dá, diz o que aconteceu e o que fazer.

**Descartado por enquanto:** guardar a chave de API de cada pessoa no aparelho. É mais uma coisa para configurar e proteger, e ainda não há quem precise.
