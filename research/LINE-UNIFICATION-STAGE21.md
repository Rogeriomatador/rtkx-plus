# Stage 21 — Unificação de leitura física e validação

Base: ZIP stage 20, versão 0.7.0-beta.3 preservada. Sem publicação, mudança remota, Codex ou novas dependências. Decisão: consolidar componentes efetivamente compartilháveis em vez de introduzir mais um roteador ou um cache. Não é a unificação de todas as políticas experimentais.

## Código

- `physical-lines.cjs`: única implementação compartilhada do contrato de linhas físicas para seis módulos experimentais: Range Batch, Context Bundle, Symbol Context, Dependency Context, Shared Evidence e Virtual Context. LF termina uma linha; CR, BOM e separadores Unicode são conteúdo; LF final não cria uma linha vazia extra. O splitter continua disponível quando uma lista completa é necessária. Contagem e extração de subintervalos não materializam uma lista de linhas. O scanner de intervalos preserva a rejeição de mais de 100000 linhas inclusive no final não selecionado.
- Range Batch e Virtual Context compartilham a contagem física para validar textos recuperados; continuam responsáveis por seus envelopes, limites, revisões e referências distintos. Shared Evidence usa extração seletiva de subintervalos de uma base verificada, sem dividir toda a base por referência. Não altera o algoritmo de seleção de estratégia nem o formato dos recibos.
- `source-reader.cjs`: o leitor de fontes exatas saiu do Context Bundle, que mantém seu export histórico para compatibilidade. Range Batch, Symbol Context, Dependency Context e Virtual Context usam o leitor diretamente. Mesma política de caminho, resolução de workspace, tamanho, validação UTF-8, SHA-256 e checagem de alteração durante a leitura. Nenhuma nova garantia contra alterações concorrentes maliciosas ou TOCTOU. Não inicia parser, manifesto ou cache.
- Seis testes adicionais incluem 300 entradas Unicode geradas deterministicamente, validação de limites, extração de subintervalos, restrições do leitor, identidade do export histórico e isolamento de carregamento de módulos. Não alteramos os caminhos legados de interpretação de linhas fora desses seis módulos nem o catálogo MCP.

## Benchmark reproduzível

Extraia o ZIP stage 20 em outra pasta. Na raiz desta versão:

```sh
node scripts/line-unification-bench.cjs --baseline /caminho/stage20
# Opcional, com dependências reais nos dois checkouts:
node scripts/line-unification-bench.cjs --baseline /caminho/stage20 --tokens
```

Linux, Node 22.16.0, cinco pares de processos novos por cenário, alternando a ordem; 40 operações medidas por processo e cinco aquecimentos excluídos. 1600 operações medidas ao todo na rodada final. O tempo inclui handler/decoder, verificações do oracle e serialização (não inclui contagem de unidades nem criação inicial das fixtures). Pico RSS inclui toda a execução e as fixtures. O benchmark de handoff pressupõe que a base já esteja disponível localmente, sem contabilizar a transferência inicial; o caso batch-restore mede somente reconstrução e validação de um pacote já recebido. O conteúdo canônico recuperado é idêntico em ambos os checkouts; contagem de bytes de pedidos e respostas idêntica. IDs de catálogo aleatórios e hashes de escopo variam, portanto não afirmar igualdade byte por byte de todos os envelopes ou dos seus tokens. Não mede rede, agente, faturamento ou uma tarefa completa.

| Cenário (40 operações) | Tempo antes (ms) | Depois (ms) | CPU antes (ms) | Depois (ms) | Pico RSS antes (MiB) | Depois (MiB) |
|---|---:|---:|---:|---:|---:|---:|
| catalog-small | 5.78 | 4.64 | 10.01 | 8.19 | 32.11 | 31.74 |
| catalog-large | 410.40 | 224.83 | 413.97 | 232.07 | 116.58 | 57.44 |
| handoff-subrange | 112.27 | 96.32 | 116.66 | 97.72 | 39.75 | 36.42 |
| batch-restore | 27.17 | 22.30 | 27.91 | 23.02 | 37.61 | 34.74 |

Medianas de cinco processos por cenário e versão. A rodada preliminar anterior à extração do leitor mostrou regressão pequena em catalog-small (5,26 → 5,51 ms); a rodada final inverteu o sinal. Não atribuir ganho estável nesse caso. O catálogo grande apresentou menor tempo e RSS nas duas rodadas. A regressão de RSS do cenário large-tail do stage 20 não foi reavaliada neste benchmark; não alegar que foi corrigida. Sem economia nova de tokens demonstrada.

## Validação e bloqueios

| Suíte Node | Stage 20 | Stage 21 |
|---|---:|---:|
| Aprovados | 261 | 267 |
| Falhas | 58 | 58 |
| Ignorados | 11 | 11 |

Mesmo parser TypeScript global em ambos (`RTKX_CONTEXT_PARSER`). Multiconjunto de nomes falhos idêntico. Python Blender 2/2. Node 24 não instalado; npm offline falhou ENOTCACHED em zod-to-json-schema 3.25.2, DNS de registry.npmjs.org sem resultado, SDK MCP e tokenizer ausentes. O modo --tokens não foi executado. Não há confirmação de ausência de regressões nos caminhos bloqueados. Sem conexão real com agentes, validação visual ou publicação. Próximo passo: validação de release em Node 24 com dependências reais e integração, incluindo testes de recuperação e segurança. Não promover automaticamente funcionalidades que ainda não demonstraram benefício líquido.
