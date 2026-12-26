# Stage 20 — Otimização de runtime do Range Batch

Base: ZIP stage 19, versão 0.7.0-beta.3 preservada. Sem publicação, Codex, mudança remota ou dependência adicional. Escolha técnica: otimizar o caminho já compartilhado por Range Batch e leitores que usam `collect`, em vez de adicionar outro módulo ou cache.

## Alterações

- `range-batch.cjs`: no caminho sem preditor, encontra limites físicos por `indexOf` e usa fatias do texto original, sem materializar todos os registros. Ainda lê todo o arquivo autorizado, valida UTF-8, calcula SHA-256 integral, aplica o limite de 100000 linhas inclusive fora da seleção e conserva limites de bytes/ranges. O preditor opcional mantém seu caminho anterior.
- Recibos da mesma sessão e do mesmo escopo podem compartilhar os arrays de hashes das linhas se o SHA-256 fresco do arquivo inteiro for idêntico. Não reutiliza metadados por timestamp, tamanho ou nome apenas. Arrays internos são somente leitura; não compartilha permissões nem guarda corpos de arquivos. Quando o hash muda, recalcula as linhas selecionadas daquele arquivo. O limite de oito recibos continua igual.
- Atalho por identidade de arrays já revalidados evita comparar hashes novamente. Formato de resposta, recibos, limites, recuperação, seleção do delta e contador configurado continuam iguais.
- Quatro testes adicionais: 128 janelas Unicode reproduzíveis, limites de linhas e fim de arquivo, identidade de metadados apenas no escopo válido após alteração com tamanho/mtime preservados, sequência de recibos com alteração e evicção.

## Benchmark reproduzível

Extraia o ZIP anterior em uma pasta independente. No checkout novo, rode:

```sh
node scripts/runtime-perf-bench.cjs --baseline /caminho/stage19
# Com dependências reais instaladas em ambos:
node scripts/runtime-perf-bench.cjs --baseline /caminho/stage19 --tokens
```

Linux, Node 22.16.0. Sete cenários, cinco pares alternados de processos novos por cenário, 24 chamadas medidas por processo (1.680 no total); cinco aquecimentos excluídos por processo. O servidor é recriado após aquecimento; a primeira consulta de cada sequência começa sem recibo. As demais podem aproveitar recibos conforme cenário. Medição do handler e decoder, excluindo escrita das fixtures e verificação oracle; `maxRSS` inclui inicialização, fixtures e aquecimentos; heap após GC forçado inclui fixtures e sessão. Não mede rede, MCP real, agente, faturamento ou custo completo da tarefa. Todas as respostas reconstruídas foram comparadas aos intervalos originais, e os transcripts completos (pedidos e respostas) são iguais nos dois checkouts. O contador nesta execução é `Buffer.byteLength`, **não tokens**. O modo `--tokens` não foi executado.

| Cenário (24 chamadas) | Tempo antes (ms) | Depois (ms) | CPU antes (ms) | Depois (ms) | Pico RSS antes (MiB) | Depois (MiB) |
|---|---:|---:|---:|---:|---:|---:|
| small | 3.13 | 3.47 | 4.97 | 5.86 | 31.12 | 31.36 |
| large-sparse | 294.14 | 218.87 | 301.32 | 221.76 | 58.36 | 62.24 |
| large-tail | 283.19 | 220.50 | 288.28 | 225.82 | 58.28 | 66.77 |
| wide-warm | 87.39 | 53.74 | 109.37 | 58.48 | 59.79 | 47.29 |
| wide-changed | 88.27 | 63.58 | 112.48 | 85.93 | 60.23 | 50.96 |
| multi-warm | 129.58 | 77.15 | 142.92 | 81.78 | 60.83 | 44.73 |
| predictive | 30.15 | 29.09 | 34.91 | 33.12 | 37.32 | 37.66 |

Medianas das cinco execuções. Ganho de tempo nas seleções grandes e recibos reutilizados, com redução de heap retido e RSS nos cenários de recibos amplos. O pico RSS aumentou nos cenários esparsos grandes; não atribuir o pico a uma alocação específica sem perfil de heap/GC. O cenário pequeno ficou ligeiramente mais lento. Não há evidência de ganho universal; preservar as alternativas atuais e investigar o comportamento de memória. Inicialização CLI `--version` (nove processos por versão) mediana 28,07 → 26,70 ms; não houve mudança deliberada na inicialização, portanto a diferença não prova melhoria. Sem mudança de tráfego nos testes; não alegar economia de tokens nova.

## Validação e bloqueios

| Suíte Node | Stage 19 | Stage 20 |
|---|---:|---:|
| Aprovados | 257 | 261 |
| Falhas | 58 | 58 |
| Ignorados | 11 | 11 |

Mesmo parser TypeScript global configurado nos dois checkouts (`RTKX_CONTEXT_PARSER`). Multiconjunto de nomes dos testes com falha idêntico. Python Blender 2/2. O Node 24, SDK MCP e tokenizer continuam indisponíveis; `npm ci --offline --ignore-scripts --no-audit --no-fund` falhou ENOTCACHED em zod-to-json-schema 3.25.2; resolução DNS npm sem resultado. Não confirma ausência de regressões em caminhos bloqueados. Sem teste de conexão real nem economia medida em tokens. Próxima prioridade: integração e perfil de alocações, especialmente grandes arquivos e isolamento de cache; validar CI em Node 24 com dependências reais antes de publicar.
