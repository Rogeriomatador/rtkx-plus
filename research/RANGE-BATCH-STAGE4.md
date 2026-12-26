# RTKX Plus — etapa 4: leituras em lote e compressão incremental por linhas

Base: ZIP etapa 3, derivado de `aa65d4403696b4d895269be317d69d37959aa52c`. Cópia de trabalho local. Sem Codex, release, push, instalação global ou alteração de versão. `range-batch` é opcional e só aparece no MCP com `--experimental next-context`. Nenhuma dependência nova.

## Implementação

- `range-batch.cjs`: leitura direta de 1–8 especificações de arquivo:intervalos; agrupa e une janelas adjacentes e sobrepostas. Não exige manifesto nem índice. Reaproveita leitor UTF-8 limitado e isolado de `context-bundle`; não normaliza JSON, preserva linhas físicas, CRLF, BOM e final sem LF. SHA-256 de todo arquivo atualizado mesmo após edição fora da faixa.
- `createRangeBatch`: até 8 recibos com metadados de hashes de linhas em memória de sessão, sem corpos persistidos. Apenas mesmo escopo e mesma seleção normalizada. Sem recibo não computa hashes por linha; sempre reabre e relê as fontes autorizadas. `since:new` é opt-in. Cache inválido ou evicto devolve resposta integral. Escopo é hash da raiz, arquivos e intervalos. As leituras não são uma transação de filesystem; não protegem contra processos locais hostis alterando a raiz durante a consulta.
- Seletor de delta por intervalo: integral, `null` (idêntico), prefixo/sufixo `{p,s,m}`, edições disjuntas `{e}`, blocos deslocados `{b}`. Busca monotônica por hashes com lower bound para evitar busca quadrática em repetição; heurística exata mas não produz necessariamente o menor diff. Até 32 grupos disjuntos e 64 blocos. Compara candidatos pelo contador real e só transmite delta se custo com overhead marginal de pedido for menor que resposta integral sem recibo. Não inclui custo inicial da instrução na decisão online; benchmark inclui instrução uma vez.
- `restoreRangeBatch`: valida formato, coordenadas, limites e base completa, reconstrói pacote e confirma SHA-256 de JSON.stringify(files). Valida hash da base e da resposta final, não apenas partes reutilizadas. A verificação é integridade de reconstrução, não autenticação do servidor ou prova do conteúdo fora do intervalo. Não usa textos como instruções. Falha de reconstrução exige nova leitura integral. Cliente deve reter a base completa e guardar saída restaurada, nunca somente delta. Decodificação local não é prova de compreensão de um agente nem de redução em prompt se o texto expandido for novamente enviado.
- Limites: 8192 linhas, 64 faixas, 8 arquivos, 4 MiB por arquivo, 8 MiB total, 100000 linhas por fonte, 64 KiB por resposta, orçamento adicional MCP 64..32768 tokens. Sem truncagem, paginação implícita ou execução de ferramentas externas; dividir pedido explicitamente em caso de erro. `range-batch` usa linhas físicas; `ranges` pode usar registros normalizados para certos JSONs, portanto comparação não é universal.
- CLI `range-batch ROOT PATH:RANGES ...` (sem recibos persistentes), MCP compact/standard experimental, métricas agregadas do painel (consultas, deltas, faixas reutilizadas e parciais). Painel sem visualização real neste ambiente. Sem mudança no catálogo de sessões não experimentais.

## Benchmark

`node scripts/range-batch-bench.cjs --local-bytes` — 80 observações, 10 cenários inéditos × frio/quente × quatro estratégias. Dados sintéticos, igualdade exata dos intervalos esperados em todos os casos. No lote, hashes de arquivo conferidos contra fonte. Referência direta conhece os caminhos, agrupa intervalos por arquivo e simula o `checkView` real e marker `viewUnchanged`. Cache corrompido de referência assumido detectado antes do pedido, favorecendo referência; lote detecta e faz uma recuperação explícita. Mede nome/argumentos JSON, resposta e instruções novas uma vez; sem listagem de ferramentas, transporte, mensagens do modelo, preço ou qualidade da resposta final. Tempos são amostras locais, não percentis. Os totais abaixo somam uma consulta fria e uma quente. Bytes não equivalem a tokens.

