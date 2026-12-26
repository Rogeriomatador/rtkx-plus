# RTKX Plus — Etapa 12: Context Compiler experimental

## Decisões

Base: ZIP da etapa 11, derivado da branch `rtkx/next-tool-budget`, commit remoto de origem `aa65d44`. Nenhuma publicação, alteração de instalação ou push. A etapa é uma cópia local. O operador delegou decisões técnicas, mantendo permissões, memória híbrida, coleta privada e aprendizado experimental controlado.

A hipótese foi que descobrir dependências sintáticas no servidor e entregar uma seleção em lote reduziria chamadas de descoberta. Não confundimos dependências sintáticas com os arquivos estritamente necessários à tarefa. Usamos o analisador TypeScript 5.8.3 já disponível no ambiente, por meio de um módulo opcional escolhido pelo operador. Não acrescentamos dependências obrigatórias ao package.json nem alteramos o lockfile. O módulo do parser é código confiável selecionado localmente, e não uma entrada controlada pelo agente. Nenhum código dos arquivos analisados é executado.

## Implementações

`dependency-context.cjs` usa AST, preserva a origem das arestas, distingue imports estáticos, exportações, importações de tipos, require candidato, require.resolve, import dinâmico e eval. Comentários, strings comuns e regex não são interpretados como importações. A resolução procura apenas caminhos relativos JS/TS únicos em uma raiz autorizada, recusa aliases simbólicos e não resolve configurações de bundler, pacotes externos, aliases TypeScript ou módulos dinâmicos. Dependências de runtime podem faltar; chamadas require podem ser funções locais. A visão `dependency-plan` é o caminho mais conservador. `context-compile` transmite os textos exatos e SHA-256 se couberem; se não couberem, entrega o plano completo (ou falha de forma explícita se nem o plano couber). Não há corte silencioso por orçamento. O resultado de uma leitura multi-arquivo não é snapshot atômico do projeto; as fontes são verificadas individualmente pelo leitor existente. Segredos embutidos em código não são detectados automaticamente. Não guardar o material ou resultados em banco novo.

Integração CLI, duas views MCP opt-in, reutilização do leitor do Context Bundle, testes unitários e integração real MCP preparada. O catálogo padrão não recebe novas ferramentas/enum; a enum experimental cresce apenas se o operador configurar o parser. O painel 3D não foi modificado; as arestas estruturadas poderão alimentar o grafo existente depois de validar qualidade e custo.

## Experimentos reproduzíveis

`RTKX_CONTEXT_PARSER` apontou para o TypeScript 5.8.3 global. O script `scripts/dependency-context-bench.cjs` mede 96 avaliações (6 cenários x 4 estratégias x 4 estados). Cada tarefa define os arquivos exigidos antes da execução e verifica o texto exato recuperado. A estratégia direta conhece os caminhos; a reativa usa uma leitura por arquivo exigido; a compilação tenta tudo em uma chamada e lê faltantes com range-batch; o plano consulta metadados antes de selecionar e ler. Os estados são primeira consulta, cache retido, edição de um arquivo, e perda do cache. Recibos da leitura em lote são restaurados e validados. A compilação ainda não reutiliza seu próprio resultado.

Valores em **bytes UTF-8**, não tokens. Incluem pedidos nomeados, texto da resposta, instrução fixa da estratégia na primeira consulta e após perda de contexto. Excluem catálogo comum, custo adicional da enum experimental, protocolo de rede, raciocínio/resposta da IA e descoberta real dos alvos dinâmicos: um oráculo fornece os caminhos faltantes. O contador em bytes também escolhe o delta no benchmark, portanto não se deve extrapolar para o contador o200k_base. `sourceBytes` inclui bytes lidos localmente e pode contar o mesmo arquivo mais de uma vez. A latência é apenas uma execução exploratória por cenário/estratégia e não permite conclusão estatística. O JSON contém todos os casos.

| Cenário frio | Reativo | Lote direto | Compilador | Chamadas reativo → compilador |
| --- | ---: | ---: | ---: | ---: |
| Arquivo único | 1225 | 1256 | 1304 | 1 → 1 |
| Dependência compartilhada | 7967 | 7071 | 7401 | 4 → 1 |
| Oito arquivos | 34730 | 32598 | 33156 | 8 → 1 |
| Dependência desnecessária | 2402 | 2124 | 26329 | 2 → 1 |
| Importação dinâmica | 6184 | 5906 | 6325 | 2 → 2 |
| Arquivo grande (fallback) | 88165 | 88196 | 88873 | 4 → 5 |

Em cache quente, para oito arquivos: lote direto 1214 B, reativo 3956 B, compilador 32510 B, plano + lote 2788 B. No caso de overfetch, o compilador transmitiu 23490 bytes de código desnecessário. Em todos os casos, a igualdade do texto exigido foi verificada; isso não demonstra qualidade final de resposta de um modelo. O teste do próprio projeto `dependency-plan . dependency-context.cjs` retornou 4 arquivos e 13 arestas, sem problemas de leitura/sintaxe registrados; isso não implica ausência de dependências externas.

**Decisão:** não promover compilação automática. Usar plano quando houver incerteza e leitura em lote quando os caminhos forem conhecidos. A compilação integral continua escolha explícita. Prioridade futura: combinar o grafo com seleção por símbolos/intervalos, reaproveitando o Range Batch em vez de criar outro protocolo de cache. Testar tarefas reais, medir custo de catálogo e obter contagem real de tokens.

## Testes e bloqueios

Node v22.16.0, npm 10.9.2, TypeScript 5.8.3. O projeto exige Node >=24. DNS para registry.npmjs.org continua indisponível. SDK MCP e js-tiktoken continuam ausentes. A suite `npm test` com parser configurado teve 182 aprovados, 58 falhas e 3 ignorados, contra 172/58/1 da etapa 11. Os nomes dos 58 testes com falha são idênticos aos da execução anterior; não implica que os caminhos bloqueados estejam livres de regressões. Os dois novos testes MCP foram ignorados pelo SDK ausente. Dez novos testes aprovados. Python Blender: 2/2. A CI foi preparada para instalar o parser opcional e testar as duas views em Node 24 no Windows e Ubuntu; não foi executada remotamente. A integração ChatGPT, a contagem real de tokens e a validação visual do painel continuam pendentes. Não há estimativas de economia na fatura.
