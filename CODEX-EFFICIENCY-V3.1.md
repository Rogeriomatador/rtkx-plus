# RTKX Plus Efficiency V3.1

Prévia local de 30/12/2026. O patch completo parte de c77f2b8. O pacote de teste preserva os recursos da prévia 0.8.0-beta.8. Use uma das bases por vez. A instalação global, os hooks de usuário e a publicação permanecem intactos.

## Reaproveitar uma leitura

No MCP compacto, depois de obter um id válido por capture, leia um intervalo.

    {"op":"recall","id":"ID","format":"rows","start":120,"end":159}

Para ampliar esse trecho no mesmo snapshot, envie o intervalo que ainda está disponível na conversa.

    {"op":"recall","id":"ID","format":"page","start":115,"end":164,"prior":"120-159","budgetTokens":1200}

A resposta pode ser uma página comum com text, ou conter reused [início,fim] e ranges [[início,fim,texto],...]. Ordene as partes por linha, incluindo o trecho reaproveitado, e concatene sem separador. Confira complete, nextStart e requestedEnd. Se faltar texto anterior, solicite novamente sem prior. Para repetir o trecho literal, use format rows. Verifique o arquivo atual com capture antes de editar. O id aponta para uma cópia e pode estar desatualizado.

Cada documento de linhas mantém até 32 intervalos entregues por recall. A troca de id, a expulsão da cópia ou o reinício do servidor invalidam o uso do recibo anterior nessa nova cópia. Um resultado retido pelo filtro de contexto não cria recibo. A opção exige format page. Não há supressão automática de conteúdo.

## Medição local

    node rtkx.cjs codex-waste --session ID
    node rtkx.cjs codex-compare --before ID_A --after ID_B
    node codex-reuse-bench.cjs CAMINHO_DA_FONTE_V3

O relatório distingue capture.auto, recall e pesquisa por operação reconhecida. A análise estática de JavaScript é aproximada. Chamadas ambíguas podem ficar sem classificação. A contagem de trechos compartilhados usa janelas de três linhas com pelo menos 96 caracteres após trim, até 16.384 hashes por turno. Cabeçalhos repetidos também podem aparecer. O indicador exclui respostas repetidas integralmente para o mesmo pedido, imagens e amostras parciais. O total de texto estimado não equivale ao consumo faturado.

O comparador usa o último turno de cada sessão e recusa turnos abertos, sem atividade, com modelo ou esforço variável ou contadores inconsistentes. Para avaliar o efeito na prática, mantenha tarefa, revisão, modelo, esforço e critérios de aceitação iguais. Compare entrada com e sem cache, saída, chamadas e qualidade da solução. Nenhum modelo é acionado pelos comandos acima.

## Validação

A partir da fonte com dependências instaladas, execute npm test e também node --test codex*.test.cjs quando a lista da base for explícita. Para Python no Windows, use py -m unittest discover -s blender. A validação consolidada inclui os arquivos codex adicionais sem alterar a descoberta da base pública.