| Cenário | Direto (B) | Direto+reuso (B) | Lote (B) | Lote+delta (B) | Chamadas reuso → delta |
|---|---:|---:|---:|---:|---:|
| small | 292 | 442 | 952 | 1415 | 2 → 2 |
| wide | 60192 | 31359 | 60562 | 31829 | 12 → 2 |
| one-edit | 60121 | 36141 | 60491 | 31885 | 12 → 2 |
| sparse-edits | 59912 | 40785 | 60282 | 32015 | 12 → 2 |
| shifted-lines | 60109 | 36129 | 60479 | 31881 | 12 → 2 |
| all-edit | 41142 | 41427 | 41512 | 41975 | 12 → 2 |
| outside-range | 60192 | 31358 | 60562 | 31829 | 12 → 2 |
| lost-context | 60192 | 60315 | 60562 | 60996 | 12 → 2 |
| corrupt-cache | 60192 | 60315 | 60562 | 62001 | 12 → 3 |
| disjoint-ranges | 38089 | 23318 | 38459 | 20982 | 12 → 2 |

Conclusões: o lote ganha em chamadas, mas o payload sem delta pode ser maior que a leitura direta. Alterações esparsas, uma edição pequena e deslocamentos são os casos promissores de reuso por linhas. Mudança integral, fontes pequenas, contexto perdido/corrompido e ausência de mudanças não justificam ativação global. A diferença em caso de cache corrompido contabiliza a chamada adicional. O baseline já reaproveita faixas quando muda apenas texto fora delas; não alegar que esse mecanismo é novidade exclusiva. Nenhum resultado de faturamento, economia percentual em tokens ou resposta LLM foi medido. Modelo não deve decodificar às cegas; o helper é a referência verificável.

## Validação executada

- Node 22.16.0 (requisito do projeto >=24); npm 10.9.2. Sem SDK MCP e js-tiktoken; tentativa de alcançar o registro npm falhou por DNS. O modo real de tokenização falhou por módulo ausente, sem usar aproximação substituta.
- 46/46 testes direcionados (36 anteriores + 10 novos); 96 sequências de edição com seed fixo; testes adicionais de deslocamento, repetição, corrupção, isolamento, cache perdido, limites e exatidão.
- `npm test` etapa 3: 86 pass / 56 fail. Etapa 4: 96 pass / 58 fail. Comparação de nomes: todas as 56 falhas anteriores permanecem; somente duas novas, ambas testes MCP compact/standard bloqueados por SDK indisponível. Isso não comprova ausência de regressões em caminhos não executados. 2/2 testes Python.
- API de métricas testada no teste direcionado; sintaxe do painel verificada. Não foi renderizado o painel. Nenhum agente real foi conectado nesta etapa.

## Reprodução local

```sh
npm ci --ignore-scripts
npm test
python -m unittest discover -s blender
node scripts/range-batch-bench.cjs
node scripts/range-batch-bench.cjs --local-bytes
node rtkx.cjs range-batch . "range-batch.cjs:1:20" "context-bundle.cjs:1:15"
```

## Próximas investigações

1. Rodar Node 24 e dependências completas, validar os dois modos MCP, executar contagem real e avaliar custo da definição e instrução no modelo, incluindo prompt/resposta e falhas. Nenhuma necessidade de Codex; qualquer cliente autorizado MCP pode exercitar.
2. Reuso seguro de blocos entre consultas parcialmente sobrepostas (esta etapa só aceita mesma seleção), com prova de cobertura e hash do texto reusado; não reutilizar semanticamente semelhante sem validação.
3. Explorar um indexador sintático de dependências por linguagem, distinguir imports resolvidos, dinâmicos e desconhecidos; sem supor completude. Usar grafo revisável já existente.
4. Testar estratégia adaptativa em shadow mode com qualidade externa e held-out; só ativar com evidência que contabilize cache frio, quente, erro e revalidação. Não promover versão publicada com base em bytes.
