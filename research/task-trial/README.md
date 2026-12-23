# Tarefas completas com e sem o RTKX

Um modelo real resolve a mesma tarefa em pastas isoladas. Um lado tem só os comandos normais do terminal. O outro também tem o `rtkx`, com uso opcional. Um corretor automático confere cada resposta.

**Data:** 23/12/2026 · **Modelo:** Claude Sonnet · **Execuções:** 2 por lado em cada tarefa (16), mais 2 após a correção do digest · **Código:** commit `5e8732e`

## Resultado

Média de tokens por execução (menor e maior). Todas as 18 respostas estavam corretas.

| Tarefa | Sem RTKX | Com RTKX | Diferença |
|---|---:|---:|---:|
| Ler 4 funções pelo nome e responder valores | 3.114 (2.804 a 3.423) | 1.814 (1.814 a 1.814) | **-42%** |
| Achar e corrigir um erro de paginação | 4.030 (3.198 a 4.861) | 2.531 (1.634 a 3.427) | **-37%** |
| Achar a causa raiz em um log de 3.601 linhas | 1.097 (824 a 1.369) | 2.505 (2.504 a 2.506) | **+128%** |
| Listar quem carrega um módulo | 1.911 (704 a 3.117) | 4.533 (269 a 8.797) | **+137%** |
| **Soma das médias** | **10.152** | **11.383** | **+12%** |

No conjunto, o RTKX **não economizou** nesta rodada. Ele ganhou ao ler código pelo nome e perdeu no log.

Em "listar quem carrega um módulo", o modelo não usou o RTKX em nenhuma execução, o que era o certo: `grep` resolve. A diferença vem de um `grep` amplo demais que ele mesmo fez em uma delas, não da ferramenta. Mantivemos o número porque retirar resultados depois de vê-los distorce a conta.

## O que a medição corrigiu

O `digest` marcava linhas como `0 errors` como erro e completava a resposta com linhas comuns. Depois da correção, a resposta para esse log caiu de 2.338 para 880 tokens.

Repetimos só essa tarefa, com o mesmo log: **1.048 tokens em média**, 2 de 2 corretas. Isso empata com o `grep` (1.097 em média, de 824 a 1.369): a diferença é menor que a variação entre execuções. A correção foi feita olhando para esse mesmo log, então o ganho em outros logs pode ser diferente.

## O que está incluído na conta

- Comandos enviados e respostas recebidas pelo terminal, em o200k_base, com o mesmo limite de 30 mil caracteres nos dois lados.
- 145 tokens da lista de comandos, somados em cada execução com RTKX.

## Limites

- Duas execuções por lado mostram uma direção, não uma prova. As faixas se sobrepõem na correção do erro.
- As tarefas são pequenas e foram escritas por quem desenvolveu a mudança. "Ler funções pelo nome" favorece o RTKX de propósito, assim como "listar" favorece o `grep`.
- O teste usa o RTKX pelo terminal, não pelo MCP.
- Ficam de fora o contexto fixo do cliente, o raciocínio, a resposta final, o cache e a fatura. O contexto fixo passava de 90 mil tokens e variava alguns milhares entre execuções, o que esconderia o efeito.
- Uma primeira rodada de 8 execuções foi descartada por só trazer esse total. Todas as respostas dela também estavam corretas.

## Reproduzir

`fixture.cjs` cria as pastas e corrige as respostas, `prompts.cjs` traz os enunciados, `run.cjs` registra os comandos e `summary.cjs` soma. Os dados por execução estão em [results.json](results.json).
